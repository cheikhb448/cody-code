// Cody Code - Espace Cody : organisation automatique et intelligente (règles locales, rien n'est envoyé nulle part).
'use strict';
const { catLabel } = require('./languages');

const STRATEGIES = {
	intelligent: 'Intelligente (par projet, puis par rôle des fichiers)',
	projet: 'Par projet',
	type: 'Par type de fichier',
	langage: 'Par langage',
};

// Fichiers qui indiquent la racine d'un projet
const MARQUEURS = ['.git', 'package.json', 'pyproject.toml', 'requirements.txt', 'setup.py', 'pom.xml', 'build.gradle', 'Cargo.toml', 'go.mod', 'composer.json', 'Gemfile', 'pubspec.yaml', 'CMakeLists.txt', 'Makefile', 'index.html'];

const RE_TEST = /(^|\/)(tests?|__tests__|spec|specs|e2e)\/|\.(test|spec)\.[a-z0-9]+$|(^|\/)test_[^/]+\.py$|_test\.(go|py|rb)$/i;
const RE_DOC = /(^|\/)(docs?|documentation)\/|(^|\/)(readme|changelog|contributing|license|licence|authors|notice|security)(\.[a-z]+)?$/i;
const RE_CONFIG = /(^|\/)(\.[a-z]+rc(\.[a-z]+)?|tsconfig[^/]*\.json|package(-lock)?\.json|composer\.(json|lock)|dockerfile|docker-compose[^/]*\.ya?ml|makefile|\.gitignore|\.editorconfig|\.env[^/]*|webpack[^/]*|vite[^/]*|eslint[^/]*|prettier[^/]*)$/i;

/** Rôle d'un fichier à l'intérieur d'un projet. */
function role(path, cat) {
	const p = path.replace(/\\/g, '/');
	if (RE_TEST.test(p)) { return 'Tests'; }
	if (RE_DOC.test(p) || cat === 'doc') { return 'Documentation'; }
	if (RE_CONFIG.test(p) || cat === 'config') { return 'Configuration'; }
	if (cat === 'code' || cat === 'web') { return 'Code source'; }
	if (cat === 'image' || cat === 'media' || cat === 'font') { return 'Images, médias et polices'; }
	if (cat === 'data') { return 'Données'; }
	if (cat === 'archive') { return 'Archives'; }
	return 'Autres';
}

const dossierParent = chemin => { const i = chemin.replace(/\\/g, '/').lastIndexOf('/'); return i > 0 ? chemin.slice(0, i) : ''; };
const nomDe = chemin => chemin.replace(/\\/g, '/').split('/').filter(Boolean).pop() || chemin;

/**
 * Calcule un plan d'organisation (sans rien modifier).
 * @param files  [{ itemId, path, uri, name, lang, color, cat }]
 * @param strategie  'intelligent' | 'projet' | 'type' | 'langage'
 * @param racineProjet  (chemin) => chemin du projet qui contient le fichier, ou null
 * @returns {{ groupes: {nom:string, enfants:{nom:string, items:string[]}[], items:string[]}[], total:number, ignores:number }}
 */
function planifier(files, strategie, racineProjet = () => null) {
	const racines = new Map(); // chemin de projet -> { nom, fichiers[] }
	const sansProjet = [];
	for (const f of files) {
		const racine = (strategie === 'intelligent' || strategie === 'projet') ? racineProjet(f.path) : null;
		if (racine) {
			if (!racines.has(racine)) { racines.set(racine, { nom: nomDe(racine), fichiers: [] }); }
			racines.get(racine).fichiers.push(f);
		} else { sansProjet.push(f); }
	}
	const groupes = [];
	// Deux projets de même nom (dossiers différents) : on ajoute le dossier parent pour les distinguer
	const comptes = new Map();
	for (const r of racines.values()) { comptes.set(r.nom, (comptes.get(r.nom) || 0) + 1); }
	for (const [chemin, r] of [...racines.entries()].sort((a, b) => a[1].nom.localeCompare(b[1].nom, 'fr'))) {
		const nom = comptes.get(r.nom) > 1 ? `${r.nom} (${nomDe(dossierParent(chemin))})` : r.nom;
		if (strategie === 'intelligent') {
			const roles = new Map();
			for (const f of r.fichiers) { const k = role(f.path, f.cat); if (!roles.has(k)) { roles.set(k, []); } roles.get(k).push(f.itemId); }
			groupes.push({ nom, items: [], enfants: [...roles.entries()].sort((a, b) => a[0].localeCompare(b[0], 'fr')).map(([n, items]) => ({ nom: n, items })) });
		} else {
			groupes.push({ nom, items: r.fichiers.map(f => f.itemId), enfants: [] });
		}
	}
	// Les fichiers sans projet sont rangés par type (ou par langage)
	const parCle = new Map();
	for (const f of sansProjet) {
		const cle = strategie === 'langage' ? f.lang : catLabel(f.cat);
		if (!parCle.has(cle)) { parCle.set(cle, []); }
		parCle.get(cle).push(f.itemId);
	}
	const ordreCle = [...parCle.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'fr'));
	if (strategie === 'intelligent' && groupes.length && ordreCle.length) {
		groupes.push({ nom: 'Fichiers sans projet', items: [], enfants: ordreCle.map(([nom, items]) => ({ nom, items })) });
	} else {
		for (const [nom, items] of ordreCle) { groupes.push({ nom, items, enfants: [] }); }
	}
	const total = groupes.reduce((n, g) => n + g.items.length + g.enfants.reduce((m, e) => m + e.items.length, 0), 0);
	return { groupes, total, ignores: files.length - total };
}

/** Texte court qui résume un plan (pour la confirmation). */
function resume(plan) {
	const lignes = plan.groupes.slice(0, 8).map(g => {
		const n = g.items.length + g.enfants.reduce((m, e) => m + e.items.length, 0);
		return `${g.nom} (${n})`;
	});
	const reste = plan.groupes.length - lignes.length;
	return `${plan.total} fichier(s) dans ${plan.groupes.length} groupe(s) : ${lignes.join(', ')}${reste > 0 ? ` et ${reste} autre(s)` : ''}`;
}

/** Trouve la racine de projet : remonte les dossiers jusqu'à trouver un marqueur. `existe(chemin)` : booléen (cache géré par l'appelant). */
async function trouverRacine(chemin, existe, limite = 8) {
	let dossier = dossierParent(chemin.replace(/\\/g, '/'));
	for (let i = 0; i < limite && dossier && dossier !== '/'; i++) {
		for (const m of MARQUEURS) { if (!m.startsWith('.') || m === '.git' ? await existe(dossier + '/' + m) : false) { return dossier; } }
		dossier = dossierParent(dossier);
	}
	return null;
}

module.exports = { planifier, resume, role, trouverRacine, STRATEGIES, MARQUEURS };
