// Cody Code - mise à jour : choix de la version à proposer (logique pure, testée sans réseau).
'use strict';

const NOM_WINDOWS = 'CodyCodeSetup.exe';
// Adresses de téléchargement acceptées : uniquement les versions publiées sur le dépôt de Cody Code
const ADRESSE_OFFICIELLE = /^https:\/\/github\.com\/cheikhb448\/cody-code\/releases\/download\/[\w.\-]{1,60}\/CodyCodeSetup\.exe$/;
const ADRESSE_TEST = /^http:\/\/127\.0\.0\.1:\d{1,5}\/[\w.\-\/]{1,100}$/;
const ETIQUETTE = /^[\w.\-]{1,60}$/;

const memeCommit = (a, b) => {
	const x = String(a || '').toLowerCase(), y = String(b || '').toLowerCase();
	return /^[0-9a-f]{7,40}$/.test(x) && /^[0-9a-f]{7,40}$/.test(y) && (x.startsWith(y) || y.startsWith(x));
};

/** Renvoie l'installateur Windows d'une version si son adresse, sa taille et son empreinte sont plausibles, sinon null. */
function installateurWindows(release, modeTest) {
	const a = Array.isArray(release.assets) ? release.assets.find(x => x && x.name === NOM_WINDOWS) : undefined;
	if (!a || typeof a.browser_download_url !== 'string') { return null; }
	const adresseOk = ADRESSE_OFFICIELLE.test(a.browser_download_url) || (modeTest && ADRESSE_TEST.test(a.browser_download_url));
	if (!adresseOk) { return null; }
	if (!Number.isSafeInteger(a.size) || a.size < 1_000_000 || a.size > 1_500_000_000) { return null; }
	// L'empreinte (sha256) publiée par GitHub est obligatoire : sans elle on ne peut pas vérifier le fichier, donc on ne l'installe pas tout seul
	const m = /^sha256:([0-9a-f]{64})$/i.exec(String(a.digest || ''));
	if (!m && !modeTest) { return null; }
	if (a.digest && !m) { return null; }
	const sha256 = m ? m[1].toLowerCase() : null;
	return { url: a.browser_download_url, taille: a.size, sha256 };
}

/**
 * releases : réponse de l'API GitHub (liste). commitInstalle : commit de CETTE version de Cody Code.
 * On ne propose que les versions « validées » (non marquées « pré-version ») publiées APRÈS la version installée.
 */
function choisirMiseAJour(releases, commitInstalle, plateforme, modeTest) {
	if (!Array.isArray(releases) || !commitInstalle) { return { etat: 'inconnu' }; }
	const valides = releases.filter(r => r && typeof r === 'object' && !r.draft && typeof r.tag_name === 'string' && ETIQUETTE.test(r.tag_name) && Number.isFinite(Date.parse(r.created_at)));
	const mienne = valides.find(r => memeCommit(r.target_commitish, commitInstalle));
	if (!mienne) { return { etat: 'inconnu' }; }
	const depuis = Date.parse(mienne.created_at);
	const candidates = valides
		.filter(r => r.prerelease === false && Date.parse(r.created_at) > depuis)
		.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
	for (const r of candidates) {
		if (plateforme === 'win32') {
			const inst = installateurWindows(r, modeTest);
			if (inst) { return { etat: 'disponible', actuelle: mienne.tag_name, version: r.tag_name, installateur: inst, page: pageDe(r) }; }
		} else {
			return { etat: 'disponible', actuelle: mienne.tag_name, version: r.tag_name, installateur: null, page: pageDe(r) };
		}
	}
	return { etat: 'a-jour', actuelle: mienne.tag_name };
}

function pageDe(release) {
	return typeof release.html_url === 'string' && release.html_url.startsWith('https://github.com/cheikhb448/cody-code/releases') ? release.html_url : 'https://github.com/cheikhb448/cody-code/releases';
}

module.exports = { choisirMiseAJour, installateurWindows, memeCommit, NOM_WINDOWS };
