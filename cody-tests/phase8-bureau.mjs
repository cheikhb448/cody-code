// Test Phase 8 : la version installable (bureau) démarre et affiche Cody Code.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const { _electron: electron } = await import(pathToFileURL(process.env.PW_PATH || '/tmp/pw/node_modules/playwright/index.mjs').href);

const lignes = [];
const log = m => { console.log(m); lignes.push(m); };
const annoter = (niveau) => {
  const msg = lignes.join('\n').slice(-3500).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A');
  console.log(`::${niveau} title=Test phase 8 bureau::${msg}`);
};
let erreurs = 0;
const verifier = (ok, msg) => { log((ok ? 'OK ' : 'ÉCHEC ') + msg); if (!ok) erreurs++; };

const racine = process.argv[2] || '/home/runner/work/VSCode-linux-x64';
const exe = `${racine}/${process.argv[3] || 'cody-code'}`;
const TMP = process.env.CODY_TMP || '/tmp';
const LOGS = process.env.CODY_LOGS || '/tmp/cody-logs';
const dossier = `${TMP}/DropLink8`;
fs.rmSync(dossier, { recursive: true, force: true });
fs.cpSync('cody-tests/fixtures/DropLink', dossier, { recursive: true });
// Fichiers de types variés pour vérifier les icônes (Python, PDF, texte, image…)
for (const nom of ['exemple.py', 'document.pdf', 'notes.txt', 'photo.png', 'script.js', 'page.php', 'archive.zip', 'style.css', 'donnees.json', 'index.html', 'Main.java', 'main.c', 'lisez-moi.md', 'app.ts', 'Dockerfile', '.gitignore']) {
  fs.writeFileSync(`${dossier}/${nom}`, nom === 'exemple.py' ? 'def bonjour(nom):\n    return f"Salut {nom}"\n' : 'x\n');
}
fs.mkdirSync(LOGS, { recursive: true });
fs.rmSync(`${TMP}/cody-desk`, { recursive: true, force: true });

verifier(fs.existsSync(exe), `programme présent (${exe})`);
const ext = `${racine}/resources/app/extensions`;
verifier(fs.existsSync(ext), 'extensions intégrées présentes');
verifier(!fs.existsSync(`${ext}/copilot`), 'pas de Copilot dans le paquet');
verifier(!fs.existsSync(`${ext}/vscode-api-tests`), 'pas d\'extensions de test dans le paquet');
const produit = JSON.parse(fs.readFileSync(`${racine}/resources/app/product.json`, 'utf8'));
verifier(produit.nameLong === 'Cody Code', `nom du produit : ${produit.nameLong}`);

let app;
try {
  app = await electron.launch({
    executablePath: exe,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', `--user-data-dir=${TMP}/cody-desk/data`, `--extensions-dir=${TMP}/cody-desk/ext`, dossier],
    timeout: 120000
  });
  const page = await app.firstWindow();
  page.on('pageerror', e => log('ERREUR PAGE: ' + e.message.slice(0, 160)));
  await page.waitForSelector('.monaco-workbench', { timeout: 120000 });
  // Écran de test parfois petit (Windows) : on agrandit la fenêtre comme sur un vrai ordinateur
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setSize(1400, 900); w.center(); }).catch(() => {});
  await page.waitForTimeout(8000);
  log('taille de la fenêtre : ' + await page.evaluate(() => `${window.innerWidth}x${window.innerHeight}`));
  log('panneau latéral droit : ' + await page.evaluate(() => { const e = document.querySelector('.part.auxiliarybar'); if (!e) { return 'absent'; } const r = e.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)} ${getComputedStyle(e).display}`; }));
  await page.screenshot({ path: `${LOGS}/p8-bureau${process.platform === 'win32' ? '-win' : ''}.png` });
  // Sur une machine lente, le panneau de l'assistant peut arriver un peu plus tard : on patiente jusqu'à 40 s
  for (let i = 0; i < 40 && !/Cody Assistant|Salut/.test(await page.evaluate(() => document.body.innerText)); i++) await page.waitForTimeout(1000);
  // Le bandeau « mode restreint » arrive parfois un peu après le reste : on patiente jusqu'à 30 s
  for (let i = 0; i < 30 && !/mode restreint/i.test(await page.evaluate(() => document.body.innerText)); i++) await page.waitForTimeout(1000);
  const app_Maj = `${racine}/resources/app`;
  const texte = await page.evaluate(() => document.body.innerText);
  const classes = await page.evaluate(() => document.querySelector('.monaco-workbench')?.className ?? '');
  verifier(/Cody Assistant|Salut/.test(texte), 'panneau de l\'assistant Cody affiché');
  verifier(/DropLink/i.test(texte), 'le dossier ouvert est affiché dans l\'explorateur');
  verifier(/vs-dark|dark/.test(await page.evaluate(() => document.body.className)) || /dark/i.test(classes), 'thème sombre Cody par défaut');
  // Icônes de fichiers : pour chaque ligne de l'explorateur, quel glyphe / image est dessiné ?
  const icones = await page.evaluate(() => [...document.querySelectorAll('.part.sidebar .explorer-folders-view .monaco-list-row')].map(r => {
    const lab = r.querySelector('.monaco-icon-label');
    const nom = (r.querySelector('.label-name')?.textContent ?? '').trim();
    if (!lab) { return { nom, icone: 'aucun-label' }; }
    const av = getComputedStyle(lab, '::before');
    const police = av.fontFamily;
    const contenu = av.content;
    const image = (av.backgroundImage !== 'none' ? av.backgroundImage : (av.maskImage || '')).slice(-70);
    return { nom, contenu: contenu.slice(0, 6), police: police.slice(0, 40), largeur: av.width, image, classes: lab.className.replace('monaco-icon-label ', '').slice(0, 80) };
  }));
  for (const i of icones.slice(0, 40)) log('ICONE ' + JSON.stringify(i));
  const police = await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].map(f => `${f.family}:${f.status}`).join(', '); });
  log('polices chargées : ' + police);
  await page.locator('.part.sidebar').screenshot({ path: `${LOGS}/p8-icones${process.platform === 'win32' ? '-win' : ''}.png` }).catch(() => {});
  verifier(!/Copilot|Sign In|Open in Agents|Continue with GitHub/i.test(texte), 'aucune trace de Copilot / connexion GitHub dans l\'interface');
  // La seule fenêtre permise au démarrage : la demande de confiance du dossier (le terminal exécute du code)
  const fenetres = await page.locator('.monaco-dialog-box').allInnerTexts();
  verifier(fenetres.every(t => !/Copilot|GitHub|Sign in/i.test(t)) && await page.locator('.onboarding-a').count() === 0, `aucune fenêtre de bienvenue Copilot (fenêtres : ${fenetres.map(t => t.slice(0, 40).replace(/\s+/g, ' ')).join(' | ') || 'aucune'})`);
  log('interface : ' + texte.replace(/\s+/g, ' ').slice(0, 220));
  // Français par défaut sur la version installée (même sur un ordinateur réglé en anglais)
  verifier(/Explorateur/i.test(texte), 'interface en français : « Explorateur » affiché');
  verifier(fs.existsSync(`${ext}/cody-space/package.json`), 'extension Espace Cody présente dans le paquet');
  verifier(fs.existsSync(`${app_Maj}/extensions/cody-update/package.json`), 'extension « Mise à jour » présente dans le paquet');
  verifier(await page.locator('[aria-label*="Espace Cody"]').count() >= 1, 'l\'icône « Espace Cody » est dans la barre d\'activités de la version installée');
  verifier(!/\bExplorer\b/i.test(texte) && !/Restricted Mode/.test(texte), 'plus de texte anglais d\'origine (Explorer, Restricted Mode)');
  verifier(/mode restreint/i.test(texte), 'bandeau « mode restreint » en français');
  // Traces de VS Code / Microsoft : plus rien de visible
  const app_ = `${racine}/resources/app`;
  const nls = JSON.parse(fs.readFileSync(`${app_}/out/nls.messages.json`, 'utf8'));
  const restantsNls = nls.filter(t => typeof t === 'string' && /VS[ \u00a0\u202f]Code|Visual[ \u00a0\u202f]Studio[ \u00a0\u202f]Code|Code[ \u00a0\u202f]-[ \u00a0\u202f]OSS/.test(t));
  verifier(restantsNls.length === 0, `aucun « VS Code » dans les textes de l'interface (${restantsNls.length} restant(s) ${restantsNls.slice(0, 2).map(t => JSON.stringify(t.slice(0, 60))).join(' ')})`);
  const gros = fs.readFileSync(`${app_}/out/vs/workbench/workbench.desktop.main.js`, 'utf8');
  const restantsJs = (gros.match(/VS[ \u00a0\u202f]Code(?![ \u00a0\u202f](?:Dark|Light|High))|Visual[ \u00a0\u202f]Studio[ \u00a0\u202f]Code(?![ \u00a0\u202f]-[ \u00a0\u202f]Insiders)/g) || []).length;
  verifier(restantsJs === 0, `aucun « VS Code » dans le code de l'interface (${restantsJs} restant(s))`);
  verifier(!/corrompu|corrupt/i.test(texte), 'pas d\'alerte « installation corrompue » (sommes de contrôle à jour)');
  verifier(!/Microsoft/i.test(texte), 'aucun « Microsoft » à l\'écran au démarrage');
  const aide = (produit.documentationUrl && produit.requestFeatureUrl && produit.reportIssueUrl);
  verifier(!!aide, 'adresses d\'aide (documentation, suggestion, problème) renseignées');
  // Menu Aide complet
  try {
    await page.keyboard.press('Escape');
    await page.click('[aria-label="Menu de l\'application"]');
    await page.waitForTimeout(800);
    await page.click('.monaco-menu .action-label:has-text("Aide")');
    await page.waitForTimeout(800);
    const entrees = await page.$$eval('.monaco-menu .action-item', els => els.map(e => e.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean));
    log('menu Aide : ' + entrees.join(' | '));
    verifier(entrees.some(t => /Documentation/i.test(t)), 'menu Aide : Documentation');
    verifier(entrees.some(t => /Signaler un problème/i.test(t)), 'menu Aide : Signaler un problème');
    verifier(entrees.some(t => /requêtes? de fonctionnalit|demandes? de fonctionnalit|proposer une fonctionnalit/i.test(t)), 'menu Aide : proposer une fonctionnalité');
    verifier(entrees.some(t => /licence/i.test(t)), 'menu Aide : licence');
    verifier(!entrees.some(t => /@vscode|Copilot|Microsoft/i.test(t)), 'menu Aide : aucune entrée VS Code / Copilot');
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  } catch (e) { verifier(false, 'menu Aide inaccessible : ' + String(e.message).slice(0, 100)); }
  // Un panneau web (webview) s'affiche vraiment : on ouvre les statistiques de l'Espace Cody
  try {
    await page.keyboard.press('Control+Shift+P'); await page.waitForTimeout(500);
    await page.keyboard.type('>Espace Cody: Afficher les statistiques'); await page.waitForTimeout(1500);
    await page.keyboard.press('Enter');
    let vu = false;
    for (let i = 0; i < 25 && !vu; i++) {
      for (const f of page.frames()) {
        try { if (await f.locator('text=Statistiques de l’Espace Cody').count()) { vu = true; break; } } catch { /* cadre fermé */ }
      }
      if (!vu) { await page.waitForTimeout(1000); }
    }
    verifier(vu, 'un panneau web (webview) s\'affiche : statistiques de l\'Espace Cody');
    await page.keyboard.press('Control+w');
  } catch (e) { verifier(false, 'panneau web : ' + String(e.message).slice(0, 100)); }
  // Palette : aucune proposition Copilot
  try {
    await page.keyboard.press('Control+Shift+P'); await page.waitForTimeout(500);
    await page.keyboard.type('>Copilot'); await page.waitForTimeout(1500);
    const lignes = await page.$$eval('.quick-input-list .monaco-list-row', els => els.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
    verifier(lignes.every(t => !/gratuitement|for free/i.test(t)), `palette : pas de « Utiliser Copilot gratuitement » (${lignes.length} résultat(s))`);
    await page.keyboard.press('Escape');
  } catch (e) { log('palette ignorée : ' + String(e.message).slice(0, 100)); }
  // Page de bienvenue (procédures pas à pas) : aucun « VS Code » visible, même avec une espace insécable
  try {
    await page.keyboard.press('Control+Shift+P'); await page.waitForTimeout(500);
    await page.keyboard.type('>Bienvenue: Ouvrir la procédure pas à pas'); await page.waitForTimeout(1500);
    await page.keyboard.press('Enter'); await page.waitForTimeout(2500);
    const items = await page.$$eval('.quick-input-list .monaco-list-row', els => els.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
    verifier(items.length > 0 && items.every(t => !/VS[\s\u00a0\u202f]*Code|Visual[\s\u00a0\u202f]+Studio/i.test(t)), `procédures pas à pas : aucun « VS Code » visible (${items.length} entrée(s) : ${items.slice(0, 1).map(t => t.slice(0, 40)).join('')})`);
  } catch (e) { log('procédures ignorées : ' + String(e.message).slice(0, 100)); }
  // Les images ne sont pas du texte : l'étape « didacticiels vidéo » (image et vidéo « Visual Studio Code ») doit avoir disparu
  try {
    const rangee = t => page.locator('.quick-input-list .monaco-list-row', { hasText: t }).first();
    await page.keyboard.press('Escape'); await page.keyboard.press('F1'); await page.waitForTimeout(800);
    await page.keyboard.type('Ouvrir la procédure pas à pas', { delay: 30 });
    await rangee('Bienvenue: Ouvrir la procédure').click({ timeout: 15000 });
    await rangee('Démarrage de Cody Code').click({ timeout: 15000 });
    await page.locator('.getting-started-step').first().waitFor({ timeout: 15000 });
    const etapes = await page.locator('.getting-started-step').allInnerTexts();
    verifier(etapes.every(t => !/vid[ée]o/i.test(t)), `accueil : plus de didacticiel vidéo Microsoft (${etapes.length} étape(s))`);
    await page.screenshot({ path: `${LOGS}/p8-accueil.png` });
  } catch (e) { verifier(false, 'accueil : page « Démarrage » impossible à ouvrir : ' + String(e.message).slice(0, 150)); }
  // Stabilité : quelques actions simples, puis on vérifie que rien n'a planté et on mesure la mémoire
  let plantage = null;
  page.on('crash', () => { plantage = 'la fenêtre a planté'; });
  app.on('close', () => { plantage = plantage || 'l\'application s\'est fermée'; });
  try {
    await page.keyboard.press('Control+Shift+X'); // extensions
    await page.waitForTimeout(3000);
    await page.keyboard.press('Control+Shift+E'); // explorateur
    await page.waitForTimeout(1500);
    await page.keyboard.press('Control+,'); // paramètres
    await page.waitForTimeout(3000);
    await page.keyboard.press('Control+w');
    await page.keyboard.press('Control+`'); // terminal
    await page.waitForTimeout(6000);
    await page.keyboard.type('echo bonjour', { delay: 30 });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(3000);
    await page.waitForTimeout(15000); // on laisse tourner un moment
  } catch (e) { log('action ignorée : ' + String(e.message).slice(0, 120)); }
  const memoire = await app.evaluate(({ app: a }) => a.getAppMetrics().map(m => ({ type: m.type, mo: Math.round((m.memory.workingSetSize || 0) / 1024) }))).catch(() => []);
  const total = memoire.reduce((n, m) => n + m.mo, 0);
  log('mémoire (Mo) : ' + memoire.map(m => `${m.type}=${m.mo}`).join(' ') + ` | total=${total}`);
  verifier(!plantage, 'aucun plantage pendant l\'utilisation' + (plantage ? ' (' + plantage + ')' : ''));
  verifier(total > 0 && total < 2000, `mémoire totale raisonnable pour un petit PC (${total} Mo)`);
  const titre = await page.title();
  log('titre de la fenêtre : ' + titre);
  verifier(/Cody Code/.test(titre) || /DropLink/.test(titre), 'titre de la fenêtre');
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
