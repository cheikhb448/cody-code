// Test Phase 18 (version installée, Windows et Linux) : Espace Cody avec un vrai dossier de Windows
// (chemin C:\... avec espaces et accents) : ajout, arbre, langages, organisation, courbes, puis redémarrage (mémoire conservée).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { _electron: electron } = await import(pathToFileURL(process.env.PW_PATH || (process.platform === 'win32' ? 'C:/cody-tmp/pw/node_modules/playwright/index.mjs' : '/tmp/pw/node_modules/playwright/index.mjs')).href);

const lignes = [];
const log = m => { console.log(m); lignes.push(m); };
const annoter = (niveau) => {
  const msg = lignes.join('\n').slice(-3500).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A');
  console.log(`::${niveau} title=Test phase 18 espace bureau::${msg}`);
};
let erreurs = 0;
const verifier = (ok, msg) => { log((ok ? 'OK ' : 'ÉCHEC ') + msg); if (!ok) erreurs++; };

const enWin = process.platform === 'win32';
const racine = process.argv[2] || '/home/runner/work/VSCode-linux-x64';
const exe = path.join(racine, process.argv[3] || 'cody-code');
const TMP = process.env.CODY_TMP || (enWin ? 'C:\\cody-tmp' : '/tmp');
const LOGS = process.env.CODY_LOGS || (enWin ? 'C:\\cody-tmp\\logs' : '/tmp/cody-logs');
const base = path.join(TMP, 'cody-p18 été');            // espace + accent dans le chemin
const projet = path.join(base, 'Mon Site');
const donnees = path.join(base, 'data');
fs.rmSync(base, { recursive: true, force: true });
fs.mkdirSync(path.join(projet, 'app'), { recursive: true });
fs.mkdirSync(path.join(projet, 'public'), { recursive: true });
fs.mkdirSync(path.join(projet, 'données'), { recursive: true });
fs.mkdirSync(path.join(donnees, 'User'), { recursive: true });
fs.mkdirSync(LOGS, { recursive: true });
fs.writeFileSync(path.join(projet, 'composer.json'), '{ "name": "demo/site" }\n');
fs.writeFileSync(path.join(projet, 'app', 'index.php'), '<?php\necho "salut";\n');
fs.writeFileSync(path.join(projet, 'app', 'outils.php'), '<?php\nfunction a() {}\n');
fs.writeFileSync(path.join(projet, 'public', 'style.css'), 'body { color: red; }\n');
fs.writeFileSync(path.join(projet, 'public', 'script.js'), 'console.log(1);\n');
fs.writeFileSync(path.join(projet, 'données', 'été.txt'), 'bonjour\n');
fs.writeFileSync(path.join(projet, 'README.md'), '# Mon site\n');
// Test uniquement : pas de fenêtre de confiance, et fenêtres de confirmation intégrées (visibles pour le test)
fs.writeFileSync(path.join(donnees, 'User', 'settings.json'), JSON.stringify({ 'security.workspace.trust.enabled': false, 'window.dialogStyle': 'custom' }));

let app, page;
const lancer = async () => {
  app = await electron.launch({
    executablePath: exe,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', `--user-data-dir=${donnees}`, `--extensions-dir=${path.join(base, 'ext')}`, projet],
    timeout: 120000
  });
  page = await app.firstWindow();
  page.on('pageerror', e => log('ERREUR PAGE: ' + e.message.slice(0, 160)));
  await page.waitForSelector('.monaco-workbench', { timeout: 120000 });
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].setSize(1400, 900); }).catch(() => {});
  await page.waitForTimeout(8000);
};
const arreter = async () => { await app?.close().catch(() => {}); app = undefined; await new Promise(r => setTimeout(r, 3000)); };

const commande = async (texte) => {
  await page.keyboard.press('F1');
  await page.waitForSelector('.quick-input-widget input', { state: 'visible', timeout: 15000 });
  await page.keyboard.type(texte, { delay: 20 });
  await page.waitForTimeout(1000);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1000);
};
const choix = async (texte) => {
  await page.waitForSelector('.quick-input-widget', { state: 'visible', timeout: 10000 });
  await page.keyboard.type(texte, { delay: 20 });
  await page.waitForTimeout(600);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(900);
};
const ouvrirVue = async () => {
  const visible = await page.locator('.part.sidebar .composite.title', { hasText: /espace cod/i }).first().isVisible().catch(() => false);
  if (!visible) { await page.locator('.activitybar [aria-label*="Espace Cody"]').first().click(); await page.waitForTimeout(1200); }
};
const lignesArbre = () => page.evaluate(() => [...document.querySelectorAll('.pane-body .monaco-list-row')].map(r => r.innerText.replace(/\s+/g, ' ').trim()));
const attendreArbre = async (f, ms = 15000) => { const fin = Date.now() + ms; let l = []; while (Date.now() < fin) { l = await lignesArbre().catch(() => []); if (f(l)) return l; await page.waitForTimeout(500); } return l; };
const essai = async (nom, f) => {
  try { await f(); } catch (e) {
    verifier(false, `${nom} (${String(e.message).split('\n')[0].slice(0, 160)})`);
    await page.screenshot({ path: path.join(LOGS, `p18-${nom}.png`) }).catch(() => {});
    await page.keyboard.press('Escape').catch(() => {});
  }
};

try {
  await lancer();

  await essai('ajout', async () => {
    await ouvrirVue();
    await commande('Espace Cody: Ajouter le dossier ouvert');
    let l = await attendreArbre(x => x.some(r => r.includes('Mon Site')));
    log('arbre : ' + l.slice(0, 5).join(' | '));
    verifier(l.some(r => r.includes('Mon Site')), 'le dossier « Mon Site » (chemin avec espaces et accents) apparaît dans l’arbre');
    await page.locator('.pane-body .monaco-list-row', { hasText: 'Mon Site' }).first().click();
    await page.keyboard.press('ArrowRight');
    l = await attendreArbre(x => x.some(r => /données/.test(r)) && x.some(r => /composer\.json/.test(r)));
    log('arbre déplié : ' + l.slice(0, 8).join(' | '));
    verifier(l.some(r => /app/.test(r)) && l.some(r => /public/.test(r)) && l.some(r => /composer\.json/.test(r)), 'le contenu du dossier s’affiche (app, public, composer.json…)');
    verifier(l.some(r => /données/.test(r)), 'le sous-dossier « données » (avec accent) s’affiche');
    await page.locator('.pane-body .monaco-list-row', { hasText: 'données' }).first().click();
    await page.keyboard.press('ArrowRight');
    l = await attendreArbre(x => x.some(r => /été\.txt/.test(r)));
    verifier(l.some(r => /été\.txt/.test(r)), 'le fichier « été.txt » apparaît en dépliant « données »');
    await page.screenshot({ path: path.join(LOGS, 'p18-arbre.png') });
  });

  await essai('langages', async () => {
    await commande('Espace Cody: Changer la manière d');
    await choix('Par langage');
    const l = await attendreArbre(x => x.some(r => /PHP/.test(r)));
    log('par langage : ' + l.slice(0, 8).join(' | '));
    verifier(l.some(r => /PHP/.test(r)) && l.some(r => /CSS|JavaScript|Markdown|JSON/.test(r)), 'affichage « Par langage » : PHP, CSS, JavaScript… reconnus');
    await commande('Espace Cody: Changer la manière d');
    await choix('Mes groupes');
  });

  await essai('stats', async () => {
    await commande('Espace Cody: Afficher les statistiques');
    let svg = 0, cadre = null;
    for (let i = 0; i < 40 && !svg; i++) {
      for (const f of page.frames()) {
        try { const n = await f.locator('.graphe svg').count(); if (n) { svg = n; cadre = f; break; } } catch { /* cadre fermé */ }
      }
      if (!svg) { await page.waitForTimeout(1000); }
    }
    verifier(svg >= 1, 'les courbes se dessinent pour ce dossier');
    if (cadre) {
      const legende = (await cadre.locator('ul.legende li').allInnerTexts()).map(x => x.replace(/\s+/g, ' '));
      log('légende : ' + legende.slice(0, 5).join(' | '));
      verifier(legende.some(x => /PHP\s*2/.test(x)), 'la légende compte bien 2 fichiers PHP');
    }
    await page.screenshot({ path: path.join(LOGS, 'p18-stats.png') });
    await page.keyboard.press('Control+w');
    await page.waitForTimeout(800);
  });

  await essai('organisation', async () => {
    await ouvrirVue();
    // On ouvre « outils.php » depuis l'arbre de l'Espace Cody, puis on l'ajoute à la racine de l'espace
    let l = await lignesArbre();
    if (!l.some(r => /^app\b/.test(r))) { await page.locator('.pane-body .monaco-list-row', { hasText: 'Mon Site' }).first().click(); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(1000); }
    await page.locator('.pane-body .monaco-list-row', { hasText: /^app\b/ }).first().click();
    await page.keyboard.press('ArrowRight');
    l = await attendreArbre(x => x.some(r => /outils\.php/.test(r)));
    log('arbre avant ouverture : ' + l.slice(0, 10).join(' | '));
    await page.locator('.pane-body .monaco-list-row', { hasText: 'outils.php' }).first().dblclick();
    const ouvert = await page.locator('.tabs-container .tab', { hasText: 'outils.php' }).first().waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
    verifier(ouvert, 'outils.php s’ouvre depuis l’Espace Cody');
    await commande('Espace Cody: Ajouter les fichiers ouverts');
    await ouvrirVue();
    l = await lignesArbre();
    log('après ajout des fichiers ouverts : ' + l.slice(0, 10).join(' | '));
    await commande('Espace Cody: Organiser automatiquement');
    if (!await page.waitForSelector('.quick-input-widget', { state: 'visible', timeout: 5000 }).then(() => true).catch(() => false)) {
      log('pas de liste de choix ; messages : ' + (await page.locator('.notification-toast, .notifications-toasts').allInnerTexts().catch(() => [])).join(' | ').replace(/\s+/g, ' ').slice(0, 300));
    }
    await choix('Intelligente');
    await page.waitForSelector('.monaco-dialog-box', { timeout: 15000 });
    const msg = (await page.locator('.monaco-dialog-box').first().innerText()).replace(/\s+/g, ' ');
    log('confirmation : ' + msg.slice(0, 140));
    verifier(/fichier/.test(msg) && /groupe/.test(msg), 'une confirmation claire est demandée avant d’organiser');
    await page.locator('.monaco-dialog-box .dialog-buttons a, .monaco-dialog-box .dialog-buttons .monaco-button', { hasText: 'Organiser' }).first().click();
    await page.waitForTimeout(1500);
    await ouvrirVue();
    l = await attendreArbre(x => x.some(r => /Mon Site|Code source|PHP/.test(r)));
    log('après organisation : ' + l.slice(0, 6).join(' | '));
    verifier(l.some(r => /Mon Site|Code source|PHP/.test(r)), 'le fichier est rangé dans un groupe (projet reconnu malgré le chemin Windows)');
    await commande('Espace Cody: Annuler la dernière organisation');
    const a = await attendreArbre(x => x.some(r => /outils\.php/.test(r)));
    verifier(a.some(r => /outils\.php/.test(r)), 'l’annulation remet le fichier à la racine');
  });

  // Redémarrage : l'espace doit être retrouvé tel quel
  await arreter();
  await lancer();
  await essai('redemarrage', async () => {
    await ouvrirVue();
    const l = await attendreArbre(x => x.some(r => /Mon Site/.test(r)), 20000);
    log('après redémarrage : ' + l.slice(0, 5).join(' | '));
    verifier(l.some(r => /Mon Site/.test(r)), 'après redémarrage : le dossier ajouté est toujours dans l’Espace Cody');
    await page.screenshot({ path: path.join(LOGS, 'p18-redemarrage.png') });
  });

  // Un fichier de l'espace s'ouvre dans l'éditeur
  await essai('ouvrir', async () => {
    await page.locator('.pane-body .monaco-list-row', { hasText: 'Mon Site' }).first().click();
    await page.keyboard.press('ArrowRight');
    const l = await attendreArbre(x => x.some(r => /README\.md/.test(r)));
    verifier(l.some(r => /README\.md/.test(r)), 'le dossier se déplie après redémarrage');
    await page.locator('.pane-body .monaco-list-row', { hasText: 'README.md' }).first().dblclick();
    const ok = await page.locator('.tabs-container .tab', { hasText: 'README.md' }).first().waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
    verifier(ok, 'double-clic sur un fichier de l’Espace Cody : il s’ouvre dans l’éditeur');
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
