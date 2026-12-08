// Test Phase 17 : Cody Assistant quand le service d'IA va mal (clé refusée, introuvable, limite, panne, réponse illisible).
// Vérifie : message clair en français, panneau jamais bloqué, et les messages d'erreur ne sont jamais renvoyés au service.
import { chromium } from '/tmp/pw/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import http from 'node:http';

const lignes = [];
const log = m => { console.log(m); lignes.push(m); };
const annoter = (niveau) => {
  const msg = lignes.join('\n').slice(-3500).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A');
  console.log(`::${niveau} title=Test phase 17 assistant erreurs::${msg}`);
};
let erreurs = 0;
const verifier = (ok, msg) => { log((ok ? 'OK ' : 'ÉCHEC ') + msg); if (!ok) erreurs++; };

const dossier = '/tmp/DropLink17';
fs.rmSync(dossier, { recursive: true, force: true });
fs.cpSync('cody-tests/fixtures/DropLink', dossier, { recursive: true });
fs.mkdirSync('/tmp/cody-logs', { recursive: true });

// Faux service d'IA dont le comportement change selon le scénario demandé
let scenario = 'ok';
const recus = [];
const faux = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'content-type, authorization');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  let corps = '';
  req.on('data', d => { corps += d; });
  req.on('end', () => {
    recus.push(corps);
    const json = (code, objet) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(objet)); };
    if (scenario === '401') return json(401, { error: { message: 'Incorrect API key provided' } });
    if (scenario === '404') return json(404, { error: { message: 'model not found' } });
    if (scenario === '429') return json(429, { error: { message: 'rate limit' } });
    if (scenario === '500') { res.writeHead(500, { 'Content-Type': 'text/plain' }); return res.end('boom'); }
    if (scenario === 'page') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<html>Ollama is running</html>'); }
    if (scenario === 'vide') return json(200, { choices: [] });
    return json(200, { choices: [{ message: { content: 'Réponse correcte de Cody' } }] });
  });
});
await new Promise(r => faux.listen(9098, '127.0.0.1', r));

let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1671, height: 941 }, locale: 'fr-FR' });
  page.on('pageerror', e => log('ERREUR PAGE: ' + e.message.slice(0, 160)));
  await page.goto(`http://127.0.0.1:8080/?folder=${dossier}`, { waitUntil: 'load' });
  await page.waitForSelector('.monaco-workbench', { timeout: 120000 });
  await page.waitForTimeout(5000);

  const etapeSaisie = async (texte) => {
    await page.waitForSelector('.quick-input-widget:not(.hidden) input', { timeout: 15000 });
    await page.keyboard.press('Control+a');
    await page.keyboard.type(texte, { delay: 20 });
    await page.waitForTimeout(500);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(700);
  };
  // Pas encore configuré : Cody propose un bouton « configurer » sous sa réponse
  await page.fill('.cody-assistant-textarea', 'Bonjour Cody');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.cody-assistant-action', { timeout: 15000 });
  await page.click('.cody-assistant-action');
  await etapeSaisie('http://127.0.0.1:9098/v1/chat/completions');
  await etapeSaisie('modele-test');
  await etapeSaisie('cle-test');
  await page.waitForTimeout(1000);

  const contenu = () => page.$eval('.cody-assistant-content', e => e.innerText.replace(/\s+/g, ' '));
  const envoyer = async (texte) => {
    await page.fill('.cody-assistant-textarea', texte);
    await page.keyboard.press('Enter');
  };
  const attendreTexte = async (re, ms = 15000) => {
    const fin = Date.now() + ms;
    while (Date.now() < fin) { if (re.test(await contenu())) return true; await page.waitForTimeout(300); }
    return false;
  };

  // Premier envoi : accord à donner une seule fois
  scenario = '401';
  await envoyer('Question A');
  await page.getByRole('button', { name: 'Autoriser' }).click({ timeout: 15000 });
  verifier(await attendreTexte(/code 401/), 'clé refusée (401) : message clair avec le code');
  verifier(/Incorrect API key provided/.test(await contenu()), 'le message du service est repris');
  verifier(!/Cody réfléchit/.test(await contenu()), 'plus de « Cody réfléchit… » après l\'erreur');

  const cas = [
    ['404', /introuvable/, 'adresse ou modèle introuvable (404)'],
    ['429', /Trop de demandes/, 'limite atteinte (429)'],
    ['500', /problème de son côté/, 'panne du service (500)'],
    ['page', /pas renvoyé de réponse lisible/, 'réponse qui n\'est pas du JSON (page web)'],
    ['vide', /pas renvoyé de réponse lisible/, 'réponse sans texte (choices vide)'],
  ];
  let n = 0;
  for (const [nom, re, libelle] of cas) {
    scenario = nom;
    n++;
    const avant = recus.length;
    await envoyer('Question ' + nom);
    verifier(await attendreTexte(re), libelle + ' : message clair');
    verifier(recus.length === avant + 1, libelle + ' : la demande est bien partie une seule fois');
  }
  await page.screenshot({ path: '/tmp/cody-logs/p17-erreurs.png' });

  // Après toutes ces erreurs, le panneau marche encore : réponse correcte
  scenario = 'ok';
  await envoyer('Question finale');
  verifier(await attendreTexte(/Réponse correcte de Cody/), 'après les erreurs : une réponse normale s\'affiche (panneau jamais bloqué)');

  // Les messages d'erreur ne doivent jamais repartir vers le service avec l'historique
  const derniere = JSON.parse(recus[recus.length - 1]);
  const envoye = JSON.stringify(derniere.messages);
  verifier(envoye.includes('Question finale') && envoye.includes('Question A'), 'l\'historique renvoyé contient bien tes questions');
  verifier(!/code 401|introuvable|Trop de demandes|problème de son côté|pas renvoyé de réponse|Cody réfléchit/.test(envoye), 'les messages d\'erreur de Cody ne sont pas renvoyés au service');

  // Service arrêté : message clair, pas de blocage
  await new Promise(r => faux.close(r));
  await envoyer('Question service arrêté');
  verifier(await attendreTexte(/Impossible de joindre le service/), 'service arrêté : message « Impossible de joindre le service »');
  verifier(!/Cody réfléchit/.test(await contenu()), 'service arrêté : pas de blocage');

  annoter(erreurs ? 'error' : 'notice');
  await browser.close();
  process.exit(erreurs ? 1 : 0);
} catch (e) {
  log('ÉCHEC : ' + e.message.split('\n')[0]);
  try { await browser?.contexts()[0]?.pages()[0]?.screenshot({ path: '/tmp/cody-logs/p17-echec.png' }); } catch { /* ignoré */ }
  annoter('error');
  process.exit(1);
}
