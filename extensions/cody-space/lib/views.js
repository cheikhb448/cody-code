// Cody Code - Espace Cody : manières d'afficher l'organisation (regroupements et tris), sans toucher au disque.
'use strict';
const { catLabel, CATEGORIES } = require('./languages');

const MODES = {
	groupes: 'Mes groupes (organisation manuelle)',
	langage: 'Par langage',
	type: 'Par type de fichier',
	dossier: 'Par dossier d’origine',
	date: 'Par date de modification',
	taille: 'Par taille',
	etiquettes: 'Par étiquettes',
	favoris: 'Favoris d’abord',
	liste: 'Liste simple',
};
const TRIS = { nom: 'Nom (A → Z)', taille: 'Taille (du plus gros)', date: 'Date (du plus récent)', type: 'Type puis nom' };

function trier(files, tri) {
	const c = (a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true });
	const copie = files.slice();
	if (tri === 'taille') { copie.sort((a, b) => (b.size - a.size) || c(a, b)); }
	else if (tri === 'date') { copie.sort((a, b) => (b.mtime - a.mtime) || c(a, b)); }
	else if (tri === 'type') { copie.sort((a, b) => a.lang.localeCompare(b.lang, 'fr') || c(a, b)); }
	else { copie.sort(c); }
	return copie;
}

function dossierDe(uri) {
	const i = uri.lastIndexOf('/');
	return i > 0 ? uri.slice(0, i) : uri;
}
const lisible = uri => { try { return decodeURIComponent(uri); } catch { return uri; } };

function tranche(taille) {
	if (taille >= 100 * 1024 * 1024) { return ['5', 'Énormes (100 Mo et plus)']; }
	if (taille >= 10 * 1024 * 1024) { return ['4', 'Très gros (10 à 100 Mo)']; }
	if (taille >= 1024 * 1024) { return ['3', 'Gros (1 à 10 Mo)']; }
	if (taille >= 100 * 1024) { return ['2', 'Moyens (100 Ko à 1 Mo)']; }
	return ['1', 'Petits (moins de 100 Ko)'];
}

function tranchesDate(mtime, now) {
	const jour = 86400000;
	const age = now - mtime;
	if (age < jour) { return ['1', 'Dernières 24 heures']; }
	if (age < 7 * jour) { return ['2', 'Cette semaine']; }
	if (age < 31 * jour) { return ['3', 'Ce mois-ci']; }
	if (age < 365 * jour) { return ['4', 'Cette année']; }
	return ['5', 'Plus ancien']; }

/** @returns {{key:string,label:string,color?:string,files:object[]}[]} */
function regrouper(files, mode, tri = 'nom', now = Date.now()) {
	const groupes = new Map();
	const ajouter = (key, label, file, color, ordre) => {
		if (!groupes.has(key)) { groupes.set(key, { key, label, color, ordre: ordre ?? label, files: [] }); }
		groupes.get(key).files.push(file);
	};
	for (const f of files) {
		if (mode === 'langage') { ajouter(f.lang, f.lang, f, f.color); }
		else if (mode === 'type') { ajouter(f.cat, catLabel(f.cat), f, undefined, Object.keys(CATEGORIES).indexOf(f.cat)); }
		else if (mode === 'dossier') { const d = dossierDe(f.uri); ajouter(d, lisible(d).replace(/^file:\/\//, ''), f); }
		else if (mode === 'date') { const [k, l] = tranchesDate(f.mtime, now); ajouter(k, l, f, undefined, k); }
		else if (mode === 'taille') { const [k, l] = tranche(f.size); ajouter(k, l, f, undefined, 9 - Number(k)); }
		else if (mode === 'etiquettes') {
			if (!f.tags.length) { ajouter('~', 'Sans étiquette', f, undefined, '~'); }
			for (const t of f.tags) { ajouter('#' + t, '#' + t, f); }
		}
		else if (mode === 'favoris') { f.fav ? ajouter('0', '★ Favoris', f, undefined, '0') : ajouter('1', 'Les autres', f, undefined, '1'); }
		else { ajouter('tous', 'Tous les fichiers', f); }
	}
	const liste = [...groupes.values()];
	liste.sort((a, b) => String(a.ordre).localeCompare(String(b.ordre), 'fr', { numeric: true }));
	for (const g of liste) { g.files = trier(g.files, tri); }
	return liste;
}

module.exports = { regrouper, trier, MODES, TRIS, dossierDe, lisible, tranche };
