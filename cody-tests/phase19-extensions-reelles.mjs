// Test Phase 19 (version installée, Windows et Linux) : de vraies extensions très utilisées, installées depuis Open VSX.
// Pour chacune : installation (comme « cody-code --install-extension »), puis elle doit se retrouver active dans l'éditeur.
// Les extensions qui échouent sont notées dans le rapport (elles ne cachent pas les autres).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const { _electron: electron } = await import(pathToFileURL(process.env.PW_PATH || (process.platform === 'win32' ? 'C:/cody-tmp/pw/node_modules/playwright/index.mjs' : '/tmp/pw/node_modules/playwright/index.mjs')).href);

const lignes = [];
const log = m => { console.log(m); lignes.push(m); };
const annoter = (niveau) => {
  const msg = lignes.join('\n').slice(-3800).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A');
  console.log(`::${niveau} title=Test phase 19 extensions reelles::${msg}`);
};
let erreurs = 0;
const verifier = (ok, msg) => { log((ok ? 'OK ' : 'ÉCHEC ') + msg); if (!ok) erreurs++; };

const enWin = process.platform === 'win32';
const racine = process.argv[2] || '/home/runner/work/VSCode-linux-x64';
const exe = path.join(racine, process.argv[3] || 'cody-code');
const cli = enWin ? path.join(racine, 'bin', 'cody-code.cmd') : path.join(racine, 'bin', 'cody-code');
const TMP = process.env.CODY_TMP || (enWin ? 'C:\\cody-tmp' : '/tmp');
const LOGS = process.env.CODY_LOGS || (enWin ? 'C:\\cody-tmp\\logs' : '/tmp/cody-logs');
const base = path.join(TMP, 'cody-p19');
const projet = path.join(base, 'Projet');
const donnees = path.join(base, 'data');
const ext = path.join(base, 'ext');
fs.rmSync(base, { recursive: true, force: true });
fs.mkdirSync(projet, { recursive: true });
fs.mkdirSync(path.join(donnees, 'User'), { recursive: true });
fs.mkdirSync(LOGS, { recursive: true });

// Extensions choisies parmi les plus utilisées (id Open VSX, nom affiché dans « extensions en cours d'exécution »)
const EXTENSIONS = [
  ['esbenp.prettier-vscode', /Prettier/i],
  ['dbaeumer.vscode-eslint', /ESLint/i],
  ['eamodio.gitlens', /GitLens/i],
  ['redhat.vscode-yaml', /YAML/i],
  ['editorconfig.editorconfig', /EditorConfig/i],
  ['bmewburn.vscode-intelephense-client', /Intelephense/i],
  ['pkief.material-icon-theme', /Material Icon/i],
  ['usernamehw.errorlens', /Error Lens/i],
  ['gruntfuggly.todo-tree', /Todo Tree/i],
  ['ritwickdey.liveserver', /Live Server/i],
];

// Projet de test : un fichier JS mal écrit que Prettier doit remettre en forme, un YAML cassé, un PHP
fs.writeFileSync(path.join(projet, 'laid.js'), 'const   a={x:1,y:2}\nfunction  f( a,b ){return a+b}\n');
fs.writeFileSync(path.join(projet, 'config.yaml'), 'cle: valeur\n  mauvais: indentation\n- oups\n');
fs.writeFileSync(path.join(projet, 'index.php'), '<?php\nfunction bonjour() { return "salut"; }\necho bonjour();\n');
fs.writeFileSync(path.join(projet, '.editorconfig'), 'root = true\n[*]\nindent_style = space\n');
fs.writeFileSync(path.join(projet, '.prettierrc'), '{ "semi": true, "singleQuote": true }\n');
fs.writeFileSync(path.join(donnees, 'User', 'settings.json'), JSON.stringify({
  'security.workspace.trust.enabled': false,
  'window.dialogStyle': 'custom',
  'editor.defaultFormatter': 'esbenp.prettier-vscode',
  'extensions.autoUpdate': false
}));

// 1) Installation, une par une, avec la commande en ligne de la version installée
const installees = [];
const ratees = [];
const fournies = []; // extensions déjà comprises dans Cody Code (rien à télécharger)
for (const [id] of EXTENSIONS) {
  let ok = false, sortie = '';
  for (let essaiN = 1; essaiN <= 2 && !ok; essaiN++) {
    const t0 = Date.now();
    const r = spawnSync(`"${cli}" --install-extension ${id} --extensions-dir "${ext}" --user-data-dir "${donnees}"`, { shell: true, encoding: 'utf8', timeout: 240000 });
    sortie = ((r.stdout || '') + (r.stderr || '')).replace(/\(node:\d+\)[^.]*\.[^.]*\.\.\./g, '').replace(/\s+/g, ' ').trim();
    // L'interface de la commande est en français : on juge sur le résultat réel (code de sortie + dossier créé sur le disque)
    const surDisque = fs.existsSync(ext) && fs.readdirSync(ext).some(d => d.toLowerCase().startsWith(id.toLowerCase() + '-'));
    // « déjà installée » : l'extension est fournie avec Cody Code (ex. icônes Material), c'est aussi une réussite
    const dejaLa = /déjà installée|already installed/i.test(sortie);
    ok = r.status === 0 && (surDisque || dejaLa);
    if (ok && dejaLa && !surDisque && !fournies.includes(id)) { fournies.push(id); }
    log(`installation ${id} (essai ${essaiN}) : ${ok ? 'réussie' : 'ÉCHEC'} en ${Math.round((Date.now() - t0) / 1000)} s (code ${r.status}) — ${sortie.slice(-150)}`);
  }
  (ok ? installees : ratees).push(id);
}
log(`BILAN installation : ${installees.length}/${EXTENSIONS.length} réussies` + (ratees.length ? ' ; ratées : ' + ratees.join(', ') : ''));
verifier(installees.length >= Math.ceil(EXTENSIONS.length * 0.7), 'au moins 70 % des extensions testées s’installent depuis Open VSX');
const dossiersInstallees = fs.readdirSync(ext).filter(d => !d.startsWith('.'));
verifier(installees.filter(id => !fournies.includes(id)).every(id => dossiersInstallees.some(d => d.toLowerCase().startsWith(id.toLowerCase()))), 'les extensions installées sont bien présentes sur le disque');

let app, page;
const attendre = async (f, ms = 15000) => { const fin = Date.now() + ms; while (Date.now() < fin) { try { if (await f()) return true; } catch { /* pas encore */ } await page.waitForTimeout(500); } return false; };
const commande = async (texte) => {
  await page.keyboard.press('F1');
  await page.waitForSelector('.quick-input-widget input', { state: 'visible', timeout: 15000 });
  await page.keyboard.type(texte, { delay: 20 });
  await page.waitForTimeout(1200);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
};

try {
  app = await electron.launch({
    executablePath: exe,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', `--user-data-dir=${donnees}`, `--extensions-dir=${ext}`, projet],
    timeout: 120000
  });
  page = await app.firstWindow();
  const erreursPage = [];
  page.on('pageerror', e => erreursPage.push(e.message.slice(0, 160)));
  await page.waitForSelector('.monaco-workbench', { timeout: 120000 });
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setSize(1400, 900); }).catch(() => {});
  await page.waitForTimeout(8000);

  // Ouvrir des fichiers de chaque sorte pour réveiller les extensions de langage
  const ouvrir = async (nom) => {
    // Certaines extensions (GitLens…) ouvrent leur propre panneau au premier démarrage : on remet l'Explorateur
    if (!await page.locator('.explorer-folders-view').first().isVisible().catch(() => false)) {
      await page.keyboard.press('Control+Shift+e');
      await page.waitForTimeout(1500);
    }
    await page.locator('.explorer-folders-view .monaco-list-row', { hasText: nom }).first().dblclick();
    await page.waitForTimeout(2500);
  };
  await ouvrir('config.yaml');
  await ouvrir('index.php');
  await ouvrir('laid.js');
  await page.waitForTimeout(15000);

  // 2) Les extensions sont actives (liste « extensions en cours d'exécution »)
  await commande('Developer: Show Running Extensions');
  await page.waitForTimeout(4000);
  // La liste est « paresseuse » (seules les lignes visibles existent) : on la fait défiler en notant tout ce qui apparaît
  const vues = new Set();
  const lire = async () => { for (const t of await page.locator('.runtime-extensions-editor .monaco-list-row').allInnerTexts().catch(() => [])) { vues.add(t.replace(/\s+/g, ' ')); } };
  await lire();
  await page.locator('.runtime-extensions-editor .monaco-list').first().hover().catch(() => {});
  for (let i = 0; i < 60; i++) { const avant = vues.size; await page.mouse.wheel(0, 400); await page.waitForTimeout(250); await lire(); if (i > 6 && vues.size === avant && i > 12) { break; } }
  const liste = [...vues].join(' || ');
  log(`liste des extensions en cours : ${vues.size} lignes lues`);
  await page.screenshot({ path: path.join(LOGS, 'p19-extensions-actives.png') }).catch(() => {});
  const actives = [], inactives = [];
  for (const [id, nom] of EXTENSIONS) {
    if (!installees.includes(id)) continue;
    (nom.test(liste) ? actives : inactives).push(id);
  }
  log(`BILAN activation : ${actives.length}/${installees.length} visibles dans les extensions actives` + (inactives.length ? ' ; absentes de la liste : ' + inactives.join(', ') : ''));
  verifier(actives.length >= Math.ceil(installees.length * 0.7), 'au moins 70 % des extensions installées apparaissent actives');
  verifier(!/Extension host.*(terminated|crash)/i.test(liste), 'l’hôte des extensions n’a pas planté');
  await page.keyboard.press('Control+w');
  await page.waitForTimeout(800);

  // 3) Prettier remet en forme le fichier mal écrit
  if (installees.includes('esbenp.prettier-vscode')) {
    await ouvrir('laid.js');
    await commande('Format Document');
    const ok = await attendre(async () => /const a = \{ x: 1, y: 2 \};/.test(await page.evaluate(() => document.querySelector('.monaco-editor .view-lines')?.innerText.replace(/\u00a0/g, ' ') || '')), 30000);
    verifier(ok, 'Prettier : « Format Document » remet le fichier en forme');
    await page.screenshot({ path: path.join(LOGS, 'p19-prettier.png') }).catch(() => {});
  }

  // 4) L'extension YAML signale l'erreur du fichier cassé
  if (installees.includes('redhat.vscode-yaml')) {
    await ouvrir('config.yaml');
    const lireProblemes = () => page.evaluate(() => {
      const el = document.getElementById('status.problems') || [...document.querySelectorAll('.statusbar-item')].find(e => /rreur|rror/i.test(e.getAttribute('aria-label') || ''));
      return el ? `${el.getAttribute('aria-label') || ''} | ${el.innerText}`.replace(/\s+/g, ' ') : '';
    });
    const ok = await attendre(async () => /[1-9]/.test((await lireProblemes()).split('|')[0] || ''), 60000);
    log('compteur de problèmes : ' + await lireProblemes());
    await page.screenshot({ path: path.join(LOGS, 'p19-yaml.png') }).catch(() => {});
    verifier(ok, 'YAML : l’erreur du fichier cassé est signalée (compteur de problèmes)');
  }

  // 5) Erreurs ou plantages signalés à l'écran
  const notifs = (await page.locator('.notification-toast').allInnerTexts().catch(() => [])).join(' | ').replace(/\s+/g, ' ').slice(0, 400);
  if (notifs) log('notifications visibles : ' + notifs);
  verifier(!/terminated unexpectedly|s’est arrêté de manière inattendue|has crashed/i.test(notifs), 'aucun plantage d’extension signalé à l’écran');
  if (erreursPage.length) log('erreurs de page (info) : ' + erreursPage.slice(0, 3).join(' || '));

  log(erreurs === 0 ? 'TOUT EST BON' : `${erreurs} échec(s)`);
  annoter(erreurs === 0 ? 'notice' : 'error');
} catch (e) {
  log('ERREUR FATALE: ' + String(e.message).slice(0, 400));
  log('barre latérale : ' + (await page?.evaluate(() => (document.querySelector('.part.sidebar')?.innerText || '').replace(/\s+/g, ' ').slice(0, 250)).catch(() => '?')));
  await page?.screenshot({ path: path.join(LOGS, 'p19-echec.png') }).catch(() => {});
  annoter('error');
  erreurs++;
} finally {
  await app?.close().catch(() => {});
}
process.exit(erreurs === 0 ? 0 : 1);
