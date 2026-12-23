// Test Phase 15 (Windows seulement) : l'installateur CodyCodeSetup.exe, tel qu'un utilisateur le lance.
// Installer (dossier avec espace et accent) -> vérifier fichiers / registre / PATH -> réinstaller par-dessus (mise à jour)
// -> lancer l'application installée -> commande « cody-code » -> désinstaller -> vérifier que tout est retiré.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import http from 'node:http';
import crypto from 'node:crypto';
import os from 'node:os';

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

  // 5b) Mise à jour en un clic : un faux « GitHub » local propose une version plus récente (le vrai installateur sert de « nouvelle version »)
  const resMaj = trouverRessources();
  const commit = JSON.parse(fs.readFileSync(`${resMaj}\\product.json`, 'utf8')).commit;
  verifier(fs.existsSync(`${resMaj}\\extensions\\cody-update\\package.json`), 'extension « Mise à jour » installée');
  verifier(/^[0-9a-f]{40}$/.test(commit || ''), 'la version installée connaît son numéro de version (commit ' + String(commit).slice(0, 8) + ')');
  const taille = fs.statSync(setup).size;
  const empreinte = await new Promise((ok, ko) => { const h = crypto.createHash('sha256'); fs.createReadStream(setup).on('data', d => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', ko); });
  let digestPropose = '0'.repeat(64); // d'abord une MAUVAISE empreinte : le fichier doit être refusé
  let telechargements = 0;
  const faux = http.createServer((req, res) => {
    if (req.url === '/releases') {
      const asset = { name: 'CodyCodeSetup.exe', size: taille, digest: 'sha256:' + digestPropose, browser_download_url: `http://127.0.0.1:${faux.address().port}/CodyCodeSetup.exe` };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify([
        { tag_name: 'test-999', target_commitish: 'f'.repeat(40), created_at: '2099-01-01T00:00:00Z', prerelease: false, draft: false, html_url: 'https://github.com/cheikhb448/cody-code/releases/tag/test-999', assets: [asset] },
        { tag_name: 'test-installee', target_commitish: commit, created_at: '2020-01-01T00:00:00Z', prerelease: true, draft: false, html_url: 'https://github.com/cheikhb448/cody-code/releases/tag/test-installee', assets: [] }
      ]));
    }
    if (req.url === '/CodyCodeSetup.exe') { telechargements++; res.writeHead(200, { 'Content-Length': taille }); return fs.createReadStream(setup).pipe(res); }
    res.writeHead(404); res.end();
  });
  await new Promise(r => faux.listen(0, '127.0.0.1', r));
  const donneesMaj = `${TMP}\\p15u-data`;
  fs.rmSync(donneesMaj, { recursive: true, force: true });
  fs.mkdirSync(`${donneesMaj}\\User`, { recursive: true });
  const reglagesMaj = JSON.stringify({ 'security.workspace.trust.enabled': false, 'window.dialogStyle': 'custom', 'editor.fontSize': 17 });
  fs.writeFileSync(`${donneesMaj}\\User\\settings.json`, reglagesMaj);
  const dossierMaj = `${os.tmpdir()}\\cody-update`;
  fs.rmSync(dossierMaj, { recursive: true, force: true });
  const { _electron: electronMaj } = await import(pathToFileURL(process.env.PW_PATH || 'C:/cody-tmp/pw/node_modules/playwright/index.mjs').href);
  app = await electronMaj.launch({ executablePath: `${dest}\\${NOM_EXE}`, args: [`--user-data-dir=${donneesMaj}`, `--extensions-dir=${TMP}\\p15u-ext`, projet], env: { ...process.env, CODY_UPDATE_URL_TEST: `http://127.0.0.1:${faux.address().port}/releases` }, timeout: 120000 });
  const pm = await app.firstWindow();
  await pm.waitForSelector('.monaco-workbench', { timeout: 120000 });
  await pm.waitForTimeout(8000);
  const lancerRecherche = async () => {
    await pm.keyboard.press('F1');
    await pm.waitForSelector('.quick-input-widget input', { state: 'visible', timeout: 15000 });
    await pm.keyboard.type('Rechercher une mise à jour', { delay: 25 });
    await pm.waitForTimeout(1500);
    await pm.keyboard.press('Enter');
  };
  const notif = async (re, ms = 30000) => { const fin = Date.now() + ms; while (Date.now() < fin) { const t = (await pm.locator('.notification-toast').allInnerTexts().catch(() => [])).join(' | ').replace(/\s+/g, ' '); if (re.test(t)) return t; await pm.waitForTimeout(500); } return ''; };
  // a) mauvaise empreinte : proposé, téléchargé, REFUSÉ, rien d'installé
  await lancerRecherche();
  const propose = await notif(/nouvelle version de Cody Code est disponible/i);
  verifier(!!propose, 'mise à jour : la nouvelle version est proposée (' + propose.slice(0, 90) + ')');
  await pm.locator('.notification-toast .monaco-button', { hasText: 'Mettre à jour' }).first().click();
  const refus = await notif(/ne correspond pas|supprimé par sécurité/i, 120000);
  verifier(!!refus, 'mise à jour : un fichier dont l’empreinte est fausse est refusé');
  verifier(!fs.existsSync(`${dossierMaj}\\CodyCodeSetup.exe`), 'mise à jour : le fichier refusé est supprimé');
  await pm.locator('.notification-toast .codicon-notifications-clear, .notification-toast .codicon-close').first().click({ timeout: 3000 }).catch(() => {});
  // b) bonne empreinte : téléchargé, confirmation demandée, fermeture, installation par-dessus, réouverture
  digestPropose = empreinte;
  const avant = fs.statSync(`${dest}\\${NOM_EXE}`).mtimeMs;
  await lancerRecherche();
  await notif(/nouvelle version de Cody Code est disponible/i);
  await pm.locator('.notification-toast .monaco-button', { hasText: 'Mettre à jour' }).first().click();
  await pm.waitForSelector('.monaco-dialog-box', { timeout: 180000 });
  const texteDialogue = (await pm.locator('.monaco-dialog-box').first().innerText()).replace(/\s+/g, ' ');
  verifier(/Enregistre ton travail/.test(texteDialogue), 'mise à jour : une confirmation est demandée avant de fermer');
  await pm.locator('.monaco-dialog-box .monaco-button', { hasText: 'Installer maintenant' }).first().click();
  const journalMaj = `${dossierMaj}\\installation.log`;
  const traceMaj = journalMaj + '.trace';
  // Le robot de test peut empêcher la fermeture « automatique » : on ferme la fenêtre comme le ferait l'utilisateur si Cody Code ne s'est pas fermé seul
  await new Promise(r => setTimeout(r, 20000));
  if (!pm.isClosed()) { log('Cody Code ne s’est pas fermé tout seul dans le test : fermeture de la fenêtre à la main'); await app.close().catch(() => {}); }
  app = undefined;
  const t0Maj = Date.now();
  const fini = attendre(() => fs.existsSync(traceMaj) && /installation terminée, code/.test(fs.readFileSync(traceMaj, 'utf8')), 600000);
  log(`mise à jour : attente de ${Math.round((Date.now() - t0Maj) / 1000)} s ; trace : ` + (fs.existsSync(traceMaj) ? fs.readFileSync(traceMaj, 'utf8').replace(/\s+/g, ' ').slice(-700) : 'absente'));
  verifier(fini, 'mise à jour : l’installation par-dessus s’est terminée (journal)');
  if (!fini) {
    log('trace du programme de relance : ' + (fs.existsSync(traceMaj) ? fs.readFileSync(traceMaj, 'utf8').replace(/\s+/g, ' ').slice(-400) : 'absente'));
    log('fenêtres côté programme principal : ' + await app?.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map(w => `${w.isVisible() ? 'visible' : 'cachée'} ${w.getTitle().slice(0, 40)}`).join(' ; ')).catch(e => 'inaccessible : ' + String(e.message).slice(0, 80)));
    log('processus (détail) : ' + (spawnSync('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='Cody Code.exe'\" | ForEach-Object { $_.ProcessId.ToString() + ' ' + ($_.CommandLine -replace '\\s+',' ').Substring(0, [Math]::Min(110, $_.CommandLine.Length)) }"], { encoding: 'utf8' }).stdout || '').replace(/\s+/g, ' ').slice(0, 900));
    log('fenêtre de l’appli : ' + (pm.isClosed() ? 'fermée' : 'toujours ouverte'));
    await pm.screenshot({ path: `${LOGS}\\p15-maj-echec.png` }).catch(() => {});
    log('dossier de mise à jour : ' + (fs.existsSync(dossierMaj) ? fs.readdirSync(dossierMaj).join(', ') : 'absent'));
    log('processus : ' + (spawnSync('tasklist', ['/FI', 'IMAGENAME eq Cody Code.exe'], { encoding: 'utf8' }).stdout || '').replace(/\s+/g, ' ').slice(0, 200));
  }
  if (fs.existsSync(journalMaj)) { fs.copyFileSync(journalMaj, `${LOGS}\\update-installation.log`); }
  verifier(/installation terminée, code 0/.test(fs.existsSync(traceMaj) ? fs.readFileSync(traceMaj, 'utf8') : '') && fs.existsSync(journalMaj) && /Installation process succeeded/.test(fs.readFileSync(journalMaj, 'latin1')), 'mise à jour : l’installateur a réussi');
  verifier(telechargements >= 2, 'mise à jour : le fichier a été téléchargé (' + telechargements + ' fois, dont 1 refusé)');
  const tourne = attendre(() => /Cody Code\.exe/i.test(spawnSync('tasklist', ['/FI', 'IMAGENAME eq Cody Code.exe'], { encoding: 'utf8' }).stdout || ''), 120000);
  verifier(tourne, 'mise à jour : Cody Code s’est rouvert tout seul après la mise à jour');
  verifier(attendre(() => !fs.existsSync(`${dossierMaj}\\CodyCodeSetup.exe`), 30000), 'mise à jour : le fichier d’installation est effacé ensuite');
  verifier(fs.statSync(`${dest}\\${NOM_EXE}`).mtimeMs !== avant || (fs.existsSync(journalMaj) && /Installation process succeeded/.test(fs.readFileSync(journalMaj, 'latin1'))), 'mise à jour : le programme a bien été réinstallé');
  verifier(fs.readFileSync(`${donneesMaj}\\User\\settings.json`, 'utf8') === reglagesMaj, 'mise à jour : les réglages personnels sont conservés');
  verifier(fs.existsSync(`${projet}\\bonjour.txt`), 'mise à jour : les projets sont conservés');
  spawnSync('taskkill', ['/F', '/IM', 'Cody Code.exe'], { encoding: 'utf8' });
  faux.close();
  app = undefined;
  await new Promise(r => setTimeout(r, 5000));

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
