// Test Phase 14 (version installée) : fonctions de VS Code restées « à confirmer » + mode PC modeste.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const { _electron: electron } = await import(pathToFileURL(process.env.PW_PATH || '/tmp/pw/node_modules/playwright/index.mjs').href);

const lignes = [];
const log = m => { console.log(m); lignes.push(m); };
const annoter = (niveau) => {
  const msg = lignes.join('\n').slice(-3500).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A');
  console.log(`::${niveau} title=Test phase 14 bureau::${msg}`);
};
let erreurs = 0;
const verifier = (ok, msg) => { log((ok ? 'OK ' : 'ÉCHEC ') + msg); if (!ok) erreurs++; };

const racine = process.argv[2] || '/home/runner/work/VSCode-linux-x64';
const exe = `${racine}/${process.argv[3] || 'cody-code'}`;
const TMP = process.env.CODY_TMP || '/tmp';
const LOGS = process.env.CODY_LOGS || '/tmp/cody-logs';
const base = `${TMP}/cody-p14`;
const dossier = `${base}/Projet`;
const reglagesFichier = `${base}/data/User/settings.json`;
fs.rmSync(base, { recursive: true, force: true });
fs.mkdirSync(`${dossier}/sous`, { recursive: true });
fs.mkdirSync(`${dossier}/.vscode`);
fs.mkdirSync(`${base}/data/User`, { recursive: true });
fs.mkdirSync(LOGS, { recursive: true });
fs.writeFileSync(`${dossier}/sous/autre.txt`, 'x\n');
fs.writeFileSync(`${dossier}/ancien.txt`, 'a\n');
fs.writeFileSync(`${dossier}/app.js`, 'let total = 40;\ntotal += 2;\nconsole.log(total);\n');
fs.writeFileSync(`${dossier}/m.ts`, 'const a: number = 1;\n');
fs.writeFileSync(`${dossier}/.vscode/launch.json`, JSON.stringify({ version: '0.2.0', configurations: [{ type: 'node', request: 'launch', name: 'Lancer test', program: '${workspaceFolder}/app.js', stopOnEntry: true }] }));
// Test uniquement : pas de fenêtre de confiance. Deux réglages « personnels » que le mode PC modeste ne doit pas perdre.
fs.writeFileSync(reglagesFichier, JSON.stringify({ 'security.workspace.trust.enabled': false, 'editor.minimap.enabled': true, 'terminal.integrated.scrollback': 9000 }));

const lireReglages = () => { try { return JSON.parse(fs.readFileSync(reglagesFichier, 'utf8')); } catch { return {}; } };

let app, page;
const attendre = async (f, ms = 15000) => { const fin = Date.now() + ms; while (Date.now() < fin) { try { if (await f()) return true; } catch { /* pas encore prêt */ } await page.waitForTimeout(500); } return false; };
const commande = async (texte) => {
  await page.keyboard.press('F1');
  await page.waitForSelector('.quick-input-widget input', { state: 'visible', timeout: 15000 });
  await page.keyboard.type(texte, { delay: 30 });
  await page.waitForTimeout(1000);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);
};
const essai = async (nom, f) => {
  try { await f(); } catch (e) {
    verifier(false, `${nom} (${String(e.message).split('\n')[0].slice(0, 140)})`);
    await page.screenshot({ path: `${LOGS}/p14-${nom}.png` }).catch(() => {});
    await page.keyboard.press('Escape').catch(() => {});
  }
};
const ligne = (nom) => page.locator('.explorer-folders-view .monaco-list-row', { hasText: nom }).first();

try {
  app = await electron.launch({
    executablePath: exe,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', `--user-data-dir=${base}/data`, `--extensions-dir=${base}/ext`, dossier],
    timeout: 120000
  });
  page = await app.firstWindow();
  page.on('pageerror', e => log('ERREUR PAGE: ' + e.message.slice(0, 160)));
  await page.waitForSelector('.monaco-workbench', { timeout: 120000 });
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setSize(1400, 900); }).catch(() => {});
  await page.waitForTimeout(8000);

  await essai('couper-coller', async () => {
    await ligne('ancien.txt').click();
    await page.keyboard.press('Control+x');
    await page.waitForTimeout(500);
    await ligne('sous').click();
    await page.waitForTimeout(500);
    await page.keyboard.press('Control+v');
    const ok = await attendre(() => fs.existsSync(`${dossier}/sous/ancien.txt`) && !fs.existsSync(`${dossier}/ancien.txt`));
    verifier(ok, 'explorateur : couper / coller déplace le fichier');
  });

  await essai('modeste', async () => {
    await commande('activer le mode PC modeste');
    const actif = await attendre(() => lireReglages()['terminal.integrated.scrollback'] === 500 && lireReglages()['editor.minimap.enabled'] === false);
    verifier(actif, 'mode PC modeste : activé');
    // 2e activation : ne doit pas remplacer les réglages notés avant la 1re
    await commande('activer le mode PC modeste');
    await page.waitForTimeout(3000);
    await commande('désactiver le mode PC modeste');
    await attendre(() => lireReglages()['terminal.integrated.scrollback'] === 9000 && !('git.autorefresh' in lireReglages()));
    const r = lireReglages();
    verifier(r['terminal.integrated.scrollback'] === 9000 && r['editor.minimap.enabled'] === true, `mode PC modeste : les réglages personnels reviennent (scrollback=${r['terminal.integrated.scrollback']}, minimap=${r['editor.minimap.enabled']})`);
    verifier(!('git.autorefresh' in r) && !('workbench.reduceMotion' in r), 'mode PC modeste : les réglages ajoutés par le mode sont retirés');
  });

  await essai('zen', async () => {
    const plein = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen());
    await commande('View: Toggle Zen Mode');
    verifier(await attendre(plein), 'mode Zen : passe en plein écran');
    await commande('View: Toggle Zen Mode');
    verifier(await attendre(async () => !(await plein())), 'mode Zen : sortie du plein écran');
  });

  await essai('typescript', async () => {
    await ligne('m.ts').dblclick();
    const args = () => execFileSync('ps', ['-eo', 'args']).toString().split('\n').filter(l => /tsserver/i.test(l)).join('\n');
    const ok = await attendre(() => /max-old-space-size=1536\b/.test(args()), 40000);
    verifier(ok, 'TypeScript : mémoire limitée à 1536 Mo (petits PC)');
  });

  await essai('espion', async () => {
    await ligne('app.js').dblclick();
    await page.waitForTimeout(2000);
    await page.keyboard.press('F5');
    await page.waitForSelector('.debug-toolbar', { timeout: 40000 });
    await page.keyboard.press('Control+Shift+d');
    const entete = page.locator('.debug-viewlet .pane-header', { hasText: /Espion|Watch/i }).first();
    await entete.waitFor({ timeout: 20000 });
    // Le débogueur peut reprendre le focus juste après l'arrêt d'entrée : on attend la zone de saisie, et on réessaie
    const champ = page.locator('.debug-viewlet input[type="text"]').first();
    let ok = false;
    for (let n = 1; n <= 3 && !ok; n++) {
      await entete.hover();
      await entete.locator('[aria-label*="expression" i]').first().click();
      try {
        await champ.waitFor({ timeout: 5000 });
        await champ.pressSequentially('6*7', { delay: 40 });
        await champ.press('Enter');
      } catch (e) { log(`expression surveillée : essai ${n} sans zone de saisie`); continue; }
      ok = await attendre(async () => /6\*7[\s=:]*42/.test((await page.locator('.debug-viewlet').first().innerText()).replace(/\s+/g, ' ')), 10000);
    }
    verifier(ok, 'débogage : expression surveillée « 6*7 » évaluée à 42');
    await page.screenshot({ path: `${LOGS}/p14-espion.png` });
    await page.keyboard.press('Shift+F5');
    await page.waitForTimeout(2000);
  });

  await essai('profil', async () => {
    await commande('Profiles: New Profile');
    const editeur = page.locator('.profiles-editor').first();
    await editeur.waitFor({ timeout: 20000 });
    await editeur.locator('.monaco-button', { hasText: /^(Créer|Create)$/ }).first().click();
    const dir = `${base}/data/User/profiles`;
    const ok = await attendre(() => fs.existsSync(dir) && fs.readdirSync(dir).length > 0);
    verifier(ok, 'profils : un nouveau profil peut être créé');
    await page.screenshot({ path: `${LOGS}/p14-profil.png` });
  });

  log(erreurs === 0 ? 'TOUT EST BON' : `${erreurs} échec(s)`);
  annoter(erreurs === 0 ? 'notice' : 'error');
} catch (e) {
  log('ERREUR FATALE: ' + String(e.message).slice(0, 400));
  annoter('error');
  erreurs++;
} finally {
  await app?.close().catch(() => {});
}
process.exit(erreurs === 0 ? 0 : 1);
