// Test Phase 15 (Windows seulement) : l'installateur CodyCodeSetup.exe, tel qu'un utilisateur le lance.
// Installer (dossier avec espace et accent) -> vérifier fichiers / registre / PATH -> réinstaller par-dessus (mise à jour)
// -> lancer l'application installée -> commande « cody-code » -> désinstaller -> vérifier que tout est retiré.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const lignes = [];
const log = m => { console.log(m); lignes.push(m); };
const annoter = (niveau) => {
  const msg = lignes.join('\n').slice(-3500).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A');
  console.log(`::${niveau} title=Test phase 15 installateur::${msg}`);
};
let erreurs = 0;
const verifier = (ok, msg) => { log((ok ? 'OK ' : 'ÉCHEC ') + msg); if (!ok) erreurs++; };

if (process.platform !== 'win32') { console.log('Test réservé à Windows.'); process.exit(0); }

const TMP = (process.env.CODY_TMP || 'C:/cody-tmp').replace(/\//g, '\\');
const LOGS = process.env.CODY_LOGS || 'C:/cody-tmp/logs';
fs.mkdirSync(LOGS, { recursive: true });

const produit = JSON.parse(fs.readFileSync('product.json', 'utf8'));
const NOM_REG = produit.win32RegValueName;            // CodyCode
const NOM_EXE = `${produit.nameShort}.exe`;            // Cody Code.exe
const ROOT_UNINST = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall';

let setup = process.argv[2];
if (!setup) {
  const dir = '.build/win32-x64/user-setup';
  setup = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.exe')).map(f => path.join(dir, f))[0] : undefined;
}
if (!setup || !fs.existsSync(setup)) { log('ÉCHEC installateur introuvable (' + setup + ')'); annoter('error'); process.exit(1); }
setup = path.resolve(setup);
log('installateur : ' + setup + ' (' + Math.round(fs.statSync(setup).size / 1048576) + ' Mo)');

// Dossier d'installation avec espace + accent (cas réel : C:\Users\Prénom Nom\...)
const dest = `${TMP}\\Installé Cody`;
const projet = `${TMP}\\Projet été`;
fs.rmSync(dest, { recursive: true, force: true });
fs.rmSync(projet, { recursive: true, force: true });
fs.mkdirSync(projet, { recursive: true });
fs.writeFileSync(`${projet}\\bonjour.txt`, 'salut\n');

const reg = (...args) => { const r = spawnSync('reg', args, { encoding: 'utf8' }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
const attendre = (f, ms = 90000) => { const fin = Date.now() + ms; while (Date.now() < fin) { try { if (f()) return true; } catch { /* pas encore */ } Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000); } return false; };
const cheminUtilisateur = () => (reg('query', 'HKCU\\Environment', '/v', 'Path').out.split(/\r?\n/).find(l => /Path/i.test(l)) || '');

function installer(libelle) {
  const t0 = Date.now();
  const journal = `${TMP}\\install-${libelle}.log`;
  const r = spawnSync(`"${setup}" /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP- /LOG="${journal}" /DIR="${dest}" /MERGETASKS="!runcode,addcontextmenufiles,addcontextmenufolders"`,
    { shell: true, encoding: 'utf8', timeout: 600000, windowsVerbatimArguments: true });
  log(`installation (${libelle}) : code ${r.status}, ${Math.round((Date.now() - t0) / 1000)} s`);
  try { fs.copyFileSync(journal, `${LOGS}\\install-${libelle}.log`); } catch { /* pas de journal */ }
  return r.status === 0;
}

// Trouve le dossier « resources\app » (il peut être dans un sous-dossier de version)
const trouverRessources = () => {
  for (const base of [dest, ...fs.readdirSync(dest, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => `${dest}\\${d.name}`)]) {
    if (fs.existsSync(`${base}\\resources\\app\\product.json`)) { return `${base}\\resources\\app`; }
  }
  return null;
};

let app;
try {
  // 1) Installation
  verifier(installer('1'), 'installation silencieuse : terminée sans erreur');
  verifier(fs.existsSync(`${dest}\\${NOM_EXE}`), `programme installé (${NOM_EXE}) dans un dossier avec espace et accent`);
  verifier(fs.existsSync(`${dest}\\unins000.exe`), 'désinstallateur présent');
  verifier(fs.existsSync(`${dest}\\bin\\${produit.applicationName}.cmd`), 'commande « ' + produit.applicationName + ' » présente');
  const res = trouverRessources();
  verifier(!!res, 'ressources de l’application présentes');
  if (res) {
    const p = JSON.parse(fs.readFileSync(`${res}\\product.json`, 'utf8'));
    verifier(p.nameLong === 'Cody Code' && p.applicationName === 'cody-code', `product.json installé : ${p.nameLong} / ${p.applicationName}`);
    verifier(fs.existsSync(`${res}\\extensions\\cody-space`), 'extension Espace Cody installée');
    verifier(!fs.existsSync(`${res}\\extensions\\copilot`), 'pas de Copilot installé');
  }

  // 2) Registre : désinstallation, PATH, associations, App Paths
  const un = reg('query', ROOT_UNINST, '/s', '/f', 'Cody Code', '/d');
  verifier(/Cody Code/.test(un.out), 'registre : entrée « Ajout/Suppression de programmes » créée');
  verifier(!/Visual Studio Code|VS Code/.test(un.out), 'registre : aucun nom « VS Code » dans cette entrée');
  verifier(cheminUtilisateur().toLowerCase().includes(`${dest}\\bin`.toLowerCase()), 'PATH utilisateur : dossier bin ajouté');
  verifier(/CodyCode/.test(reg('query', `HKCU\\Software\\Classes\\.js\\OpenWithProgids`).out), 'association des fichiers .js avec Cody Code');
  const cmd = reg('query', `HKCU\\Software\\Classes\\${NOM_REG}.js\\shell\\open\\command`).out;
  verifier(cmd.toLowerCase().includes(`${dest}\\${NOM_EXE}`.toLowerCase()), 'association .js : ouvre le bon programme');
  verifier(reg('query', `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${produit.applicationName}.exe`).code === 0, 'registre : App Paths créé');

  // 3) Mise à jour : réinstaller par-dessus
  verifier(installer('2'), 'réinstallation par-dessus (mise à jour) : sans erreur');
  verifier(fs.existsSync(`${dest}\\${NOM_EXE}`) && !!trouverRessources(), 'après mise à jour : programme et ressources présents');

  // 4) La commande « cody-code --version »
  const v = spawnSync(`"${dest}\\bin\\${produit.applicationName}.cmd" --version`, { shell: true, encoding: 'utf8', timeout: 60000 });
  verifier(v.status === 0 && /\d+\.\d+\.\d+/.test(v.stdout || ''), `commande --version (${(v.stdout || v.stderr || '').split(/\r?\n/)[0]})`);

  // 5) L'application installée démarre et ouvre un dossier avec espace et accent
  const { _electron: electron } = await import(pathToFileURL(process.env.PW_PATH || 'C:/cody-tmp/pw/node_modules/playwright/index.mjs').href);
  const donnees = `${TMP}\\p15-data`;
  fs.rmSync(donnees, { recursive: true, force: true });
  fs.mkdirSync(`${donnees}\\User`, { recursive: true });
  fs.writeFileSync(`${donnees}\\User\\settings.json`, JSON.stringify({ 'security.workspace.trust.enabled': false }));
  app = await electron.launch({ executablePath: `${dest}\\${NOM_EXE}`, args: [`--user-data-dir=${donnees}`, `--extensions-dir=${TMP}\\p15-ext`, projet], timeout: 120000 });
  const page = await app.firstWindow();
  await page.waitForSelector('.monaco-workbench', { timeout: 120000 });
  await page.waitForTimeout(8000);
  const titre = await page.title();
  verifier(/Cody Code/.test(titre), 'application installée : titre « ' + titre + ' »');
  const vu = await page.locator('.explorer-folders-view .monaco-list-row', { hasText: 'bonjour.txt' }).count().catch(() => 0);
  verifier(vu > 0, 'dossier « Projet été » ouvert : bonjour.txt visible dans l’explorateur');
  verifier(await page.locator('text=Explorateur').count() > 0, 'interface en français dans la version installée');
  await page.screenshot({ path: `${LOGS}\\p15-installe.png` }).catch(() => {});
  await app.close().catch(() => {}); app = undefined;
  await new Promise(r => setTimeout(r, 4000));

  // 6) Désinstallation
  const u = spawnSync(`"${dest}\\unins000.exe" /VERYSILENT /SUPPRESSMSGBOXES /NORESTART`, { shell: true, encoding: 'utf8', timeout: 300000, windowsVerbatimArguments: true });
  log('désinstallation lancée : code ' + u.status);
  const parti = attendre(() => !fs.existsSync(`${dest}\\${NOM_EXE}`), 120000);
  verifier(parti, 'désinstallation : programme retiré');
  attendre(() => !/Cody Code/.test(reg('query', ROOT_UNINST, '/s', '/f', 'Cody Code', '/d').out), 30000);
  verifier(!/Cody Code/.test(reg('query', ROOT_UNINST, '/s', '/f', 'Cody Code', '/d').out), 'désinstallation : entrée du registre retirée');
  verifier(!cheminUtilisateur().toLowerCase().includes(`${dest}\\bin`.toLowerCase()), 'désinstallation : PATH nettoyé');
  verifier(reg('query', `HKCU\\Software\\Classes\\${NOM_REG}.js`).code !== 0, 'désinstallation : association .js retirée');
  // Le désinstallateur s'efface lui-même quelques secondes après la fin : on attend avant de regarder
  attendre(() => !fs.existsSync(dest) || fs.readdirSync(dest).length === 0, 60000);
  const reste = fs.existsSync(dest) ? fs.readdirSync(dest) : [];
  verifier(reste.length === 0, 'désinstallation : dossier vide (' + reste.slice(0, 5).join(', ') + ')');

  log(erreurs === 0 ? 'TOUT EST BON' : `${erreurs} échec(s)`);
  annoter(erreurs === 0 ? 'notice' : 'error');
} catch (e) {
  log('ERREUR FATALE: ' + String(e.stack || e.message).slice(0, 500));
  annoter('error');
  erreurs++;
} finally {
  await app?.close().catch(() => {});
}
process.exit(erreurs === 0 ? 0 : 1);
