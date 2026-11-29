// Cody Code - Espace Cody : un espace où l'on range des fichiers de son ordinateur (références, rien n'est copié ni supprimé),
// avec arborescence, plusieurs affichages, courbes de langages et organisation automatique.
'use strict';
const vscode = require('vscode');
const model = require('./lib/model');
const { regrouper, trier, MODES, TRIS } = require('./lib/views');
const { planifier, resume, trouverRacine, STRATEGIES } = require('./lib/organize');
const { parcourir, IGNORES, nomDe, decodeSafe } = require('./lib/scan');
const { col } = require('./lib/charts');
const { ouvrirStatistiques, rafraichirStatistiques } = require('./stats');

const CLE = 'cody.space.v1';
const MIME_INTERNE = 'application/vnd.code.tree.cody.space.tree';
const TYPE_FICHIER = 1, TYPE_DOSSIER = 2;

/** @type {vscode.ExtensionContext} */
let ctx;
let state = model.vide();
let filtre = '';
let cache = null;            // résultat du dernier parcours
let cacheValide = false;
let parcoursEnCours = null;
let sauvegardeTimer;

// ---------- Fichiers (via l'API de l'éditeur : fonctionne sur disque local comme à distance) ----------
const uriDe = s => vscode.Uri.parse(s, true);
const fsApi = {
	stat: async u => { const st = await vscode.workspace.fs.stat(uriDe(u)); return { type: st.type, size: st.size, mtime: st.mtime }; },
	readDir: async u => vscode.workspace.fs.readDirectory(uriDe(u)),
	join: (u, nom) => vscode.Uri.joinPath(uriDe(u), nom).toString(),
};
const config = () => vscode.workspace.getConfiguration('cody.space');

// ---------- Sauvegarde ----------
function charger() {
	const brut = ctx.globalState.get(CLE);
	if (brut && typeof brut === 'object' && brut.v === 1 && brut.items && typeof brut.items === 'object') {
		state = Object.assign(model.vide(), brut);
		if (!Object.prototype.hasOwnProperty.call(MODES, state.mode)) { state.mode = 'groupes'; }
		if (!Object.prototype.hasOwnProperty.call(TRIS, state.sort)) { state.sort = 'nom'; }
	}
}
function sauvegarder() {
	clearTimeout(sauvegardeTimer);
	sauvegardeTimer = setTimeout(() => { ctx.globalState.update(CLE, state); }, 250);
}
function change(contenu = true) {
	if (contenu) { cacheValide = false; }
	sauvegarder();
	arbre.rafraichir();
	rafraichirStatistiques && rafraichirStatistiques();
}

// ---------- Parcours ----------
async function assurerParcours() {
	if (cacheValide && cache) { return cache; }
	if (parcoursEnCours) { return parcoursEnCours; }
	const items = Object.values(state.items).filter(i => i.kind !== 'group');
	parcoursEnCours = parcourir(items, fsApi, { max: config().get('maxFiles', 20000), ignores: config().get('ignoredFolders', IGNORES) })
		.then(r => { cache = r; cacheValide = true; return r; })
		.finally(() => { parcoursEnCours = null; });
	return parcoursEnCours;
}
const getCache = () => (cacheValide ? cache : null);

// ---------- Arbre ----------
const ICONE_SVG = couleur => vscode.Uri.parse('data:image/svg+xml;base64,' + Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle cx="8" cy="8" r="5.5" fill="${col(couleur)}"/></svg>`).toString('base64'));
const fmtTaille = o => require('./lib/charts').formatTaille(o);

class Arbre {
	constructor() { this._e = new vscode.EventEmitter(); this.onDidChangeTreeData = this._e.event; this.declenche = false; }
	rafraichir() { this._e.fire(undefined); majTitre(); }

	getTreeItem(el) {
		if (el.t === 'item') {
			const it = state.items[el.id];
			if (!it) { return new vscode.TreeItem('?'); }
			const ti = new vscode.TreeItem(it.name, it.kind === 'file' ? vscode.TreeItemCollapsibleState.None : vscode.TreeItemCollapsibleState.Collapsed);
			ti.id = 'g:' + it.id;
			ti.contextValue = it.kind;
			const marques = [];
			if (it.fav) { marques.push('★'); }
			if (it.tags.length) { marques.push(it.tags.map(t => '#' + t).join(' ')); }
			if (it.note) { marques.push('📝'); }
			const c = getCache();
			const manque = c && c.manquants.includes(it.id);
			if (it.kind === 'group') {
				ti.iconPath = new vscode.ThemeIcon(it.fav ? 'star-full' : 'folder');
				const n = model.enfants(state, it.id).length;
				marques.unshift(`${n} élément${n > 1 ? 's' : ''}`);
				ti.tooltip = [`Groupe : ${model.cheminGroupes(state, it.id).join(' › ')}`, it.note].filter(Boolean).join('\n');
			} else {
				ti.resourceUri = uriDe(it.uri);
				if (manque) { marques.unshift('⚠ introuvable'); }
				else if (it.kind === 'file' && c) { const f = c.files.find(x => x.uri === it.uri); if (f) { marques.unshift(fmtTaille(f.size)); } }
				ti.tooltip = [decodeSafe(it.uri), it.note].filter(Boolean).join('\n');
				if (it.kind === 'file') { ti.command = { command: 'cody.space.openFile', title: 'Ouvrir', arguments: [el] }; }
			}
			ti.description = marques.join('  ·  ');
			return ti;
		}
		if (el.t === 'real') {
			const ti = new vscode.TreeItem(vscode.Uri.parse(el.uri), el.dir ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.None);
			ti.id = 'r:' + el.uri; ti.contextValue = el.dir ? 'realdir' : 'real';
			if (!el.dir) { ti.command = { command: 'cody.space.openFile', title: 'Ouvrir', arguments: [el] }; }
			return ti;
		}
		if (el.t === 'cat') {
			const ti = new vscode.TreeItem(el.label, el.ouvert ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed);
			ti.id = 'c:' + state.mode + ':' + el.key; ti.contextValue = 'cat';
			ti.description = `${el.files.length}`;
			ti.iconPath = el.color ? ICONE_SVG(el.color) : new vscode.ThemeIcon('folder');
			return ti;
		}
		// fichier vu dans un affichage regroupé
		const f = el.f;
		const ti = new vscode.TreeItem(f.name, vscode.TreeItemCollapsibleState.None);
		ti.id = 's:' + el.cle + ':' + f.uri; ti.resourceUri = uriDe(f.uri); ti.contextValue = 'scanfile';
		ti.description = [fmtTaille(f.size), f.fav ? '★' : ''].filter(Boolean).join('  ·  ');
		ti.tooltip = f.path;
		ti.command = { command: 'cody.space.openFile', title: 'Ouvrir', arguments: [el] };
		return ti;
	}

	async getChildren(el) {
		try {
			if (!el) {
				if (!Object.keys(state.items).length) { return []; }
				if (filtre) { return this.filtres(); }
				if (state.mode === 'groupes') {
					if (!cacheValide && !this.declenche) { this.declenche = true; assurerParcours().then(() => { this.declenche = false; this._e.fire(undefined); }, () => { this.declenche = false; }); }
					return racinesGroupes(null);
				}
				return await this.regroupes();
			}
			if (el.t === 'item') {
				const it = state.items[el.id];
				if (!it) { return []; }
				if (it.kind === 'group') { return racinesGroupes(it.id); }
				return await lireDossier(it.uri);
			}
			if (el.t === 'real') { return await lireDossier(el.uri); }
			if (el.t === 'cat') { return trier(el.files, state.sort).map(f => ({ t: 'scan', f, cle: el.key })); }
		} catch (e) { vscode.window.setStatusBarMessage('Espace Cody : ' + (e && e.message || e), 5000); }
		return [];
	}

	async regroupes() {
		const r = await assurerParcours();
		const groupes = regrouper(r.files, state.mode, state.sort);
		return groupes.map(g => ({ t: 'cat', key: g.key, label: g.label, color: g.color, files: g.files, ouvert: groupes.length === 1 }));
	}
	async filtres() {
		const r = await assurerParcours();
		const q = filtre.toLowerCase();
		const trouves = r.files.filter(f => f.name.toLowerCase().includes(q) || f.path.toLowerCase().includes(q) || f.lang.toLowerCase().includes(q) || f.tags.some(t => t.includes(q)));
		return [{ t: 'cat', key: 'resultats', label: `Résultats pour « ${filtre} »`, files: trouves, ouvert: true }];
	}
}

function racinesGroupes(parent) {
	const liste = model.enfants(state, parent);
	const groupes = liste.filter(i => i.kind === 'group').sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }));
	let autres = liste.filter(i => i.kind !== 'group');
	const c = getCache();
	const info = new Map((c ? c.files : []).map(f => [f.uri, f]));
	const virtuels = autres.map(i => ({ name: i.name, size: info.get(i.uri)?.size || 0, mtime: info.get(i.uri)?.mtime || 0, lang: info.get(i.uri)?.lang || '', id: i.id }));
	const ordre = trier(virtuels, state.sort).map(v => v.id);
	autres = ordre.map(id => state.items[id]);
	return [...groupes, ...autres].map(i => ({ t: 'item', id: i.id }));
}

async function lireDossier(uri) {
	const ignores = new Set(config().get('ignoredFolders', IGNORES));
	const contenu = await vscode.workspace.fs.readDirectory(uriDe(uri));
	return contenu
		.filter(([nom, type]) => !(type & TYPE_DOSSIER && ignores.has(nom)))
		.sort((a, b) => ((b[1] & TYPE_DOSSIER) - (a[1] & TYPE_DOSSIER)) || a[0].localeCompare(b[0], 'fr', { numeric: true }))
		.map(([nom, type]) => ({ t: 'real', uri: fsApi.join(uri, nom), dir: !!(type & TYPE_DOSSIER) }));
}

// ---------- Glisser-déposer ----------
const dnd = {
	dragMimeTypes: [MIME_INTERNE],
	dropMimeTypes: [MIME_INTERNE, 'text/uri-list'],
	handleDrag(source, dataTransfer) {
		const ids = source.filter(e => e.t === 'item').map(e => e.id);
		if (ids.length) { dataTransfer.set(MIME_INTERNE, new vscode.DataTransferItem(JSON.stringify(ids))); }
	},
	async handleDrop(cible, dataTransfer) {
		let parent = null;
		if (cible && cible.t === 'item') { const it = state.items[cible.id]; if (it) { parent = it.kind === 'group' ? it.id : it.parent; } }
		else if (cible) { return; }
		const interne = dataTransfer.get(MIME_INTERNE);
		if (interne && state.mode === 'groupes') {
			let ids = []; try { ids = JSON.parse(await interne.asString()); } catch { return; }
			let n = 0;
			for (const id of Array.isArray(ids) ? ids : []) { if (typeof id === 'string' && model.deplacer(state, id, parent)) { n++; } }
			if (n) { change(false); }
			return;
		}
		const liste = dataTransfer.get('text/uri-list');
		if (liste) {
			const uris = (await liste.asString()).split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
			await ajouterUris(uris.map(u => { try { return vscode.Uri.parse(u, true); } catch { return null; } }).filter(Boolean), parent);
		}
	},
};

const arbre = new Arbre();
let vue;

function majTitre() {
	if (!vue) { return; }
	const n = Object.keys(state.items).length;
	vue.description = n ? `${MODES[state.mode].replace(/ \(.*\)/, '')}` : undefined;
	vue.message = filtre ? `Filtre : « ${filtre} » (relancer « Rechercher dans l’espace » avec un champ vide pour l’enlever)` : undefined;
}

// ---------- Ajout ----------
async function ajouterUris(uris, parent) {
	let ajoutes = 0, doublons = 0;
	for (const u of uris) {
		try {
			const st = await vscode.workspace.fs.stat(u);
			const kind = (st.type & TYPE_DOSSIER) ? 'folder' : 'file';
			const nom = u.path.split('/').filter(Boolean).pop() || u.toString();
			const r = model.ajouterReference(state, { kind, uri: u.toString(), name: nom }, parent);
			r.ajoute ? ajoutes++ : doublons++;
		} catch (e) { vscode.window.showWarningMessage(`Espace Cody : impossible d’ajouter ${u.path.split('/').pop()} (${e && e.message || 'introuvable'}).`); }
	}
	if (ajoutes || doublons) { change(); }
	const msg = ajoutes ? `${ajoutes} élément${ajoutes > 1 ? 's' : ''} ajouté${ajoutes > 1 ? 's' : ''} à l’Espace Cody${doublons ? ` (${doublons} déjà présent${doublons > 1 ? 's' : ''})` : ''}.` : (doublons ? 'Déjà dans l’Espace Cody.' : '');
	if (msg) { vscode.window.setStatusBarMessage(msg, 5000); }
	return ajoutes;
}

// ---------- Aides pour les commandes ----------
const elementsItem = (el, sel) => {
	const liste = Array.isArray(sel) && sel.length ? sel : (el ? [el] : (vue ? vue.selection : []));
	return liste.filter(e => e && e.t === 'item' && state.items[e.id]);
};
const groupeCible = el => (el && el.t === 'item' && state.items[el.id] && state.items[el.id].kind === 'group' ? el.id : null);
const nomAffiche = it => `${it.kind === 'group' ? '📁' : it.kind === 'folder' ? '🗂' : '📄'} ${it.name}`;

async function choisirGroupe(titre, exclure = new Set()) {
	const choix = [{ label: '$(home) Racine de l’espace', id: null }];
	const groupes = Object.values(state.items).filter(i => i.kind === 'group' && !exclure.has(i.id));
	groupes.sort((a, b) => model.cheminGroupes(state, a.id).join('/').localeCompare(model.cheminGroupes(state, b.id).join('/'), 'fr'));
	for (const g of groupes) { choix.push({ label: '$(folder) ' + model.cheminGroupes(state, g.id).join(' › '), id: g.id }); }
	const r = await vscode.window.showQuickPick(choix, { title: titre, placeHolder: 'Choisissez le groupe' });
	return r;
}

// ---------- Commandes ----------
function enregistrer(c, id, fn) { c.subscriptions.push(vscode.commands.registerCommand('cody.space.' + id, async (...a) => { try { return await fn(...a); } catch (e) { vscode.window.showErrorMessage('Espace Cody : ' + (e && e.message || e)); } })); }

async function ouvrirElement(el) {
	let uri;
	if (el && el.t === 'item') { const it = state.items[el.id]; if (it && it.kind === 'file') { uri = it.uri; } }
	else if (el && el.t === 'real') { uri = el.uri; }
	else if (el && el.t === 'scan') { uri = el.f.uri; }
	if (!uri) { return; }
	try { await vscode.commands.executeCommand('vscode.open', uriDe(uri)); }
	catch { vscode.window.showWarningMessage('Espace Cody : ce fichier est introuvable (déplacé ou supprimé ?).'); }
}
const uriDeElement = e => (e.t === 'item' ? state.items[e.id]?.uri : e.t === 'real' ? e.uri : e.t === 'scan' ? e.f.uri : undefined);

function activer(c) {
	ctx = c;
	charger();
	vue = vscode.window.createTreeView('cody.space.tree', { treeDataProvider: arbre, dragAndDropController: dnd, canSelectMany: true, showCollapseAll: true });
	c.subscriptions.push(vue);
	majTitre();

	enregistrer(c, 'addFiles', async el => {
		const r = await vscode.window.showOpenDialog({ canSelectMany: true, canSelectFiles: true, canSelectFolders: false, openLabel: 'Ajouter à l’Espace Cody', title: 'Choisir des fichiers à ranger dans l’Espace Cody' });
		if (r && r.length) { await ajouterUris(r, groupeCible(el)); }
	});
	enregistrer(c, 'addFolder', async el => {
		const r = await vscode.window.showOpenDialog({ canSelectMany: true, canSelectFiles: false, canSelectFolders: true, openLabel: 'Ajouter à l’Espace Cody', title: 'Choisir des dossiers à ranger dans l’Espace Cody' });
		if (r && r.length) { await ajouterUris(r, groupeCible(el)); }
	});
	enregistrer(c, 'addOpenFiles', async el => {
		const uris = [];
		for (const g of vscode.window.tabGroups.all) { for (const t of g.tabs) { const u = t.input && t.input.uri; if (u && u.scheme !== 'untitled' && !uris.some(x => x.toString() === u.toString())) { uris.push(u); } } }
		if (!uris.length) { vscode.window.showInformationMessage('Espace Cody : aucun fichier ouvert à ajouter.'); return; }
		await ajouterUris(uris, groupeCible(el));
	});
	enregistrer(c, 'addWorkspace', async el => {
		const dossiers = (vscode.workspace.workspaceFolders || []).map(f => f.uri);
		if (!dossiers.length) { vscode.window.showInformationMessage('Espace Cody : aucun dossier n’est ouvert. Utilisez « Ajouter un dossier ».'); return; }
		await ajouterUris(dossiers, groupeCible(el));
	});
	enregistrer(c, 'addFromExplorer', async (uri, uris) => {
		const liste = Array.isArray(uris) && uris.length ? uris : (uri ? [uri] : []);
		await ajouterUris(liste.filter(u => u && u.scheme), null);
	});
	enregistrer(c, 'newGroup', async el => {
		const parent = groupeCible(el);
		const nom = await vscode.window.showInputBox({ title: 'Nouveau groupe', prompt: parent ? `Dans : ${model.cheminGroupes(state, parent).join(' › ')}` : 'Nom du groupe (ex. : Projet web, Photos, CV…)', validateInput: v => (v.trim() ? undefined : 'Le nom ne peut pas être vide') });
		if (!nom) { return; }
		model.creerGroupe(state, nom, parent); change(false);
	});
	enregistrer(c, 'rename', async (el, sel) => {
		const it = elementsItem(el, sel)[0]; if (!it) { return; }
		const cible = state.items[it.id];
		const nom = await vscode.window.showInputBox({ title: 'Renommer (dans l’espace seulement, le fichier du disque ne change pas)', value: cible.name, validateInput: v => (v.trim() ? undefined : 'Le nom ne peut pas être vide') });
		if (nom) { model.renommer(state, cible.id, nom); change(false); }
	});
	enregistrer(c, 'remove', async (el, sel) => {
		const els = elementsItem(el, sel); if (!els.length) { return; }
		const groupes = els.filter(e => state.items[e.id].kind === 'group');
		if (groupes.length) {
			const ok = await vscode.window.showWarningMessage(`Retirer ${els.length} élément(s) de l’espace ? Les fichiers restent sur votre ordinateur, rien n’est supprimé.`, { modal: true }, 'Retirer');
			if (ok !== 'Retirer') { return; }
		}
		for (const e of els) { model.retirer(state, e.id); }
		change();
	});
	enregistrer(c, 'openFile', ouvrirElement);
	enregistrer(c, 'openAll', async el => {
		const id = groupeCible(el); if (!id) { return; }
		const fichiers = [id, ...model.descendants(state, id)].map(i => state.items[i]).filter(i => i && i.kind === 'file');
		if (!fichiers.length) { vscode.window.showInformationMessage('Espace Cody : ce groupe ne contient aucun fichier.'); return; }
		if (fichiers.length > 15) {
			const ok = await vscode.window.showWarningMessage(`Ouvrir ${fichiers.length} fichiers d’un coup ? Sur un petit ordinateur, cela peut ralentir.`, { modal: true }, 'Ouvrir');
			if (ok !== 'Ouvrir') { return; }
		}
		for (const f of fichiers.slice(0, 100)) { try { await vscode.window.showTextDocument(uriDe(f.uri), { preview: false, preserveFocus: true }); } catch { /* introuvable ou non texte */ } }
	});
	enregistrer(c, 'reveal', async (el, sel) => {
		const e = (Array.isArray(sel) && sel[0]) || el; const u = e && uriDeElement(e); if (!u) { return; }
		const uri = uriDe(u);
		if (vscode.workspace.getWorkspaceFolder(uri)) { await vscode.commands.executeCommand('revealInExplorer', uri); }
		else { await vscode.commands.executeCommand('revealFileInOS', uri); }
	});
	enregistrer(c, 'copyPath', async (el, sel) => {
		const liste = Array.isArray(sel) && sel.length ? sel : (el ? [el] : []);
		const chemins = liste.map(uriDeElement).filter(Boolean).map(u => { const x = uriDe(u); return x.scheme === 'file' ? x.fsPath : x.toString(); });
		if (chemins.length) { await vscode.env.clipboard.writeText(chemins.join('\n')); vscode.window.setStatusBarMessage('Chemin copié.', 3000); }
	});
	enregistrer(c, 'toggleFav', async (el, sel) => { const els = elementsItem(el, sel); els.forEach(e => model.basculerFavori(state, e.id)); if (els.length) { change(); } });
	enregistrer(c, 'addTag', async (el, sel) => {
		const els = elementsItem(el, sel); if (!els.length) { return; }
		const existantes = [...new Set(Object.values(state.items).flatMap(i => i.tags))];
		const qp = vscode.window.createQuickPick();
		qp.title = 'Ajouter une étiquette'; qp.placeholder = 'Tapez un mot (ex. : urgent, école, perso) puis Entrée';
		qp.items = existantes.map(t => ({ label: t }));
		qp.onDidChangeValue(v => { qp.items = [...(v.trim() ? [{ label: v.trim().toLowerCase(), description: 'nouvelle étiquette' }] : []), ...existantes.filter(t => t.includes(v.toLowerCase())).map(t => ({ label: t }))]; });
		const choix = await new Promise(res => { qp.onDidAccept(() => { res(qp.selectedItems[0] && qp.selectedItems[0].label); qp.hide(); }); qp.onDidHide(() => res(undefined)); qp.show(); });
		qp.dispose();
		if (choix) { els.forEach(e => model.ajouterEtiquette(state, e.id, choix)); change(); }
	});
	enregistrer(c, 'removeTag', async (el, sel) => {
		const els = elementsItem(el, sel); if (!els.length) { return; }
		const tags = [...new Set(els.flatMap(e => state.items[e.id].tags))];
		if (!tags.length) { vscode.window.showInformationMessage('Espace Cody : aucune étiquette à retirer.'); return; }
		const t = await vscode.window.showQuickPick(tags, { title: 'Retirer quelle étiquette ?' });
		if (t) { els.forEach(e => model.retirerEtiquette(state, e.id, t)); change(); }
	});
	enregistrer(c, 'setNote', async (el, sel) => {
		const it = elementsItem(el, sel)[0]; if (!it) { return; }
		const n = await vscode.window.showInputBox({ title: 'Note (visible en passant la souris)', value: state.items[it.id].note, prompt: 'Laissez vide pour effacer la note' });
		if (n !== undefined) { model.noter(state, it.id, n); change(false); }
	});
	enregistrer(c, 'moveTo', async (el, sel) => {
		const els = elementsItem(el, sel); if (!els.length) { return; }
		const interdits = new Set();
		for (const e of els) { if (state.items[e.id].kind === 'group') { interdits.add(e.id); model.descendants(state, e.id).forEach(d => interdits.add(d)); } }
		const r = await choisirGroupe('Déplacer vers quel groupe ?', interdits); if (!r) { return; }
		els.forEach(e => model.deplacer(state, e.id, r.id)); change(false);
	});
	enregistrer(c, 'changeView', async () => {
		const items = Object.entries(MODES).map(([k, l]) => ({ label: (k === state.mode ? '$(check) ' : '') + l, description: k === 'groupes' ? 'vous rangez à la main' : 'automatique', k }));
		const r = await vscode.window.showQuickPick(items, { title: 'Comment afficher l’espace ?', placeHolder: 'Le choix ne modifie aucun fichier' });
		if (r) { state.mode = r.k; filtre = ''; change(false); }
	});
	enregistrer(c, 'changeSort', async () => {
		const items = Object.entries(TRIS).map(([k, l]) => ({ label: (k === state.sort ? '$(check) ' : '') + l, k }));
		const r = await vscode.window.showQuickPick(items, { title: 'Trier par…' });
		if (r) { state.sort = r.k; change(false); }
	});
	enregistrer(c, 'search', async () => {
		const v = await vscode.window.showInputBox({ title: 'Rechercher dans l’espace', prompt: 'Nom, dossier, langage ou étiquette. Laissez vide pour enlever le filtre.', value: filtre });
		if (v === undefined) { return; }
		filtre = v.trim(); change(false);
	});
	enregistrer(c, 'refresh', async () => { change(); });
	enregistrer(c, 'organize', organiser);
	enregistrer(c, 'undoOrganize', annulerOrganisation);
	enregistrer(c, 'showStats', () => ouvrirStatistiques(c, { state, assurerParcours, fsApi, sauvegarder, uriDe }));
	enregistrer(c, 'findDuplicates', chercherDoublons);
	enregistrer(c, 'findMissing', chercherIntrouvables);
	enregistrer(c, 'copyGroupTo', copierGroupe);
	enregistrer(c, 'exportSpace', async () => {
		const cible = await vscode.window.showSaveDialog({ title: 'Exporter l’espace', filters: { 'Espace Cody': ['json'] }, saveLabel: 'Exporter', defaultUri: undefined });
		if (!cible) { return; }
		await vscode.workspace.fs.writeFile(cible, Buffer.from(model.exporter(state), 'utf8'));
		vscode.window.showInformationMessage('Espace Cody : espace exporté (la liste des groupes et des fichiers, pas les fichiers eux-mêmes).');
	});
	enregistrer(c, 'importSpace', async () => {
		const r = await vscode.window.showOpenDialog({ title: 'Importer un espace', canSelectMany: false, filters: { 'Espace Cody': ['json'] }, openLabel: 'Importer' });
		if (!r || !r[0]) { return; }
		const octets = await vscode.workspace.fs.readFile(r[0]);
		if (octets.length > 20 * 1024 * 1024) { throw new Error('fichier trop gros'); }
		const n = model.importer(state, Buffer.from(octets).toString('utf8'));
		change(); vscode.window.showInformationMessage(`Espace Cody : ${n} élément(s) importé(s).`);
	});
	enregistrer(c, 'clear', async () => {
		if (!Object.keys(state.items).length) { return; }
		const ok = await vscode.window.showWarningMessage('Vider tout l’espace ? Vos fichiers restent sur l’ordinateur, seule l’organisation de l’espace est effacée.', { modal: true }, 'Vider');
		if (ok === 'Vider') { state.items = {}; state.snapshots = []; filtre = ''; change(); }
	});

	c.subscriptions.push({ dispose: () => { clearTimeout(sauvegardeTimer); ctx.globalState.update(CLE, state); } });
	return api();
}

// ---------- Organisation automatique ----------
async function organiser() {
	const libres = Object.values(state.items).filter(i => i.kind === 'file' && i.parent === null);
	if (!libres.length) { vscode.window.showInformationMessage('Espace Cody : aucun fichier non classé à organiser. (Ajoutez des fichiers à la racine de l’espace.)'); return; }
	const choix = await vscode.window.showQuickPick(
		Object.entries(STRATEGIES).map(([k, l]) => ({ label: l, description: k === 'intelligent' ? 'recommandé' : '', k })),
		{ title: `Organiser ${libres.length} fichier(s) non classé(s)`, placeHolder: 'Rien ne bouge sur le disque, et vous pourrez annuler' });
	if (!choix) { return; }
	const { detect } = require('./lib/languages');
	const infos = libres.map(it => {
		const u = uriDe(it.uri); const vrai = nomDe(it.uri); const d = detect(vrai);
		return { itemId: it.id, path: u.path, uri: it.uri, name: vrai, lang: d.lang, color: d.color, cat: d.cat };
	});
	// Recherche de la racine de chaque projet (chaque dossier n'est vérifié qu'une fois)
	const verifs = new Map();
	const existe = async (infoUri, chemin) => {
		const cle = infoUri.split('/').slice(0, 3).join('/') + chemin;
		if (verifs.has(cle)) { return verifs.get(cle); }
		let v = false;
		try { await vscode.workspace.fs.stat(uriDe(infoUri).with({ path: chemin })); v = true; } catch { v = false; }
		verifs.set(cle, v); return v;
	};
	const racineParChemin = new Map();
	if (choix.k === 'intelligent' || choix.k === 'projet') {
		for (const info of infos) { racineParChemin.set(info.path, await trouverRacine(info.path, p => existe(info.uri, p))); }
	}
	const plan = planifier(infos, choix.k, chemin => racineParChemin.get(chemin) || null);
	if (!plan.total) { vscode.window.showInformationMessage('Espace Cody : rien à organiser avec ce choix.'); return; }
	const ok = await vscode.window.showInformationMessage(`Organiser : ${resume(plan)}.\n\nAucun fichier n’est déplacé sur le disque. Vous pourrez annuler.`, { modal: true }, 'Organiser');
	if (ok !== 'Organiser') { return; }
	appliquerPlan(plan);
}

function appliquerPlan(plan) {
	const snapshot = { quand: Date.now(), crees: [], deplaces: [] };
	const trouverOuCreer = (nom, parent) => {
		const exist = model.enfants(state, parent).find(g => g.kind === 'group' && g.name === nom);
		if (exist) { return exist; }
		const g = model.creerGroupe(state, nom, parent); snapshot.crees.push(g.id); return g;
	};
	for (const g of plan.groupes) {
		const groupe = trouverOuCreer(g.nom, null);
		for (const id of g.items) { snapshot.deplaces.push([id, state.items[id].parent]); model.deplacer(state, id, groupe.id); }
		for (const e of g.enfants) {
			const sous = trouverOuCreer(e.nom, groupe.id);
			for (const id of e.items) { snapshot.deplaces.push([id, state.items[id].parent]); model.deplacer(state, id, sous.id); }
		}
	}
	state.snapshots = [...(state.snapshots || []), snapshot].slice(-5);
	state.mode = 'groupes'; filtre = '';
	change(false);
	vscode.window.showInformationMessage(`Espace Cody : ${plan.total} fichier(s) organisé(s). Pour revenir en arrière : « Annuler la dernière organisation ».`);
}

async function annulerOrganisation() {
	const snap = (state.snapshots || []).pop();
	if (!snap) { vscode.window.showInformationMessage('Espace Cody : aucune organisation à annuler.'); return; }
	for (const [id, ancien] of snap.deplaces.reverse()) { if (state.items[id]) { model.deplacer(state, id, ancien && state.items[ancien] ? ancien : null); } }
	for (const g of snap.crees.reverse()) { if (state.items[g] && !model.enfants(state, g).length) { model.retirer(state, g); } }
	change(false);
	vscode.window.showInformationMessage('Espace Cody : la dernière organisation est annulée.');
}

// ---------- Outils ----------
async function chercherDoublons() {
	const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'Espace Cody : recherche des doublons…', cancellable: true }, async (_p, jeton) => {
		const { files } = await assurerParcours();
		const parTaille = new Map();
		for (const f of files) { if (f.size > 0 && f.size <= 50 * 1024 * 1024) { if (!parTaille.has(f.size)) { parTaille.set(f.size, []); } parTaille.get(f.size).push(f); } }
		const candidats = [...parTaille.values()].filter(l => l.length > 1);
		const doublons = []; let lus = 0;
		for (const l of candidats) {
			const parHash = new Map();
			for (const f of l) {
				if (jeton.isCancellationRequested || lus++ > 3000) { break; }
				try { const o = await vscode.workspace.fs.readFile(uriDe(f.uri)); const h = Buffer.from(await globalThis.crypto.subtle.digest('SHA-256', o)).toString('hex'); if (!parHash.has(h)) { parHash.set(h, []); } parHash.get(h).push(f); } catch { /* illisible */ }
			}
			for (const g of parHash.values()) { if (g.length > 1) { doublons.push(g); } }
		}
		return doublons;
	});
	if (!r.length) { vscode.window.showInformationMessage('Espace Cody : aucun doublon trouvé.'); return; }
	const items = r.map(g => ({ label: `${g[0].name}`, description: `${g.length} copies · ${fmtTaille(g[0].size)} chacune`, detail: g.map(f => f.path).join('   |   '), g }));
	const choix = await vscode.window.showQuickPick(items, { title: `${r.length} groupe(s) de fichiers identiques`, placeHolder: 'Choisissez-en un pour ouvrir ses copies', matchOnDetail: true });
	if (choix) { for (const f of choix.g.slice(0, 5)) { try { await vscode.window.showTextDocument(uriDe(f.uri), { preview: false, preserveFocus: true }); } catch { /* binaire */ } } }
}

async function chercherIntrouvables() {
	cacheValide = false;
	const { manquants } = await assurerParcours();
	if (!manquants.length) { vscode.window.showInformationMessage('Espace Cody : tous les fichiers de l’espace sont bien là.'); arbre.rafraichir(); return; }
	const items = manquants.map(id => state.items[id]).filter(Boolean).map(i => ({ label: nomAffiche(i), description: decodeSafe(i.uri), id: i.id }));
	const choix = await vscode.window.showQuickPick(items, { canPickMany: true, title: `${items.length} élément(s) introuvable(s)`, placeHolder: 'Cochez ceux à retirer de l’espace (le disque n’est pas touché)' });
	if (choix && choix.length) { choix.forEach(c => model.retirer(state, c.id)); change(); }
	else { arbre.rafraichir(); }
}

async function copierGroupe(el) {
	const id = groupeCible(el); if (!id) { return; }
	const { files } = await assurerParcours();
	const ids = new Set([id, ...model.descendants(state, id)]);
	const lots = []; // [fichier source (uri), chemin relatif]
	const nettoie = s => s.replace(/[\\/:*?"<>|]/g, '_').trim() || '_';
	const cheminGroupe = gid => model.cheminGroupes(state, gid).slice(model.cheminGroupes(state, id).length - 1).map(nettoie);
	for (const f of files) {
		if (!ids.has(f.itemId) && !(f.racineDossier && Object.values(state.items).some(i => i.uri === f.racineDossier && ids.has(i.id)))) { continue; }
		const item = Object.values(state.items).find(i => i.id === f.itemId);
		const base = cheminGroupe(item.parent === null ? id : item.parent);
		if (item.kind === 'folder') { const rel = decodeSafe(f.uri).slice(decodeSafe(item.uri).length).split('/').filter(Boolean).map(nettoie); lots.push([f.uri, [...base, nettoie(item.name), ...rel]]); }
		else { lots.push([f.uri, [...base, nettoie(f.name)]]); }
	}
	if (!lots.length) { vscode.window.showInformationMessage('Espace Cody : ce groupe ne contient aucun fichier à copier.'); return; }
	if (lots.length > 5000) { vscode.window.showWarningMessage('Espace Cody : plus de 5 000 fichiers, copie refusée (trop gros).'); return; }
	const dest = await vscode.window.showOpenDialog({ canSelectFolders: true, canSelectFiles: false, canSelectMany: false, openLabel: 'Copier ici', title: 'Dans quel dossier copier ce groupe ?' });
	if (!dest || !dest[0]) { return; }
	const ok = await vscode.window.showInformationMessage(`Copier ${lots.length} fichier(s) dans « ${dest[0].path.split('/').pop()} » avec la même organisation ? Les fichiers d’origine ne sont pas touchés et rien n’est écrasé.`, { modal: true }, 'Copier');
	if (ok !== 'Copier') { return; }
	let copies = 0, passes = 0;
	await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'Espace Cody : copie en cours…' }, async () => {
		for (const [src, rel] of lots) {
			const cible = vscode.Uri.joinPath(dest[0], ...rel);
			try {
				await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(cible, '..'));
				await vscode.workspace.fs.copy(uriDe(src), cible, { overwrite: false }); copies++;
			} catch { passes++; } // existe déjà ou illisible : on ne touche à rien
		}
	});
	vscode.window.showInformationMessage(`Espace Cody : ${copies} fichier(s) copié(s)${passes ? `, ${passes} ignoré(s) (déjà présents ou illisibles)` : ''}.`);
}

/** Petit accès pour les tests automatiques. */
function api() { return { _etat: () => state, _filtre: () => filtre }; }

function desactiver() { clearTimeout(sauvegardeTimer); if (ctx) { ctx.globalState.update(CLE, state); } }

module.exports = { activate: activer, deactivate: desactiver, _interne: { nomDe } };
