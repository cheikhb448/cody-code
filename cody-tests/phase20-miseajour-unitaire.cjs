// Test Phase 20 (sans réseau) : choix de la version à proposer pour la mise à jour en un clic.
const assert = require('node:assert/strict');
const { choisirMiseAJour, memeCommit } = require('../extensions/cody-update/lib/choisir');
const { hoteAutorise } = require('../extensions/cody-update/lib/reseau');

let ok = 0, ko = 0;
const lignes = [];
const t = (nom, f) => { try { f(); ok++; lignes.push('OK ' + nom); } catch (e) { ko++; lignes.push('ÉCHEC ' + nom + ' : ' + String(e.message).split('\n')[0]); } };

const SHA = 'a'.repeat(64);
const asset = (tag, extra = {}) => ({ name: 'CodyCodeSetup.exe', size: 150_000_000, digest: 'sha256:' + SHA, browser_download_url: `https://github.com/cheikhb448/cody-code/releases/download/${tag}/CodyCodeSetup.exe`, ...extra });
const rel = (tag, commit, jour, pre, assets) => ({ tag_name: tag, target_commitish: commit, created_at: `2026-12-${jour}T10:00:00Z`, prerelease: pre, draft: false, html_url: `https://github.com/cheikhb448/cody-code/releases/tag/${tag}`, assets: assets ?? [asset(tag)] });
const C1 = '1111111111111111111111111111111111111111', C2 = '2222222222222222222222222222222222222222', C3 = '3333333333333333333333333333333333333333';

t('à jour : aucune version validée plus récente', () => {
	const r = choisirMiseAJour([rel('test-43', C1, '12', true)], C1, 'win32');
	assert.equal(r.etat, 'a-jour');
});
t('une version de test (pré-version) plus récente n\'est PAS proposée', () => {
	const r = choisirMiseAJour([rel('test-44', C2, '13', true), rel('test-43', C1, '12', true)], C1, 'win32');
	assert.equal(r.etat, 'a-jour');
});
t('une version validée plus récente est proposée', () => {
	const r = choisirMiseAJour([rel('test-44', C2, '13', false), rel('test-43', C1, '12', true)], C1, 'win32');
	assert.equal(r.etat, 'disponible'); assert.equal(r.version, 'test-44'); assert.equal(r.actuelle, 'test-43');
	assert.equal(r.installateur.sha256, SHA);
});
t('la plus récente des validées est choisie', () => {
	const r = choisirMiseAJour([rel('test-45', C3, '14', false), rel('test-44', C2, '13', false), rel('test-43', C1, '12', true)], C1, 'win32');
	assert.equal(r.version, 'test-45');
});
t('une version validée plus ANCIENNE n\'est pas proposée (pas de retour en arrière)', () => {
	const r = choisirMiseAJour([rel('test-44', C2, '13', true), rel('test-40', '9'.repeat(40), '10', false)], C2, 'win32');
	assert.equal(r.etat, 'a-jour');
});
t('commit inconnu (version de développement) : on ne propose rien', () => {
	assert.equal(choisirMiseAJour([rel('test-44', C2, '13', false)], C3, 'win32').etat, 'inconnu');
	assert.equal(choisirMiseAJour([rel('test-44', C2, '13', false)], undefined, 'win32').etat, 'inconnu');
});
t('réponse illisible : rien de proposé, pas de plantage', () => {
	for (const x of [null, {}, 'x', [null, 5, 'a'], [{ tag_name: 3 }]]) { assert.equal(choisirMiseAJour(x, C1, 'win32').etat, 'inconnu'); }
});
t('brouillons ignorés', () => {
	const brouillon = { ...rel('test-44', C2, '13', false), draft: true };
	assert.equal(choisirMiseAJour([brouillon, rel('test-43', C1, '12', true)], C1, 'win32').etat, 'a-jour');
});
t('adresse de téléchargement d\'un autre site : refusée', () => {
	for (const url of ['https://evil.example/CodyCodeSetup.exe', 'http://github.com/cheikhb448/cody-code/releases/download/t/CodyCodeSetup.exe', 'https://github.com/autre/cody-code/releases/download/t/CodyCodeSetup.exe', 'https://github.com.evil.example/cheikhb448/cody-code/releases/download/t/CodyCodeSetup.exe', 'https://github.com/cheikhb448/cody-code/releases/download/t/../../x.exe']) {
		const r = choisirMiseAJour([rel('test-44', C2, '13', false, [asset('t', { browser_download_url: url })]), rel('test-43', C1, '12', true)], C1, 'win32');
		assert.equal(r.etat, 'a-jour', url);
	}
});
t('sans empreinte, taille absurde ou mauvais nom : refusé', () => {
	for (const extra of [{ digest: null }, { digest: 'sha256:zz' }, { digest: 'md5:' + 'a'.repeat(32) }, { size: 10 }, { size: 9e12 }, { size: 'gros' }, { name: 'autre.exe' }]) {
		const r = choisirMiseAJour([rel('test-44', C2, '13', false, [asset('test-44', extra)]), rel('test-43', C1, '12', true)], C1, 'win32');
		assert.equal(r.etat, 'a-jour', JSON.stringify(extra));
	}
});
t('étiquette piégée : refusée', () => {
	const r = choisirMiseAJour([rel('x";calc;"', C2, '13', false), rel('test-43', C1, '12', true)], C1, 'win32');
	assert.equal(r.etat, 'a-jour');
});
t('Linux : proposée sans installation automatique', () => {
	const r = choisirMiseAJour([rel('test-44', C2, '13', false, []), rel('test-43', C1, '12', true)], C1, 'linux');
	assert.equal(r.etat, 'disponible'); assert.equal(r.installateur, null);
	assert.ok(r.page.startsWith('https://github.com/cheikhb448/cody-code/releases'));
});
t('commits : comparaison courte/longue', () => {
	assert.ok(memeCommit('fb99ada1', 'fb99ada1d69264e35d405ebd5d657dc1030104d3'));
	assert.ok(!memeCommit('fb99ada1', 'ae0f5840'));
	assert.ok(!memeCommit('', 'ae0f5840') && !memeCommit('zzzzzzzz', 'zzzzzzzz'));
});
t('réseau : seuls GitHub (https) et, en test, 127.0.0.1 sont autorisés', () => {
	const u = s => new URL(s);
	assert.ok(hoteAutorise(u('https://api.github.com/repos/x'), false));
	assert.ok(hoteAutorise(u('https://objects.githubusercontent.com/x'), false));
	assert.ok(!hoteAutorise(u('https://evil.example/'), false));
	assert.ok(!hoteAutorise(u('https://githubusercontent.com.evil.example/'), false));
	assert.ok(!hoteAutorise(u('http://api.github.com/'), false));
	assert.ok(!hoteAutorise(u('http://127.0.0.1:1/'), false));
	assert.ok(hoteAutorise(u('http://127.0.0.1:1/'), true));
	assert.ok(!hoteAutorise(u('http://localhost:1/'), true));
});


// ---- Téléchargement : empreinte, taille, redirections ----
const http = require('node:http'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { telecharger } = require('../extensions/cody-update/lib/reseau');
(async () => {
	const contenu = crypto.randomBytes(300_000);
	const sha = crypto.createHash('sha256').update(contenu).digest('hex');
	const serveur = http.createServer((req, res) => {
		if (req.url === '/bon') { res.writeHead(200); return res.end(contenu); }
		if (req.url === '/modifie') { const c = Buffer.from(contenu); c[10] ^= 1; res.writeHead(200); return res.end(c); }
		if (req.url === '/court') { res.writeHead(200); return res.end(contenu.subarray(0, 1000)); }
		if (req.url === '/long') { res.writeHead(200); return res.end(Buffer.concat([contenu, Buffer.alloc(5000)])); }
		if (req.url === '/ailleurs') { res.writeHead(302, { Location: 'https://evil.example/x.exe' }); return res.end(); }
		if (req.url === '/404') { res.writeHead(404); return res.end(); }
		res.writeHead(500); res.end();
	});
	await new Promise(r => serveur.listen(0, '127.0.0.1', r));
	const base = `http://127.0.0.1:${serveur.address().port}`;
	const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'cody-p20-'));
	const f = path.join(dossier, 'x.exe');
	const essai = async (nom, chemin, taille, empreinte, attendu) => {
		let erreur = null;
		try { await telecharger(base + chemin, f, taille, empreinte, true); } catch (e) { erreur = e.message; }
		const present = fs.existsSync(f);
		try { fs.rmSync(f, { force: true }); } catch { /* */ }
		if (attendu === 'ok') { t(nom, () => { assert.equal(erreur, null); }); }
		else { t(nom, () => { assert.ok(erreur, 'aurait dû être refusé'); assert.ok(!present, 'le fichier refusé doit être supprimé'); }); }
	};
	await essai('téléchargement correct accepté', '/bon', contenu.length, sha, 'ok');
	await essai('fichier modifié (empreinte différente) : refusé et supprimé', '/modifie', contenu.length, sha, 'non');
	await essai('fichier trop court : refusé et supprimé', '/court', contenu.length, sha, 'non');
	await essai('fichier plus gros que prévu : refusé et supprimé', '/long', contenu.length, sha, 'non');
	await essai('redirection vers un autre site : refusée', '/ailleurs', contenu.length, sha, 'non');
	await essai('erreur 404 : refusée', '/404', contenu.length, sha, 'non');
	serveur.close(); fs.rmSync(dossier, { recursive: true, force: true });
	console.log(lignes.join('\n'));
	console.log(`::${ko ? 'error' : 'notice'} title=Test phase 20 mise à jour (logique)::${lignes.join('%0A')}`);
	process.exit(ko ? 1 : 0);
})();
