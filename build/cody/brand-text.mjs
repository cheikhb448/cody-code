/*---------------------------------------------------------------------------------------------
 *  Cody Code - remplace les noms « VS Code » / « Visual Studio Code » / « Code - OSS » dans les textes
 *  affichés (interface, réglages, extensions intégrées), en français comme en anglais.
 *  Usage : node build/cody/brand-text.mjs <dossier-out> [<dossier-extensions>]
 *  Les adresses (https://code.visualstudio.com/...), les identifiants (vscode-..., vscode:) et les
 *  noms de commandes ne sont jamais modifiés : seuls les noms propres écrits en toutes lettres le sont.
 *  Licence MIT (voir LICENSE.txt à la racine).
 *--------------------------------------------------------------------------------------------*/
import { readFileSync, writeFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

// Textes ajoutés par Cody Code (absents du paquet de langue de Microsoft) : traduits ici.
const FRANCAIS = {
	'Report a Problem': 'Signaler un problème',
	'&&Report a Problem': 'Signaler un &&problème',
};

export function marque(texte) {
	if (typeof texte !== 'string') { return texte; }
	if (Object.prototype.hasOwnProperty.call(FRANCAIS, texte)) { return FRANCAIS[texte]; }
	return texte
		.replace(/\ba Microsoft online service\b/g, 'an online service')
		.replace(/\bMicrosoft online service\b/g, 'online service')
		.replace(/\bservice en ligne (?:de |d[’'])?Microsoft\b/g, 'service en ligne')
		.replace(/\bservice Microsoft\b/g, 'service en ligne')
		.replace(/\b(Approuvée?|approuvée?) par Microsoft\b/g, '$1 par Cody Code')
		.replace(/\bParcourir Microsoft Marketplace\b/g, 'Parcourir le catalogue d’extensions')
		.replace(/\bBrowse Microsoft Marketplace\b/g, 'Browse the extensions catalog')
		.replace(/[\s\u00a0\u202f]+(?:de|from)[\s\u00a0\u202f]+(?:«[\s\u00a0\u202f]*Microsoft[\s\u00a0\u202f]*»|'Microsoft')/g, '')
		.replace(/https:\/\/github\.com\/microsoft\/vscode\/wiki\/Submitting-Bugs-and-Suggestions/g, 'https://github.com/cheikhb448/cody-code/issues')
		.replace(/\bVisual[ \u00a0\u202f]Studio[ \u00a0\u202f]Code\b/g, 'Cody Code')
		.replace(/\bCode[ \u00a0\u202f]-[ \u00a0\u202f]OSS\b/g, 'Cody Code')
		.replace(/\bVS[ \u00a0\u202f]Code\b/g, 'Cody Code')
		.replace(/(?<![\w./:-])VSCode(?![\w./:-])/g, 'Cody Code');
}

function marquerValeurs(valeur) {
	if (typeof valeur === 'string') { return marque(valeur); }
	if (Array.isArray(valeur)) { return valeur.map(marquerValeurs); }
	if (valeur && typeof valeur === 'object') {
		const r = {};
		for (const [k, v] of Object.entries(valeur)) { r[k] = marquerValeurs(v); }
		return r;
	}
	return valeur;
}

/** NB : le paquet français écrit « VS\u00a0Code » avec une espace insécable : les motifs acceptent les 3 sortes d'espaces. */
/** Traite un fichier de textes du cœur (nls.messages.json / .js / .fr.js). Retourne le nombre de textes changés. */
export function marquerFichierNls(chemin) {
	const brut = readFileSync(chemin, 'utf-8');
	let changes = 0;
	const compter = (avant, apres) => { avant.forEach((t, i) => { if (t !== apres[i]) { changes++; } }); };
	if (chemin.endsWith('.json')) {
		const avant = JSON.parse(brut);
		const apres = avant.map(marque);
		compter(avant, apres);
		if (changes) { writeFileSync(chemin, JSON.stringify(apres), 'utf-8'); }
	} else {
		const m = /^([\s\S]*?_VSCODE_NLS_MESSAGES=)(\[[\s\S]*?\])(;[\s\S]*)$/.exec(brut);
		if (!m) { return 0; }
		const avant = JSON.parse(m[2]);
		const apres = avant.map(marque);
		compter(avant, apres);
		if (changes) { writeFileSync(chemin, m[1] + JSON.stringify(apres) + m[3], 'utf-8'); }
	}
	return changes;
}

/** Traite les textes des extensions intégrées (package.nls*.json) */
export function marquerExtensions(dossier) {
	let fichiers = 0, changes = 0;
	if (!existsSync(dossier)) { return { fichiers, changes }; }
	for (const ext of readdirSync(dossier)) {
		const base = join(dossier, ext);
		let st; try { st = statSync(base); } catch { continue; }
		if (!st.isDirectory() || ext === 'node_modules') { continue; }
		for (const nom of readdirSync(base)) {
			if (!/^package\.nls(\.[\w-]+)?\.json$/.test(nom)) { continue; }
			const chemin = join(base, nom);
			try {
				const avant = JSON.parse(readFileSync(chemin, 'utf-8'));
				const apres = marquerValeurs(avant);
				const a = JSON.stringify(avant), b = JSON.stringify(apres);
				if (a !== b) { writeFileSync(chemin, JSON.stringify(apres, null, '\t') + '\n', 'utf-8'); changes++; }
				fichiers++;
			} catch (e) { console.warn('ignoré : ' + chemin + ' (' + e.message + ')'); }
		}
	}
	return { fichiers, changes };
}

/**
 * Remplacement dans le code (bundles .js, schémas, fichiers d'aide) : mêmes noms propres, mais on
 * garde intacts les identifiants techniques (thèmes « VS Code Dark/Light/High », « ... - Insiders »).
 */
export function marqueCode(texte) {
	return texte
		.replace(/(?:\b|(?<=\\[nrt]))Visual[ \u00a0\u202f]Studio[ \u00a0\u202f]Code(?![ \u00a0\u202f]-[ \u00a0\u202f]Insiders)\b/g, 'Cody Code')
		.replace(/(?:\b|(?<=\\[nrt]))VS[ \u00a0\u202f]Code(?![ \u00a0\u202f](?:Dark|Light|High)\b)\b/g, 'Cody Code');
}

// Pas de .html : certains contiennent des scripts protégés par une empreinte (CSP) — les modifier casserait les panneaux web.
const EXTENSIONS_TEXTE = /\.(js|mjs|cjs|json|md|txt)$/i;
const IGNORER = /(^|[\\/])(node_modules|syntaxes|snippets|test|tests|fixtures|pre)([\\/]|$)|\.tmLanguage\.json$|\.tmTheme$|\.map$/i;

function* fichiersTexte(dossier) {
	if (!existsSync(dossier)) { return; }
	for (const nom of readdirSync(dossier)) {
		const chemin = join(dossier, nom);
		if (IGNORER.test(nom)) { continue; }
		let st; try { st = statSync(chemin); } catch { continue; }
		if (st.isDirectory()) { yield* fichiersTexte(chemin); }
		else if (EXTENSIONS_TEXTE.test(nom) && st.size < 200 * 1024 * 1024) { yield chemin; }
	}
}

/** Traite tous les fichiers texte d'un dossier. Retourne le nombre de fichiers modifiés. */
export function marquerDossier(dossier) {
	let fichiers = 0;
	for (const f of fichiersTexte(dossier)) {
		const avant = readFileSync(f, 'utf-8');
		if (!/VS[ \u00a0\u202f]Code|Visual[ \u00a0\u202f]Studio[ \u00a0\u202f]Code/.test(avant)) { continue; }
		const apres = marqueCode(avant);
		if (apres !== avant) { writeFileSync(f, apres, 'utf-8'); fichiers++; }
	}
	return fichiers;
}

/** Les sommes de contrôle de product.json doivent suivre les fichiers modifiés (sinon « installation corrompue »). */
export function recalculerSommes(appDir) {
	const chemin = join(appDir, 'product.json');
	if (!existsSync(chemin)) { return 0; }
	const produit = JSON.parse(readFileSync(chemin, 'utf-8'));
	if (!produit.checksums) { return 0; }
	let n = 0;
	for (const [fichier, ancienne] of Object.entries(produit.checksums)) {
		const f = join(appDir, 'out', fichier);
		if (!existsSync(f)) { continue; }
		const somme = createHash('sha256').update(readFileSync(f)).digest('base64').replace(/=+$/, '');
		if (somme !== ancienne) { produit.checksums[fichier] = somme; n++; }
	}
	if (n) { writeFileSync(chemin, JSON.stringify(produit, null, '\t') + '\n', 'utf-8'); }
	return n;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
	const out = process.argv[2] ? resolve(process.argv[2]) : undefined;
	const ext = process.argv[3] ? resolve(process.argv[3]) : undefined;
	if (!out) { console.error('Usage : node brand-text.mjs <dossier-out> [<dossier-extensions>]'); process.exit(2); }
	let total = 0;
	for (const nom of ['nls.messages.json', 'nls.messages.js', 'nls.messages.fr.js']) {
		const f = join(out, nom);
		if (existsSync(f)) { const n = marquerFichierNls(f); console.log(`${nom} : ${n} texte(s) renommé(s)`); total += n; }
	}
	if (ext) { const r = marquerExtensions(ext); console.log(`extensions : ${r.changes} fichier(s) modifié(s) sur ${r.fichiers}`); total += r.changes; }
	const nc = marquerDossier(out); console.log(`code de l'interface : ${nc} fichier(s) modifié(s)`); total += nc;
	if (ext) { const ne = marquerDossier(ext); console.log(`fichiers des extensions : ${ne} fichier(s) modifié(s)`); total += ne; }
	const ns = recalculerSommes(dirname(out)); console.log(`sommes de contrôle mises à jour : ${ns}`);
	console.log(`Noms VS Code / Microsoft remplacés : ${total}`);
}
