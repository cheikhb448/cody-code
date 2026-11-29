const Module = require('module');
const rep = require('path').resolve(__dirname, '../../extensions/cody-space');
let panneau; let pageRef;
const faux = {
	ViewColumn: { Active: 1 },
	window: {
		createWebviewPanel: () => { panneau = { reveal() {}, onDidDispose() {}, webview: { html: '', postMessage: m => { pageRef && pageRef.evaluate(x => window.postMessage(x, '*'), m); }, onDidReceiveMessage: cb => { panneau.cb = cb; } } }; return panneau; },
		showErrorMessage: m => console.error('ERREUR EXT', m), showSaveDialog: async () => null, showInformationMessage() {},
	},
	workspace: { fs: { readFile: async () => Buffer.from('a\nb\nc\n') } }, commands: { executeCommand: async () => {} },
};
const orig = Module._load; Module._load = function (r, ...a) { return r === 'vscode' ? faux : orig.call(this, r, ...a); };
const stats = require(rep + '/stats.js'), model = require(rep + '/lib/model.js'), { detect } = require(rep + '/lib/languages.js');
let pw; try { pw = require('/tmp/pw/node_modules/playwright'); } catch { pw = require('playwright'); }
const { chromium } = pw;
const assert = require('assert'); const fsm = require('fs');
const SORTIE = fsm.existsSync('/tmp/cody-logs') ? '/tmp/cody-logs' : '/tmp';
(async () => {
	const st = model.vide(); const g = model.creerGroupe(st, 'Projet web'); const { item } = model.ajouterReference(st, { kind: 'folder', uri: 'file:///d', name: 'd' }, g.id);
	const noms = [['a.ts', 900], ['b.ts', 500], ['c.js', 800], ['x.css', 300], ['y.html', 250], ['p.py', 400], ['<img src=x onerror=alert(1)>.md', 120], ['logo.png', 90000], ['z.zip', 500000], ['r.rs', 100], ['d.go', 70], ['e.java', 60], ['f.php', 50]];
	const files = noms.map(([n, s], i) => { const d = detect(n); return { uri: 'file:///d/' + encodeURIComponent(n), name: n, path: '/d/' + n, size: s, mtime: 1700000000000 + i * 1e9, lang: d.lang, color: d.color, cat: d.cat, ext: d.ext, itemId: item.id, fav: false, tags: [], racineDossier: 'file:///d' }; });
	const h = { state: st, assurerParcours: async () => ({ files, manquants: ['x'], tronque: false }), sauvegarder() {}, uriDe: s => ({ s }) };
	const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 1200, height: 1000 } }); pageRef = page;
	const erreurs = []; page.on('pageerror', e => erreurs.push('JS: ' + e.message)); page.on('console', m => { if (/Content Security|Refused/i.test(m.text())) erreurs.push('CSP: ' + m.text()); });
	await page.exposeFunction('versExt', async m => { await panneau.cb(m); });
	await page.addInitScript(() => { window.acquireVsCodeApi = () => ({ postMessage: m => window.versExt(m) }); });
	stats.ouvrirStatistiques({ subscriptions: [] }, h);
	await page.route('http://cody.test/**', r => r.fulfill({ contentType: 'text/html', body: panneau.webview.html })); await page.goto('http://cody.test/');
	await page.waitForTimeout(300); await panneau.cb({ cmd: 'pret' }); await page.waitForTimeout(800); await page.waitForSelector('.graphe svg', { timeout: 3000 });
	const sortie = {};
	for (const t of ['anneau', 'camembert', 'empilee', 'barres', 'blocs', 'radar']) {
		await page.click(`#types button[data-k="${t}"]`); await page.waitForFunction(k => document.querySelector(`#types button[data-k="${k}"]`).getAttribute('aria-pressed') === 'true', t);
		await page.waitForTimeout(150);
		await page.screenshot({ path: `${SORTIE}/p13-stat-${t}.png` });
		sortie[t] = await page.evaluate(() => ({ svg: !!document.querySelector('.graphe svg'), li: document.querySelectorAll('ul.legende li').length, injecte: !!document.querySelector('img[src="x"]') || !!window.__xss }));
	}
	await page.click('#metriques button[data-k="taille"]'); await page.waitForTimeout(200);
	await page.click('#metriques button[data-k="lignes"]'); await page.waitForTimeout(400);
	const lignes = await page.evaluate(() => document.querySelector('.note')?.textContent);
	await page.check('#code'); await page.waitForTimeout(300);
	const code = await page.evaluate(() => document.querySelector('#sous').textContent);
	await page.screenshot({ path: SORTIE + '/p13-stat-code.png' });
	await page.selectOption('#portee', { index: 1 }); await page.waitForTimeout(300);
	for (const [t, r] of Object.entries(sortie)) { assert(r.svg && r.li >= 3 && !r.injecte, 'courbe ' + t + ' : ' + JSON.stringify(r)); console.log('  ✓ courbe', t, 'affichée (' + r.li + ' lignes de légende)'); }
	assert(/Lignes comptées/.test(lignes || ''), 'mesure en lignes : ' + lignes); console.log('  ✓ mesure « lignes de texte »');
	assert(/de code/.test(code), '« code seulement » : ' + code); console.log('  ✓ option « code seulement »');
	assert(!erreurs.length, 'erreurs de la page : ' + erreurs.join(' ; ')); console.log('  ✓ aucune erreur de page ni de sécurité (CSP)');
	// message piégé venant de la page : option inconnue et ouverture d'un fichier inconnu
	await panneau.cb({ cmd: 'option', cle: 'chart', valeur: '__proto__' }); await panneau.cb({ cmd: 'option', cle: 'scope', valeur: 'nimporte' }); await panneau.cb({ cmd: 'open', uri: 'file:///etc/passwd' });
	assert(st.chart !== '__proto__' && st.scope !== 'nimporte', 'messages piégés acceptés !'); console.log('  ✓ messages piégés venant de la page refusés');
	await new Promise(r=>setTimeout(r,300)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
