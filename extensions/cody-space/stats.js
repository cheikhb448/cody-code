// Cody Code - Espace Cody : panneau de statistiques (courbes circulaires et autres). Page sécurisée : pas de réseau, script avec « nonce ».
'use strict';
const vscode = require('vscode');
const model = require('./lib/model');
const { dessiner, TYPES, METRIQUES, formatTaille, esc } = require('./lib/charts');
const { compterLignes } = require('./lib/scan');
const { isCodeLike, catLabel } = require('./lib/languages');

const a = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
let panneau;
let hote;            // { state, assurerParcours, fsApi, sauvegarder, uriDe }
let dernierSvg = '';
let minuteur;
const lignesCache = new Map(); // uri|mtime -> lignes

function nonce() { let t = ''; const c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; for (let i = 0; i < 32; i++) { t += c[Math.floor(Math.random() * c.length)]; } return t; }

function page(n) {
	return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${n}'; script-src 'nonce-${n}'; img-src data:;">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Statistiques de l’Espace Cody</title>
<style nonce="${n}">
:root{--fond:var(--vscode-editor-background);--texte:var(--vscode-foreground);--doux:var(--vscode-descriptionForeground);--trait:var(--vscode-editorWidget-border,#3c3c3c);--accent:var(--vscode-focusBorder,#3794ff);--carte:var(--vscode-editorWidget-background,#252526)}
*{box-sizing:border-box}body{margin:0;padding:20px 24px 40px;background:var(--fond);color:var(--texte);font:13px/1.5 var(--vscode-font-family,system-ui,sans-serif)}
h1{font-size:20px;margin:0 0 4px}.sous{color:var(--doux);margin:0 0 18px}
.barre{display:flex;flex-wrap:wrap;gap:14px;align-items:center;margin-bottom:18px}.groupe{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.groupe>span{color:var(--doux);margin-right:4px}
button,select{font:inherit;color:var(--texte);background:var(--carte);border:1px solid var(--trait);border-radius:6px;padding:4px 10px;cursor:pointer}
button:hover{border-color:var(--accent)}button[aria-pressed=true]{background:var(--accent);color:#fff;border-color:var(--accent)}
button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.cartes{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:20px}
.carte{background:var(--carte);border:1px solid var(--trait);border-radius:10px;padding:12px 14px}.carte b{display:block;font-size:22px}.carte span{color:var(--doux)}
.graphe{display:grid;grid-template-columns:minmax(240px,420px) 1fr;gap:28px;align-items:center;margin-bottom:26px}
@media (max-width:760px){.graphe{grid-template-columns:1fr}}
.graphe svg{width:100%;height:auto;max-height:440px}.graphe svg.bande{height:56px}
.centre-grand{font-size:30px;font-weight:700;fill:var(--texte)}.centre-petit{font-size:15px;fill:var(--doux)}.etiq{font-size:12px;fill:var(--texte)}.bloc-texte{font-size:13px;font-weight:600;fill:#fff}
ul.legende{list-style:none;margin:0;padding:0}ul.legende li{display:grid;grid-template-columns:14px 1fr auto 70px;gap:10px;align-items:center;padding:5px 0;border-bottom:1px solid var(--trait)}
.pastille{width:12px;height:12px;border-radius:50%;display:inline-block}.val,.pct{color:var(--doux);text-align:right;font-variant-numeric:tabular-nums}
h2{font-size:15px;margin:22px 0 8px}.listes{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:20px}
ol.top{margin:0;padding:0;list-style:none}ol.top li{display:flex;justify-content:space-between;gap:12px;padding:4px 0;border-bottom:1px solid var(--trait)}
ol.top a{color:var(--vscode-textLink-foreground);cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}ol.top span{color:var(--doux);white-space:nowrap}
.vide{padding:50px 10px;text-align:center;color:var(--doux)}.note{color:var(--doux);font-size:12px;margin-top:6px}
</style></head><body>
<h1>Statistiques de l’Espace Cody</h1><p class="sous" id="sous">Chargement…</p>
<div class="barre">
 <div class="groupe" id="types" role="group" aria-label="Type de courbe"><span>Courbe :</span></div>
 <div class="groupe" id="metriques" role="group" aria-label="Mesure"><span>Mesurer :</span></div>
 <div class="groupe"><label><input type="checkbox" id="code"> Code seulement</label></div>
 <div class="groupe"><span>Groupe :</span><select id="portee" aria-label="Groupe à analyser"></select></div>
 <div class="groupe"><button id="svg" title="Enregistrer la courbe en image">Enregistrer l’image (SVG)</button></div>
</div>
<div id="contenu"></div>
<script nonce="${n}">
const vscode = acquireVsCodeApi();
const $ = id => document.getElementById(id);
const types = ${JSON.stringify(TYPES)}, metriques = ${JSON.stringify(METRIQUES)};
function btn(parent, cle, texte, cmd, valeur) { const b = document.createElement('button'); b.textContent = texte; b.dataset.k = cle; b.addEventListener('click', () => vscode.postMessage({ cmd: 'option', cle: cmd, valeur })); parent.appendChild(b); }
for (const k in types) btn($('types'), k, types[k], 'chart', k);
for (const k in metriques) btn($('metriques'), k, metriques[k], 'metric', k);
$('code').addEventListener('change', e => vscode.postMessage({ cmd: 'option', cle: 'codeOnly', valeur: e.target.checked }));
$('portee').addEventListener('change', e => vscode.postMessage({ cmd: 'option', cle: 'scope', valeur: e.target.value }));
$('svg').addEventListener('click', () => vscode.postMessage({ cmd: 'saveSvg' }));
function liste(titre, rows) {
  const h = document.createElement('div'); const t = document.createElement('h2'); t.textContent = titre; h.appendChild(t);
  const ol = document.createElement('ol'); ol.className = 'top';
  for (const r of rows) { const li = document.createElement('li'); const a = document.createElement('a'); a.textContent = r.nom; a.title = r.chemin; a.tabIndex = 0; a.setAttribute('role','link');
    const ouvrir = () => vscode.postMessage({ cmd: 'open', uri: r.uri }); a.addEventListener('click', ouvrir); a.addEventListener('keydown', e => { if (e.key === 'Enter') ouvrir(); });
    const s = document.createElement('span'); s.textContent = r.info; li.append(a, s); ol.appendChild(li); }
  h.appendChild(ol); return h;
}
window.addEventListener('message', ev => {
  const m = ev.data; if (!m || m.type !== 'rendu') return;
  for (const b of document.querySelectorAll('#types button, #metriques button')) { const actif = (b.parentNode.id === 'types' ? m.options.chart : m.options.metric) === b.dataset.k; b.setAttribute('aria-pressed', String(actif)); }
  $('code').checked = !!m.options.codeOnly;
  const sel = $('portee'); sel.textContent = '';
  for (const o of m.portees) { const op = document.createElement('option'); op.value = o.id; op.textContent = o.nom; if (o.id === m.options.scope) op.selected = true; sel.appendChild(op); }
  $('sous').textContent = m.sous;
  const c = $('contenu'); c.textContent = '';
  if (!m.graphe.svg) { const d = document.createElement('div'); d.className = 'vide'; d.textContent = m.vide; c.appendChild(d); return; }
  const cartes = document.createElement('div'); cartes.className = 'cartes';
  for (const k of m.cartes) { const d = document.createElement('div'); d.className = 'carte'; const b = document.createElement('b'); b.textContent = k.valeur; const s = document.createElement('span'); s.textContent = k.nom; d.append(b, s); cartes.appendChild(d); }
  c.appendChild(cartes);
  const g = document.createElement('div'); g.className = 'graphe';
  const zone = document.createElement('div'); zone.innerHTML = m.graphe.svg;   // texte déjà échappé par l'extension
  const ul = document.createElement('ul'); ul.className = 'legende'; ul.innerHTML = m.graphe.legende;
  for (const p of ul.querySelectorAll('.pastille')) p.style.background = p.dataset.c;
  g.append(zone, ul); c.appendChild(g);
  if (m.note) { const n = document.createElement('p'); n.className = 'note'; n.textContent = m.note; c.appendChild(n); }
  const l = document.createElement('div'); l.className = 'listes'; l.append(liste('Les plus gros fichiers', m.gros), liste('Modifiés récemment', m.recents)); c.appendChild(l);
});
vscode.postMessage({ cmd: 'pret' });
</script></body></html>`;
}

async function lignesDe(files) {
	let total = 0, n = 0;
	const parLangue = new Map();
	const aLire = files.filter(f => !['image', 'media', 'archive', 'font'].includes(f.cat) && f.size <= 2 * 1024 * 1024).slice(0, 4000);
	for (let i = 0; i < aLire.length; i += 24) {
		await Promise.all(aLire.slice(i, i + 24).map(async f => {
			const cle = f.uri + '|' + f.mtime;
			let l = lignesCache.get(cle);
			if (l === undefined) { try { l = compterLignes(await vscode.workspace.fs.readFile(hote.uriDe(f.uri))); } catch { l = -1; } lignesCache.set(cle, l); }
			if (l > 0) { parLangue.set(f.lang, (parLangue.get(f.lang) || 0) + l); total += l; n++; }
		}));
	}
	return { parLangue, total, lus: n, ignores: files.length - aLire.length };
}

async function calculer() {
	const st = hote.state;
	const opt = { chart: a(TYPES, st.chart) ? st.chart : 'anneau', metric: a(METRIQUES, st.metric) ? st.metric : 'fichiers', codeOnly: !!st.codeOnly, scope: st.scope && (st.scope === 'tout' || (st.items[st.scope] && st.items[st.scope].kind === 'group')) ? st.scope : 'tout' };
	const { files, manquants, tronque } = await hote.assurerParcours();
	let visibles = files;
	if (opt.scope !== 'tout') {
		const ids = new Set([opt.scope, ...model.descendants(st, opt.scope)]);
		const dossiers = new Set(Object.values(st.items).filter(i => ids.has(i.id) && i.kind === 'folder').map(i => i.uri));
		visibles = files.filter(f => ids.has(f.itemId) || (f.racineDossier && dossiers.has(f.racineDossier)));
	}
	const toutes = visibles.length;
	if (opt.codeOnly) { visibles = visibles.filter(f => isCodeLike(f.cat)); }
	const portees = [{ id: 'tout', nom: 'Tout l’espace' }, ...Object.values(st.items).filter(i => i.kind === 'group').map(g => ({ id: g.id, nom: model.cheminGroupes(st, g.id).join(' › ') })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))];
	const parLangue = new Map();
	let note = '';
	if (opt.metric === 'lignes') {
		const r = await lignesDe(visibles);
		for (const [l, v] of r.parLangue) { parLangue.set(l, v); }
		note = `Lignes comptées dans ${r.lus} fichier(s) texte${r.ignores ? ` (${r.ignores} trop gros ou non lus)` : ''}.`;
	} else {
		for (const f of visibles) { parLangue.set(f.lang, (parLangue.get(f.lang) || 0) + (opt.metric === 'taille' ? f.size : 1)); }
	}
	const couleurs = new Map(visibles.map(f => [f.lang, f.color]));
	const tranches = [...parLangue.entries()].map(([label, valeur]) => ({ label, valeur, couleur: couleurs.get(label) }));
	const graphe = dessiner(opt.chart, tranches, opt.metric);
	dernierSvg = graphe.svg;
	const taille = visibles.reduce((n, f) => n + f.size, 0);
	const groupes = Object.values(st.items).filter(i => i.kind === 'group').length;
	const fmt = new Intl.NumberFormat('fr-FR');
	const row = (f, info) => ({ nom: f.name, chemin: f.path, uri: f.uri, info });
	if (tronque) { note = (note ? note + ' ' : '') + 'Attention : l’espace est très gros, seuls les premiers fichiers sont comptés (réglage « cody.space.maxFiles »).'; }
	return {
		type: 'rendu', options: opt, portees,
		sous: `${fmt.format(toutes)} fichier${toutes > 1 ? 's' : ''} dans ${opt.scope === 'tout' ? 'tout l’espace' : '« ' + portees.find(p => p.id === opt.scope).nom + ' »'}${opt.codeOnly ? ` · ${fmt.format(visibles.length)} de code` : ''}`,
		vide: toutes ? 'Aucun fichier de code dans cette sélection. Décochez « Code seulement ».' : 'L’espace est vide. Ajoutez des fichiers ou des dossiers pour voir leurs langages ici.',
		cartes: [{ nom: 'fichiers', valeur: fmt.format(visibles.length) }, { nom: 'sur le disque', valeur: formatTaille(taille) }, { nom: 'langages', valeur: fmt.format(parLangue.size) }, { nom: 'groupes', valeur: fmt.format(groupes) }, { nom: 'introuvables', valeur: fmt.format(manquants.length) }],
		graphe: { svg: graphe.svg, legende: graphe.legende }, note,
		gros: [...visibles].sort((a, b) => b.size - a.size).slice(0, 8).map(f => row(f, formatTaille(f.size))),
		recents: [...visibles].filter(f => f.mtime).sort((a, b) => b.mtime - a.mtime).slice(0, 8).map(f => row(f, new Date(f.mtime).toLocaleDateString('fr-FR'))),
		_categories: catLabel,
	};
}

async function envoyer() {
	if (!panneau) { return; }
	try { const m = await calculer(); delete m._categories; panneau.webview.postMessage(m); }
	catch (e) { vscode.window.showErrorMessage('Espace Cody : statistiques impossibles (' + (e && e.message || e) + ').'); }
}

function rafraichirStatistiques() { if (!panneau) { return; } clearTimeout(minuteur); minuteur = setTimeout(envoyer, 400); }

function svgAutonome(svg) {
	const style = '<style>text{font-family:Segoe UI,Arial,sans-serif}.centre-grand{font-size:30px;font-weight:700;fill:#24292f}.centre-petit{font-size:15px;fill:#57606a}.etiq{font-size:12px;fill:#24292f}.bloc-texte{font-size:13px;font-weight:600;fill:#fff}</style>';
	let s = svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/(<svg[^>]*>)/, '$1' + style);
	s = s.replace(/var\(--fond\)/g, '#ffffff').replace(/var\(--trait\)/g, '#d0d7de').replace(/var\(--accent\)/g, '#2f81f7');
	return s;
}

function ouvrirStatistiques(context, h) {
	hote = h;
	if (panneau) { panneau.reveal(); envoyer(); return; }
	panneau = vscode.window.createWebviewPanel('cody.space.stats', 'Statistiques de l’Espace Cody', vscode.ViewColumn.Active, { enableScripts: true, localResourceRoots: [], retainContextWhenHidden: false });
	panneau.webview.html = page(nonce());
	panneau.onDidDispose(() => { panneau = undefined; clearTimeout(minuteur); }, null, context.subscriptions);
	panneau.webview.onDidReceiveMessage(async m => {
		if (!m || typeof m !== 'object') { return; }
		const st = hote.state;
		if (m.cmd === 'pret') { envoyer(); }
		else if (m.cmd === 'option') {
			if (m.cle === 'chart' && a(TYPES, m.valeur)) { st.chart = m.valeur; }
			else if (m.cle === 'metric' && a(METRIQUES, m.valeur)) { st.metric = m.valeur; }
			else if (m.cle === 'codeOnly' && typeof m.valeur === 'boolean') { st.codeOnly = m.valeur; }
			else if (m.cle === 'scope' && typeof m.valeur === 'string' && (m.valeur === 'tout' || (st.items[m.valeur] && st.items[m.valeur].kind === 'group'))) { st.scope = m.valeur; }
			else { return; }
			hote.sauvegarder(); envoyer();
		} else if (m.cmd === 'open' && typeof m.uri === 'string') {
			// On n'ouvre que les fichiers connus de l'espace (jamais une adresse arbitraire venant de la page)
			const { files } = await hote.assurerParcours();
			if (files.some(f => f.uri === m.uri)) { vscode.commands.executeCommand('vscode.open', hote.uriDe(m.uri)); }
		} else if (m.cmd === 'saveSvg') {
			if (!dernierSvg) { return; }
			const cible = await vscode.window.showSaveDialog({ title: 'Enregistrer la courbe', filters: { 'Image SVG': ['svg'] }, saveLabel: 'Enregistrer' });
			if (cible) { await vscode.workspace.fs.writeFile(cible, Buffer.from(svgAutonome(dernierSvg), 'utf8')); vscode.window.showInformationMessage('Espace Cody : image enregistrée.'); }
		}
	}, null, context.subscriptions);
}

module.exports = { ouvrirStatistiques, rafraichirStatistiques, _svgAutonome: svgAutonome };
