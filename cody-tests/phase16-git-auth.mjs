// Test Phase 16 (version installée, Linux et Windows) : envoyer (push) et récupérer (pull) du code depuis l'éditeur
// vers un serveur Git protégé par mot de passe (faux serveur local), avec saisie du mot de passe dans l'éditeur.
// Vérifie aussi : mauvais mot de passe = refus sans rien envoyer ; le mot de passe n'est écrit nulle part.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import { spawn, execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const { _electron: electron } = await import(pathToFileURL(process.env.PW_PATH || '/tmp/pw/node_modules/playwright/index.mjs').href);

const lignes = [];
const log = m => { console.log(m); lignes.push(m); };
const annoter = (niveau) => {
  const msg = lignes.join('\n').slice(-3500).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A');
  console.log(`::${niveau} title=Test phase 16 Git::${msg}`);
};
let erreurs = 0;
const verifier = (ok, msg) => { log((ok ? 'OK ' : 'ÉCHEC ') + msg); if (!ok) erreurs++; };

const racine = process.argv[2] || '/home/runner/work/VSCode-linux-x64';
const exe = process.argv[3] ? `${racine}/${process.argv[3]}` : `${racine}/cody-code`;
const TMP = process.env.CODY_TMP || '/tmp';
const LOGS = process.env.CODY_LOGS || '/tmp/cody-logs';
const base = path.join(TMP, 'cody-p16');
const UTILISATEUR = 'cheikh';
const SECRET = 'ZsecretTest' + 'Q7x'.repeat(8);     // faux « mot de passe / jeton » : ne doit apparaître nulle part
fs.rmSync(base, { recursive: true, force: true });
fs.mkdirSync(`${base}/data/User`, { recursive: true });
fs.mkdirSync(LOGS, { recursive: true });
fs.writeFileSync(`${base}/data/User/settings.json`, JSON.stringify({ 'security.workspace.trust.enabled': false, 'git.autofetch': false, 'git.confirmSync': false, 'git.enableSmartCommit': true, 'git.openRepositoryInParentFolders': 'never' }));
fs.writeFileSync(`${base}/gitconfig-vide`, '');

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: `${base}/gitconfig-vide`, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 't@example.org', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 't@example.org' } }).trim();

// ---------- Faux serveur Git (HTTP + mot de passe), basé sur « git http-backend » ----------
const backend = (() => {
  const dir = git(base, '--exec-path');
  for (const n of ['git-http-backend', 'git-http-backend.exe']) { if (fs.existsSync(path.join(dir, n))) { return path.join(dir, n); } }
  throw new Error('git-http-backend introuvable dans ' + dir);
})();
const bare = path.join(base, 'srv', 'repo.git');
fs.mkdirSync(path.join(base, 'srv'), { recursive: true });
git(base, 'init', '--bare', '-b', 'main', bare);
git(bare, 'config', 'http.receivepack', 'true');
const demandes = [];   // { methode, url, auth: 'aucune'|'bonne'|'mauvaise' }
const serveur = http.createServer((req, res) => {
  const bruts = []; req.on('data', c => bruts.push(c)); req.on('end', () => {
    let corps = Buffer.concat(bruts);
    const entete = req.headers.authorization || '';
    let etat = 'aucune';
    if (entete.startsWith('Basic ')) { etat = Buffer.from(entete.slice(6), 'base64').toString() === `${UTILISATEUR}:${SECRET}` ? 'bonne' : 'mauvaise'; }
    demandes.push({ methode: req.method, url: req.url, auth: etat });
    if (etat !== 'bonne') { res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="git"' }); res.end(); return; }
    if ((req.headers['content-encoding'] || '') === 'gzip') { try { corps = zlib.gunzipSync(corps); } catch { /* laisser tel quel */ } }
    const [chemin, requete = ''] = req.url.split('?');
    const proc = spawn(backend, [], { env: { ...process.env, GIT_CONFIG_GLOBAL: `${base}/gitconfig-vide`, GIT_CONFIG_NOSYSTEM: '1', GIT_PROJECT_ROOT: path.join(base, 'srv'), GIT_HTTP_EXPORT_ALL: '1', REQUEST_METHOD: req.method, PATH_INFO: chemin, QUERY_STRING: requete, CONTENT_TYPE: req.headers['content-type'] || '', CONTENT_LENGTH: String(corps.length), REMOTE_USER: UTILISATEUR, REMOTE_ADDR: '127.0.0.1', GATEWAY_INTERFACE: 'CGI/1.1', SERVER_PROTOCOL: 'HTTP/1.1' } });
    const sortie = []; proc.stdout.on('data', c => sortie.push(c)); proc.stderr.on('data', () => { });
    proc.on('close', () => {
      const tout = Buffer.concat(sortie); const fin = tout.indexOf('\r\n\r\n') >= 0 ? tout.indexOf('\r\n\r\n') : tout.indexOf('\n\n');
      if (fin < 0) { res.writeHead(500); res.end(); return; }
      const sep = tout.indexOf('\r\n\r\n') >= 0 ? 4 : 2;
      const hdrs = {}; let statut = 200;
      for (const l of tout.slice(0, fin).toString().split(/\r?\n/)) { const i = l.indexOf(':'); if (i < 0) { continue; } const k = l.slice(0, i).trim(); const v = l.slice(i + 1).trim(); if (k.toLowerCase() === 'status') { statut = parseInt(v, 10) || 200; } else { hdrs[k] = v; } }
      res.writeHead(statut, hdrs); res.end(tout.slice(fin + sep));
    });
    proc.stdin.end(corps);
  });
});
await new Promise(r => serveur.listen(0, '127.0.0.1', r));
const URL_SERVEUR = `http://127.0.0.1:${serveur.address().port}/repo.git`;

// ---------- Dépôts de travail ----------
const travail = path.join(base, 'Projet git');            // espace dans le nom : cas réel
const autre = path.join(base, 'autre-clone');
fs.mkdirSync(travail, { recursive: true });
git(travail, 'init', '-b', 'main');
fs.writeFileSync(path.join(travail, 'a.txt'), 'un\n');
git(travail, 'add', '.'); git(travail, 'commit', '-m', 'départ');
git(travail, 'push', bare, 'main');                       // départ : par le disque, sans serveur
git(travail, 'remote', 'add', 'origin', URL_SERVEUR);
git(travail, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
git(travail, 'config', 'branch.main.remote', 'origin');
git(travail, 'config', 'branch.main.merge', 'refs/heads/main');
git(base, 'clone', '-q', bare, autre);                    // 2e personne qui travaille sur le même projet

const compterCommits = (depot, ref = 'main') => parseInt(git(depot, 'rev-list', '--count', ref), 10);
const attendre = async (f, ms = 30000) => { const fin = Date.now() + ms; while (Date.now() < fin) { try { if (await f()) return true; } catch { /* pas encore */ } await new Promise(r => setTimeout(r, 500)); } return false; };

let app, page;
const commande = async (texte) => {
  await page.keyboard.press('F1');
  await page.waitForSelector('.quick-input-widget input', { state: 'visible', timeout: 15000 });
  await page.keyboard.type(texte, { delay: 30 });
  await page.waitForTimeout(1000);
  await page.keyboard.press('Enter');
};
/** Répond aux questions « Username / Password » posées par l'éditeur au moment de l'envoi. Retourne le nombre de questions vues. */
const repondre = async (utilisateur, motDePasse, ms = 30000) => {
  let vues = 0; const fin = Date.now() + ms; let derniere = '';
  while (Date.now() < fin) {
    const champ = page.locator('.quick-input-widget:visible input').first();
    if (await champ.count()) {
      const texte = ((await page.locator('.quick-input-widget:visible').first().innerText().catch(() => '')) + ' ' + (await champ.getAttribute('placeholder').catch(() => '')) + ' ' + (await champ.getAttribute('aria-label').catch(() => ''))).replace(/\s+/g, ' ');
      if (texte !== derniere || vues === 0) {
        const mdp = /password|mot de passe/i.test(texte);
        const nom = /username|nom d.utilisateur/i.test(texte);
        if (mdp || nom) {
          derniere = texte; vues++;
          await page.keyboard.type(mdp ? motDePasse : utilisateur, { delay: 20 });
          await page.keyboard.press('Enter');
          await page.waitForTimeout(1500);
          if (mdp) { return vues; }
        }
      }
    }
    await page.waitForTimeout(400);
  }
  return vues;
};
const notifications = async () => (await page.locator('.notification-toast, .notifications-toasts .notification-list-item').allInnerTexts().catch(() => [])).join(' | ').replace(/\s+/g, ' ');

try {
  app = await electron.launch({
    executablePath: exe,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', `--user-data-dir=${base}/data`, `--extensions-dir=${base}/ext`, travail],
    env: { ...process.env, GIT_CONFIG_GLOBAL: `${base}/gitconfig-vide`, GIT_CONFIG_NOSYSTEM: '1' },
    timeout: 120000
  });
  page = await app.firstWindow();
  page.on('pageerror', e => log('ERREUR PAGE: ' + e.message.slice(0, 160)));
  await page.waitForSelector('.monaco-workbench', { timeout: 120000 });
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setSize(1400, 900); }).catch(() => {});
  await page.waitForTimeout(10000);

  // Les erreurs de Git s'affichent dans une boîte système (invisible pour la page) : on l'intercepte pour la lire
  await app.evaluate(({ dialog }) => {
    globalThis.__boites = [];
    const noter = (args) => { const o = args.find(a => a && typeof a === 'object' && !a.webContents); globalThis.__boites.push(((o?.message) || '') + ' ' + ((o?.detail) || '')); };
    dialog.showMessageBox = async (...args) => { noter(args); return { response: 0, checkboxChecked: false }; };
    dialog.showMessageBoxSync = (...args) => { noter(args); return 0; };
  });
  // 1) Envoyer avec un MAUVAIS mot de passe : refusé, rien n'est envoyé
  fs.writeFileSync(path.join(travail, 'a.txt'), 'un\ndeux\n');
  git(travail, 'commit', '-am', 'modif 1');
  const avant = compterCommits(bare);
  await commande('Git: Push');
  const q1 = await repondre(UTILISATEUR, 'mauvais-mot-de-passe');
  await page.waitForTimeout(6000);
  verifier(q1 >= 1, `envoi : l'éditeur demande le mot de passe (${q1} question(s))`);
  verifier(compterCommits(bare) === avant, 'mauvais mot de passe : rien n’est envoyé au serveur');
  verifier(demandes.some(d => d.auth === 'mauvaise'), 'mauvais mot de passe : le serveur l’a bien refusé');
  await page.screenshot({ path: `${LOGS}/p16-mauvais.png` }).catch(() => {});
  const boites = await app.evaluate(() => globalThis.__boites || []);
  verifier(boites.some(t => /authenticat|authentif/i.test(t)), `mauvais mot de passe : l'utilisateur voit un message d'erreur (« ${(boites[0] || (await notifications()) || 'rien').replace(/\s+/g, ' ').slice(0, 90)} »)`);
  await page.keyboard.press('Escape');

  // 2) Envoyer avec le BON mot de passe
  await commande('Git: Push');
  const q2 = await repondre(UTILISATEUR, SECRET);
  const envoye = await attendre(() => compterCommits(bare) === avant + 1, 30000);
  verifier(envoye, `envoi (push) avec le bon mot de passe : le commit arrive sur le serveur (${q2} question(s))`);
  verifier(demandes.some(d => d.methode === 'POST' && d.url.includes('git-receive-pack') && d.auth === 'bonne'), 'envoi : le serveur a reçu une requête authentifiée');

  // 3) Récupérer (pull) un commit fait par quelqu'un d'autre
  git(autre, 'pull', '-q', '--no-rebase', 'origin', 'main');   // l'autre personne se met à jour d'abord
  fs.writeFileSync(path.join(autre, 'b.txt'), 'de la part de l’autre\n');
  git(autre, 'add', '.'); git(autre, 'commit', '-m', 'de l’autre'); git(autre, 'push', 'origin', 'main');
  await commande('Git: Pull');
  const q3 = await repondre(UTILISATEUR, SECRET);
  const recu = await attendre(() => fs.existsSync(path.join(travail, 'b.txt')), 30000);
  verifier(recu, `récupération (pull) : le fichier de l’autre personne arrive dans le projet (${q3} question(s))`);
  await page.screenshot({ path: `${LOGS}/p16-fin.png` }).catch(() => {});

  // 4) Le mot de passe n'est écrit nulle part (réglages Git, fichiers du projet, journaux et données de l'éditeur)
  await app.close().catch(() => {}); app = undefined;
  await new Promise(r => setTimeout(r, 3000));
  const fuites = [];
  const parcourir = (d, profondeur = 0) => {
    if (profondeur > 8 || !fs.existsSync(d)) { return; }
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (!/^(ext|Cache|Code Cache|GPUCache|Dawn.*Cache|CachedData|blob_storage)$/i.test(e.name)) { parcourir(p, profondeur + 1); } continue; }
      try { if (fs.statSync(p).size < 30 * 1024 * 1024 && fs.readFileSync(p).includes(SECRET)) { fuites.push(path.relative(base, p)); } } catch { /* fichier verrouillé */ }
    }
  };
  parcourir(travail); parcourir(`${base}/data`);
  fuites.push(...fs.readFileSync(path.join(travail, '.git', 'config'), 'utf8').includes(SECRET) ? ['.git/config'] : []);
  verifier(fuites.length === 0, `le mot de passe n’est écrit nulle part (${fuites.slice(0, 3).join(', ') || 'aucun fichier'})`);

  log(erreurs === 0 ? 'TOUT EST BON' : `${erreurs} échec(s)`);
  annoter(erreurs === 0 ? 'notice' : 'error');
} catch (e) {
  log('ERREUR FATALE: ' + String(e.stack || e.message).slice(0, 500));
  await page?.screenshot({ path: `${LOGS}/p16-erreur.png` }).catch(() => {});
  annoter('error');
  erreurs++;
} finally {
  await app?.close().catch(() => {});
  serveur.close();
}
process.exit(erreurs === 0 ? 0 : 1);
