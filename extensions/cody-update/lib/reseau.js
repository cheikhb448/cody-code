// Cody Code - mise à jour : accès réseau prudent (hôtes autorisés, https, pas de redirection hors GitHub, taille et empreinte vérifiées).
'use strict';
const https = require('https');
const http = require('http');
const fs = require('fs');
const crypto = require('crypto');

const HOTES = new Set(['api.github.com', 'github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com']);

function hoteAutorise(u, modeTest) {
	if (u.protocol === 'https:') { return HOTES.has(u.hostname) || u.hostname.endsWith('.githubusercontent.com'); }
	return !!modeTest && u.protocol === 'http:' && u.hostname === '127.0.0.1';
}

function ouvrir(adresse, modeTest, redirections = 0) {
	return new Promise((resolve, reject) => {
		let u;
		try { u = new URL(adresse); } catch { return reject(new Error('adresse invalide')); }
		if (!hoteAutorise(u, modeTest)) { return reject(new Error('adresse non autorisée')); }
		const mod = u.protocol === 'https:' ? https : http;
		const req = mod.get(u, { headers: { 'User-Agent': 'Cody-Code-Updater', 'Accept': 'application/vnd.github+json' }, timeout: 20000 }, res => {
			if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
				res.resume();
				if (redirections >= 5) { return reject(new Error('trop de redirections')); }
				return resolve(ouvrir(new URL(res.headers.location, u).toString(), modeTest, redirections + 1));
			}
			resolve(res);
		});
		req.on('timeout', () => req.destroy(new Error('délai dépassé')));
		req.on('error', reject);
	});
}

async function lireJson(adresse, modeTest) {
	const res = await ouvrir(adresse, modeTest);
	if (res.statusCode !== 200) { res.resume(); throw new Error(`réponse ${res.statusCode}`); }
	const morceaux = [];
	let total = 0;
	for await (const m of res) {
		total += m.length;
		if (total > 2_000_000) { res.destroy(); throw new Error('réponse trop grande'); }
		morceaux.push(m);
	}
	return JSON.parse(Buffer.concat(morceaux).toString('utf8'));
}

/** Télécharge vers `fichier`. Refuse si la taille ou l'empreinte (si connue) ne correspondent pas ; le fichier est alors supprimé. */
async function telecharger(adresse, fichier, tailleAttendue, sha256Attendu, modeTest, progression, annule) {
	const res = await ouvrir(adresse, modeTest);
	if (res.statusCode !== 200) { res.resume(); throw new Error(`réponse ${res.statusCode}`); }
	const hash = crypto.createHash('sha256');
	let recu = 0;
	const sortie = fs.createWriteStream(fichier, { flags: 'w', mode: 0o600 });
	try {
		await new Promise((resolve, reject) => {
			res.on('data', m => {
				recu += m.length;
				if (recu > tailleAttendue) { res.destroy(new Error('fichier plus gros que prévu')); return; }
				if (annule && annule()) { res.destroy(new Error('annulé')); return; }
				hash.update(m);
				if (progression) { progression(recu); }
			});
			res.on('error', reject);
			res.on('aborted', () => reject(new Error('connexion coupée')));
			sortie.on('error', reject);
			sortie.on('finish', resolve);
			res.pipe(sortie);
		});
		if (recu !== tailleAttendue) { throw new Error('taille incorrecte'); }
		const empreinte = hash.digest('hex');
		if (sha256Attendu && empreinte !== sha256Attendu) { throw new Error('empreinte incorrecte'); }
	} catch (e) {
		try { sortie.destroy(); } catch { /* ignoré */ }
		try { fs.rmSync(fichier, { force: true }); } catch { /* ignoré */ }
		throw e;
	}
}

module.exports = { lireJson, telecharger, hoteAutorise };
