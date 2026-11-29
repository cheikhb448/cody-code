// Cody Code - Espace Cody : données de l'espace (groupes et références vers des fichiers/dossiers de l'ordinateur).
// Rien n'est copié ni déplacé sur le disque : l'espace ne contient que des références.
'use strict';

const MAX_ITEMS = 20000;
const MAX_TEXT = 2000;

const vide = () => ({ v: 1, items: {}, mode: 'groupes', sort: 'nom', chart: 'anneau', metric: 'fichiers', codeOnly: false, snapshots: [] });

let compteur = 0;
const newId = () => 'i' + Date.now().toString(36) + (compteur++).toString(36) + Math.random().toString(36).slice(2, 6);

// Seules les adresses de fichiers locaux ou distants de l'éditeur sont acceptées (pas de http:, command:, javascript:…)
const ADRESSE_OK = /^(file|vscode-remote):\/\//i;

const txt = (v, max = MAX_TEXT) => (typeof v === 'string' ? v.slice(0, max) : '');

function count(state) { return Object.keys(state.items).length; }

function ajouterReference(state, { kind, uri, name }, parent = null) {
	if (kind !== 'file' && kind !== 'folder') { throw new Error('type inconnu'); }
	if (typeof uri !== 'string' || !ADRESSE_OK.test(uri)) { throw new Error('adresse non autorisée'); }
	if (parent !== null && !(state.items[parent] && state.items[parent].kind === 'group')) { parent = null; }
	for (const it of Object.values(state.items)) { if (it.uri === uri) { return { item: it, ajoute: false }; } }
	if (count(state) >= MAX_ITEMS) { throw new Error('espace plein'); }
	const item = { id: newId(), kind, parent, name: txt(name, 300) || uri.split('/').pop() || uri, uri: txt(uri), fav: false, tags: [], note: '', added: Date.now() };
	state.items[item.id] = item;
	return { item, ajoute: true };
}

function creerGroupe(state, name, parent = null) {
	if (parent !== null && !(state.items[parent] && state.items[parent].kind === 'group')) { parent = null; }
	if (count(state) >= MAX_ITEMS) { throw new Error('espace plein'); }
	const nom = txt(name, 120).trim();
	if (!nom) { throw new Error('nom vide'); }
	const item = { id: newId(), kind: 'group', parent, name: nom, fav: false, tags: [], note: '', added: Date.now() };
	state.items[item.id] = item;
	return item;
}

function descendants(state, id) {
	const out = [];
	const pile = [id];
	while (pile.length) {
		const cur = pile.pop();
		for (const it of Object.values(state.items)) { if (it.parent === cur) { out.push(it.id); pile.push(it.id); } }
	}
	return out;
}

function renommer(state, id, name) {
	const it = state.items[id]; const nom = txt(name, 300).trim();
	if (!it || !nom) { return false; }
	it.name = nom; return true;
}

/** Retire de l'espace (jamais du disque). Un groupe retiré rend ses éléments à son parent. */
function retirer(state, id) {
	const it = state.items[id];
	if (!it) { return false; }
	for (const enfant of Object.values(state.items)) { if (enfant.parent === id) { enfant.parent = it.parent; } }
	delete state.items[id];
	return true;
}

function deplacer(state, id, nouveauParent) {
	const it = state.items[id];
	if (!it) { return false; }
	if (nouveauParent !== null) {
		const p = state.items[nouveauParent];
		if (!p || p.kind !== 'group') { return false; }
		if (nouveauParent === id || descendants(state, id).includes(nouveauParent)) { return false; }
	}
	it.parent = nouveauParent;
	return true;
}

function enfants(state, parent) { return Object.values(state.items).filter(i => i.parent === parent); }

function cheminGroupes(state, id) {
	const noms = [];
	let cur = state.items[id];
	let garde = 0;
	while (cur && garde++ < 100) { noms.unshift(cur.name); cur = cur.parent ? state.items[cur.parent] : null; }
	return noms;
}

function basculerFavori(state, id) { const it = state.items[id]; if (!it) { return false; } it.fav = !it.fav; return true; }

function ajouterEtiquette(state, id, tag) {
	const it = state.items[id]; const t = txt(tag, 40).trim().toLowerCase();
	if (!it || !t) { return false; }
	if (!it.tags.includes(t) && it.tags.length < 20) { it.tags.push(t); }
	return true;
}
function retirerEtiquette(state, id, tag) { const it = state.items[id]; if (!it) { return false; } it.tags = it.tags.filter(t => t !== tag); return true; }
function noter(state, id, note) { const it = state.items[id]; if (!it) { return false; } it.note = txt(note, 1000); return true; }

/** Exporte l'espace (sans état interne) en JSON lisible. */
function exporter(state) {
	return JSON.stringify({ cody_space: 1, items: Object.values(state.items) }, null, 2);
}

/** Importe un export : tout est revalidé (types, tailles, parents), rien n'est pris tel quel. */
function importer(state, json) {
	let data;
	try { data = JSON.parse(json); } catch { throw new Error('fichier illisible'); }
	if (!data || data.cody_space !== 1 || !Array.isArray(data.items)) { throw new Error('ce fichier n’est pas un espace Cody'); }
	const idMap = new Map();
	let n = 0;
	const propres = [];
	for (const brut of data.items.slice(0, MAX_ITEMS)) {
		if (!brut || typeof brut !== 'object' || typeof brut.id !== 'string') { continue; }
		if (!['group', 'file', 'folder'].includes(brut.kind)) { continue; }
		if (brut.kind !== 'group' && (typeof brut.uri !== 'string' || !ADRESSE_OK.test(brut.uri) || brut.uri.length > MAX_TEXT)) { continue; }
		propres.push(brut);
	}
	for (const b of propres) { idMap.set(b.id, newId()); }
	for (const b of propres) {
		if (count(state) >= MAX_ITEMS) { break; }
		if (b.kind !== 'group' && Object.values(state.items).some(i => i.uri === b.uri)) { continue; }
		const id = idMap.get(b.id);
		const parent = typeof b.parent === 'string' && idMap.has(b.parent) && propres.find(p => p.id === b.parent).kind === 'group' ? idMap.get(b.parent) : null;
		const item = { id, kind: b.kind, parent, name: txt(b.name, 300).trim() || 'Sans nom', fav: b.fav === true, tags: Array.isArray(b.tags) ? b.tags.filter(t => typeof t === 'string').slice(0, 20).map(t => t.slice(0, 40)) : [], note: txt(b.note, 1000), added: Number.isFinite(b.added) ? b.added : Date.now() };
		if (b.kind !== 'group') { item.uri = txt(b.uri); }
		state.items[id] = item; n++;
	}
	// Une boucle de parents (fichier trafiqué) est cassée : on remet à la racine
	for (const it of Object.values(state.items)) {
		let cur = it, garde = 0;
		while (cur && cur.parent && garde++ < 200) { cur = state.items[cur.parent]; }
		if (garde >= 200) { it.parent = null; }
	}
	return n;
}

module.exports = { vide, newId, ajouterReference, creerGroupe, renommer, retirer, deplacer, enfants, descendants, cheminGroupes, basculerFavori, ajouterEtiquette, retirerEtiquette, noter, exporter, importer, count, MAX_ITEMS };
