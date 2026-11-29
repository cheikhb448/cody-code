// Cody Code - Espace Cody : parcours des fichiers de l'espace (via une API de fichiers fournie par l'éditeur, donc testable ici).
'use strict';
const { detect } = require('./languages');

const IGNORES = ['node_modules', '.git', '.hg', '.svn', 'dist', 'out', 'build', '.next', '.nuxt', '.venv', 'venv', '__pycache__', 'target', '.cache', '.idea', '.gradle', '.pytest_cache', 'coverage'];
const FILE = 1, DIR = 2, LIEN = 64;

async function parLots(liste, taille, fn) {
	for (let i = 0; i < liste.length; i += taille) { await Promise.all(liste.slice(i, i + taille).map(fn)); }
}

/**
 * @param items  éléments de l'espace (kind file / folder)
 * @param api    { stat(uri)->{type,size,mtime}|throws, readDir(uri)->[[nom,type]], join(uri,nom)->uri }
 * @param opts   { max, ignores }
 * @returns {{ files: object[], manquants: string[], tronque: boolean }}
 */
async function parcourir(items, api, opts = {}) {
	const max = opts.max || 20000;
	const ignores = new Set(opts.ignores || IGNORES);
	const files = [], manquants = [];
	let tronque = false;
	const vus = new Set();

	const noter = (item, uri, nom, st, racineDossier) => {
		if (vus.has(uri)) { return; }
		vus.add(uri);
		const d = detect(nom);
		files.push({ uri, name: nom, path: decodeSafe(uri), size: st.size || 0, mtime: st.mtime || 0, lang: d.lang, color: d.color, cat: d.cat, ext: d.ext, itemId: item.id, fav: !!item.fav, tags: item.tags || [], racineDossier: racineDossier || null });
	};

	for (const item of items) {
		if (item.kind === 'file') {
			try { const st = await api.stat(item.uri); if (st.type & DIR) { manquants.push(item.id); continue; } noter(item, item.uri, nomDe(item.uri), st, null); }
			catch { manquants.push(item.id); }
		} else if (item.kind === 'folder') {
			try { const st = await api.stat(item.uri); if (!(st.type & DIR)) { manquants.push(item.id); continue; } } catch { manquants.push(item.id); continue; }
			const pile = [[item.uri, 0]];
			while (pile.length && files.length < max) {
				const [dossier, prof] = pile.pop();
				let contenu = [];
				try { contenu = await api.readDir(dossier); } catch { continue; }
				const fichiers = [];
				for (const [nom, type] of contenu) {
					if (type & LIEN) { continue; } // on ne suit pas les liens (évite les boucles)
					if (type & DIR) { if (!ignores.has(nom) && prof < 25) { pile.push([api.join(dossier, nom), prof + 1]); } }
					else if (type & FILE) { fichiers.push(nom); }
				}
				await parLots(fichiers, 32, async nom => {
					if (files.length >= max) { tronque = true; return; }
					const u = api.join(dossier, nom);
					try { noter(item, u, nom, await api.stat(u), item.uri); } catch { /* fichier disparu entre-temps */ }
				});
			}
			if (pile.length) { tronque = true; }
		}
	}
	return { files, manquants, tronque };
}

function decodeSafe(u) { try { return decodeURIComponent(u.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, '')); } catch { return u; } }
function nomDe(u) { return decodeSafe(u).split('/').filter(Boolean).pop() || u; }

/** Compte les lignes d'un contenu texte ; renvoie -1 si le fichier est binaire. */
function compterLignes(octets) {
	const n = octets.length;
	for (let i = 0; i < Math.min(n, 8192); i++) { if (octets[i] === 0) { return -1; } }
	let l = 0;
	for (let i = 0; i < n; i++) { if (octets[i] === 10) { l++; } }
	return n > 0 && octets[n - 1] !== 10 ? l + 1 : l;
}

module.exports = { parcourir, compterLignes, IGNORES, nomDe, decodeSafe };
