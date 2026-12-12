// Test Phase 13 : Espace Cody (arborescence de fichiers, affichages, courbes de langages, organisation automatique) dans le vrai éditeur.
import { chromium } from '/tmp/pw/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const lignes = [];
const log = m => { console.log(m); lignes.push(m); };
const annoter = niveau => {
  const msg = lignes.join('\n').slice(-3500).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A');
  console.log(`::${niveau} title=Test phase 13 espace::${msg}`);
};
let erreurs = 0;
const verifier = (ok, msg) => { log((ok ? 'OK ' : 'ÉCHEC ') + msg); if (!ok) erreurs++; };
const essai = async (nom, f) => { try { await f(); } catch (e) { log(`ÉCHEC ${nom} (erreur : ${String(e.message).slice(0, 200)})`); erreurs++; } };

const dossier = '/tmp/DropLink13';
fs.rmSync(dossier, { recursive: true, force: true });
fs.cpSync('cody-tests/fixtures/DropLink', dossier, { recursive: true });
fs.mkdirSync('/tmp/cody-logs', { recursive: true });

let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1671, height: 941 }, locale: 'en-US' });
  await page.goto(`http://127.0.0.1:8080/?folder=${dossier}`, { waitUntil: 'load' });
  await page.waitForSelector('.monaco-workbench', { timeout: 120000 });
  await page.waitForTimeout(8000);

  const commande = async texte => {
    await page.keyboard.press('F1');
    // Si la palette ne s'ouvre pas (le focus est resté dans une page web intégrée), on redonne le focus à l'éditeur puis on réessaie
    if (!await page.waitForSelector('.quick-input-widget', { state: 'visible', timeout: 4000 }).then(() => true).catch(() => false)) {
      await page.locator('.part.statusbar').first().click({ position: { x: 300, y: 10 } }).catch(() => {});
      await page.locator('.part.sidebar .pane-body').first().click().catch(() => {});
      await page.keyboard.press('F1');
    }
    await page.waitForSelector('.quick-input-widget', { state: 'visible', timeout: 10000 });
    await page.keyboard.type(texte, { delay: 15 });
    await page.waitForTimeout(900);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(900);
  };
  const choix = async texte => { // liste de choix ouverte : on tape pour filtrer puis Entrée
    await page.waitForSelector('.quick-input-widget', { state: 'visible', timeout: 10000 });
    await page.keyboard.type(texte, { delay: 15 });
    await page.waitForTimeout(600);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(900);
  };
  const ouvrirVue = async () => { // ouvre la vue seulement si elle n'est pas déjà visible (un 2e clic la refermerait)
    const visible = await page.locator('.part.sidebar .composite.title', { hasText: /espace cod/i }).first().isVisible().catch(() => false);
    if (!visible) { await page.locator('.activitybar [aria-label*="Espace Cody"]').first().click(); await page.waitForTimeout(1200); }
  };
  const lignesArbre = () => page.evaluate(() => [...document.querySelectorAll('.pane-body .monaco-list-row')].map(r => r.innerText.replace(/\s+/g, ' ').trim()));

  // 1. L'icône « Espace Cody » est dans la barre d'activités
  await essai('icône', async () => {
    const n = await page.locator('.activitybar [aria-label*="Espace Cody"]').count();
    verifier(n >= 1, 'icône « Espace Cody » dans la barre d’activités');
  });

  // 2. Ouvrir la vue : message d'accueil quand l'espace est vide
  await essai('vue vide', async () => {
    await page.locator('.activitybar [aria-label*="Espace Cody"]').first().click();
    await page.waitForTimeout(1500);
    const texte = await page.evaluate(() => document.body.innerText);
    verifier(/Bienvenue dans votre/.test(texte) && /Ajouter des fichiers/.test(texte), 'message d’accueil et boutons quand l’espace est vide');
    await page.screenshot({ path: '/tmp/cody-logs/p13-vide.png' });
  });

  // 3. Les commandes sont dans la palette (en français)
  await essai('palette', async () => {
    await page.keyboard.press('F1');
    await page.waitForSelector('.quick-input-widget', { state: 'visible' });
    await page.keyboard.type('Espace Cody:', { delay: 15 });
    await page.waitForTimeout(1000);
    const rows = await page.evaluate(() => [...document.querySelectorAll('.quick-input-list .monaco-list-row')].map(r => r.innerText.replace(/\s+/g, ' ')));
    log('palette : ' + rows.slice(0, 6).join(' | '));
    verifier(rows.length >= 6, 'les commandes « Espace Cody : … » sont dans la palette (' + rows.length + ' visibles)');
    await page.keyboard.press('Escape');
  });

  // 4. Ajouter le dossier ouvert : il apparaît dans l'arbre et se déplie
  await essai('ajout du dossier', async () => {
    await commande('Espace Cody: Ajouter le dossier ouvert');
    await page.waitForTimeout(2500);
    let l = await lignesArbre();
    log('arbre : ' + l.slice(0, 6).join(' | '));
    verifier(l.some(x => x.includes('DropLink13')), 'le dossier ajouté apparaît dans l’arbre');
    await page.locator('.pane-body .monaco-list-row', { hasText: 'DropLink13' }).first().click();
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(1500);
    l = await lignesArbre();
    log('arbre déplié : ' + l.slice(0, 8).join(' | '));
    verifier(l.length > 2, 'le dossier se déplie et montre son contenu');
    await page.screenshot({ path: '/tmp/cody-logs/p13-arbre.png' });
  });

  // 5. Changer la manière d'afficher : par langage
  await essai('affichage par langage', async () => {
    await commande('Espace Cody: Changer la manière d');
    await choix('Par langage');
    await page.waitForTimeout(2000);
    const l = await lignesArbre();
    log('par langage : ' + l.slice(0, 8).join(' | '));
    verifier(l.some(x => /PHP/.test(x)) && l.some(x => /JSON|Markdown|HTML|JavaScript/.test(x)), 'affichage « Par langage » : les langages des fichiers apparaissent');
    await page.screenshot({ path: '/tmp/cody-logs/p13-langages.png' });
    await commande('Espace Cody: Changer la manière d');
    await choix('Par type de fichier');
    await page.waitForTimeout(1500);
    const t = await lignesArbre();
    verifier(t.some(x => /Code|Web|Configuration|Documents/.test(x)), 'affichage « Par type de fichier » : ' + t.slice(0, 4).join(' | '));
    await commande('Espace Cody: Changer la manière d');
    await choix('Mes groupes');
    await page.waitForTimeout(1200);
  });

  // 6. Panneau de statistiques (courbe circulaire)
  await essai('statistiques', async () => {
    await commande('Espace Cody: Afficher les statistiques');
    await page.waitForTimeout(5000);
    const onglet = await page.locator('.tabs-container .tab', { hasText: 'Statistiques' }).count();
    verifier(onglet >= 1, 'l’onglet « Statistiques de l’Espace Cody » s’ouvre');
    let svg = 0, boutons = 0, cadre = null;
    for (let essaiN = 0; essaiN < 30 && !svg; essaiN++) { // le panneau peut mettre du temps à s'afficher sur un PC lent
      for (const f of page.frames()) {
        try { const n = await f.locator('.graphe svg').count(); if (n) { svg = n; boutons = await f.locator('#types button').count(); cadre = f; break; } } catch { /* cadre fermé */ }
      }
      if (!svg) { await page.waitForTimeout(1000); }
    }
    if (!svg) { await page.screenshot({ path: '/tmp/cody-logs/p13-stats-echec.png' }).catch(() => { }); }
    verifier(svg >= 1, 'la courbe est dessinée dans le panneau (' + svg + ' graphique, ' + boutons + ' types de courbe)');
    if (cadre) {
      const legende = await cadre.locator('ul.legende li').allInnerTexts();
      log('légende : ' + legende.slice(0, 4).map(x => x.replace(/\s+/g, ' ')).join(' | '));
      verifier(legende.some(x => /PHP/.test(x)), 'la légende contient les langages du projet');
      await cadre.locator('#types button[data-k="barres"]').click();
      await page.waitForTimeout(800);
      verifier(await cadre.locator('.graphe svg').count() >= 1, 'changement de courbe (barres) fonctionne');
      await cadre.locator('#types button[data-k="camembert"]').click();
      await page.waitForTimeout(800);
    }
    await page.screenshot({ path: '/tmp/cody-logs/p13-stats.png' });
    await page.keyboard.press('Control+w');
  });

  // 7. Organisation automatique : on ajoute un fichier ouvert (non classé) puis on organise
  await essai('organisation', async () => {
    // On passe par la palette de commandes (F1) plutôt que Ctrl+P : le focus peut rester dans l'onglet des courbes (page web intégrée)
    await commande('Go to File');
    await page.waitForSelector('.quick-input-widget input', { state: 'visible', timeout: 15000 });
    await page.waitForTimeout(800);
    await page.keyboard.type('database.php', { delay: 25 });
    await page.waitForSelector('.quick-input-list .monaco-list-row', { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(900); await page.keyboard.press('Enter');
    const ouvert = await page.locator('.tabs-container .tab', { hasText: 'database.php' }).first().waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
    log('database.php ouvert dans l’éditeur : ' + ouvert);
    await page.waitForTimeout(1000);
    await commande('Espace Cody: Ajouter les fichiers ouverts');
    await page.waitForTimeout(1500);
    await ouvrirVue();
    await commande('Espace Cody: Organiser automatiquement');
    if (!await page.waitForSelector('.quick-input-widget', { state: 'visible', timeout: 5000 }).then(() => true).catch(() => false)) {
      log('pas de liste de choix ; messages : ' + (await page.locator('.notification-toast, .notifications-toasts').allInnerTexts().catch(() => [])).join(' | ').replace(/\s+/g, ' ').slice(0, 300));
      log('arbre : ' + (await lignesArbre()).slice(0, 8).join(' | '));
    }
    await choix('Intelligente');
    await page.waitForSelector('.monaco-dialog-box', { timeout: 10000 });
    const msg = await page.locator('.monaco-dialog-box').first().innerText().catch(() => '');
    log('confirmation : ' + msg.replace(/\s+/g, ' ').slice(0, 160));
    verifier(/fichier/.test(msg) && /groupe/.test(msg), 'une confirmation claire est demandée avant d’organiser');
    await page.locator('.monaco-dialog-box .dialog-buttons a, .monaco-dialog-box .dialog-buttons .monaco-button', { hasText: 'Organiser' }).first().click();
    await page.waitForTimeout(1500);
    await ouvrirVue();
    let l = await lignesArbre();
    if (!l.length) { log('barre latérale : ' + (await page.evaluate(() => document.querySelector('.part.sidebar')?.innerText.replace(/\s+/g, ' ').slice(0, 200))) ); await page.locator('.activitybar [aria-label*="Espace Cody"]').first().click(); await page.waitForTimeout(1200); l = await lignesArbre(); }
    log('après organisation : ' + l.slice(0, 8).join(' | '));
    verifier(l.some(x => /DropLink13|Fichiers sans projet|Code source|Texte|PHP/.test(x)), 'des groupes ont été créés automatiquement');
    await page.screenshot({ path: '/tmp/cody-logs/p13-organise.png' });
    await commande('Espace Cody: Annuler la dernière organisation');
    await page.waitForTimeout(1200);
    await ouvrirVue();
    let apres = [];
    for (let i = 0; i < 8 && !apres.some(x => /database\.php/.test(x)); i++) { await page.waitForTimeout(800); apres = await lignesArbre(); }
    if (!apres.length) { log('barre latérale : ' + (await page.evaluate(() => document.querySelector('.part.sidebar')?.innerText.replace(/\s+/g, ' ').slice(0, 300)))); await page.screenshot({ path: '/tmp/cody-logs/p13-annuler.png' }); }
    log('après annulation : ' + apres.slice(0, 8).join(' | '));
    verifier(apres.some(x => /database\.php/.test(x)), 'l’annulation remet le fichier à la racine');
  });

  // 8. Nouveau groupe
  await essai('nouveau groupe', async () => {
    await ouvrirVue();
    await commande('Espace Cody: Nouveau groupe');
    await page.waitForSelector('.quick-input-widget input', { timeout: 10000 });
    await page.keyboard.type('Mes tests', { delay: 15 }); await page.keyboard.press('Enter');
    await page.waitForTimeout(1200);
    const l = await lignesArbre();
    verifier(l.some(x => x.includes('Mes tests')), 'un groupe peut être créé à la main');
  });

  // 9. Les noms Microsoft / VS Code n'apparaissent pas dans la vue
  await essai('noms', async () => {
    const t = await page.evaluate(() => document.querySelector('.pane-body')?.innerText || '');
    verifier(!/Visual Studio Code|VS Code|Microsoft/.test(t), 'aucun nom « VS Code » / « Microsoft » dans la vue');
  });
} catch (e) {
  log('ÉCHEC général : ' + String(e.message).slice(0, 300)); erreurs++;
  try { await browser?.contexts()[0]?.pages()[0]?.screenshot({ path: '/tmp/cody-logs/p13-echec.png' }); } catch { /* rien */ }
} finally {
  await browser?.close();
}
annoter(erreurs ? 'error' : 'notice');
process.exit(erreurs ? 1 : 0);
