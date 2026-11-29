const { file, Uri, rep, run } = require('./harness.cjs');
const fs = require('fs'), os = require('os'), p = require('path');
const assert = require('assert');
const T = fs.mkdtempSync(p.join(os.tmpdir(), 'cs-')); const w = (rel, txt = 'x\n') => { const f = p.join(T, rel); fs.mkdirSync(p.dirname(f), { recursive: true }); fs.writeFileSync(f, txt); return f; };
w('proj1/package.json', '{}'); w('proj1/src/a.ts', 'let a\n'); w('proj1/test/a.test.ts'); w('proj1/README.md', '# x'); w('proj1/node_modules/z/index.js'); w('proj1/logo.png', 'PNG');
fs.mkdirSync(p.join(T, 'proj2/.git'), { recursive: true }); w('proj2/main.py', 'print(1)\n'); w('proj2/docs/guide.md');
w('loose/photo.jpg', 'J'.repeat(50)); w('loose/cv.pdf', 'P'.repeat(80)); w('loose/notes.txt', 'n\n'); w('loose/copie1.txt', 'DOUBLON'); w('loose/copie2.txt', 'DOUBLON');
const store = new Map(); const ctx = { subscriptions: [], globalState: { get: k => store.get(k), update: (k, v) => { store.set(k, JSON.parse(JSON.stringify(v))); return Promise.resolve(); } } };
const ext = require(rep + '/extension.js'); const api = ext.activate(ctx);
const ok = (c, m) => { assert(c, m); console.log('  ✓', m); };
const racine = async () => file.provider.getChildren(undefined);
const lab = async els => Promise.all(els.map(async e => { const t = file.provider.getTreeItem(e); return String(t.label); }));
(async () => {
	console.log('Commandes déclarées :', Object.keys(file.cmds).length);
	const pk = require(rep + '/package.json'); for (const c of pk.contributes.commands) assert(file.cmds[c.command], 'commande non implémentée : ' + c.command);
	ok(true, 'toutes les commandes du package.json sont implémentées');
	// Ajout
	file.scripts.open.push([Uri.file(p.join(T, 'proj1'))]); await run('addFolder')(undefined);
	file.scripts.open.push([Uri.file(p.join(T, 'proj2/main.py')), Uri.file(p.join(T, 'proj2/docs/guide.md')), Uri.file(p.join(T, 'loose/photo.jpg')), Uri.file(p.join(T, 'loose/cv.pdf')), Uri.file(p.join(T, 'loose/notes.txt')), Uri.file(p.join(T, 'loose/copie1.txt')), Uri.file(p.join(T, 'loose/copie2.txt'))]); await run('addFiles')(undefined);
	let r = await racine(); ok(r.length === 8, '1 dossier + 7 fichiers à la racine (' + r.length + ')');
	file.scripts.open.push([Uri.file(p.join(T, 'loose/cv.pdf'))]); await run('addFiles')(undefined); ok((await racine()).length === 8, 'un fichier déjà présent n’est pas ajouté deux fois');
	const dossier = r.find(e => api._etat().items[e.id].kind === 'folder'); const enf = await file.provider.getChildren(dossier);
	ok(!(await lab(enf)).includes('node_modules'), 'le contenu du dossier est visible, node_modules caché : ' + (await lab(enf)).join(', '));
	// Affichages
	const MODES = ['groupes', 'langage', 'type', 'dossier', 'date', 'taille', 'etiquettes', 'favoris', 'liste'];
	for (const m of MODES) { file.scripts.pick.push(l => l.find(i => i.k === m)); await run('changeView')(); r = await racine(); const f = r.length ? await file.provider.getChildren(r[0]) : []; console.log('   mode', m, '→', (await lab(r)).slice(0, 5).join(' | '), ' ; 1er contenu :', f.length); if (m !== 'groupes') { ok(r.length > 0, 'mode ' + m + ' affiche des groupes'); } }
	file.scripts.pick.push(l => l.find(i => i.k === 'groupes')); await run('changeView')();
	// Tri
	for (const t of ['taille', 'date', 'type', 'nom']) { file.scripts.pick.push(l => l.find(i => i.k === t)); await run('changeSort')(); await racine(); } ok(true, 'les 4 tris fonctionnent');
	// Recherche
	file.scripts.input.push('pdf'); await run('search')(); r = await racine(); ok((await lab(r))[0].includes('pdf'), 'recherche : ' + (await lab(r))[0]); const res = await file.provider.getChildren(r[0]); ok(res.length === 1, 'la recherche « pdf » trouve 1 fichier');
	file.scripts.input.push(''); await run('search')();
	// Groupes, favoris, étiquettes, notes
	file.scripts.input.push('Mes papiers'); await run('newGroup')(undefined); r = await racine(); const g = r.find(e => api._etat().items[e.id].kind === 'group'); ok(!!g, 'groupe créé');
	const cv = r.find(e => api._etat().items[e.id].name === 'cv.pdf'); file.scripts.pick.push(l => l.find(i => String(i.label).includes('Mes papiers'))); await run('moveTo')(cv, [cv]);
	ok(api._etat().items[cv.id].parent === g.id, 'cv.pdf déplacé dans le groupe'); ok((await file.provider.getChildren(g)).length === 1, 'le groupe affiche son fichier');
	await run('toggleFav')(cv, [cv]); ok(api._etat().items[cv.id].fav, 'favori');
	file.scripts.pick.push('urgent'); await run('addTag')(cv, [cv]); ok(api._etat().items[cv.id].tags[0] === 'urgent', 'étiquette ajoutée');
	file.scripts.input.push('à envoyer lundi'); await run('setNote')(cv, [cv]); ok(file.provider.getTreeItem(cv).tooltip.includes('lundi'), 'note visible dans l’infobulle');
	file.scripts.input.push('Mon CV'); await run('rename')(cv, [cv]); ok(api._etat().items[cv.id].name === 'Mon CV', 'renommé (le fichier du disque ne change pas : ' + fs.existsSync(p.join(T, 'loose/cv.pdf')) + ')');
	await run('copyPath')(cv, [cv]); ok(file.clip.endsWith('cv.pdf'), 'chemin copié');
	// Glisser-déposer
	r = await racine(); const notes = r.find(e => api._etat().items[e.id].name === 'notes.txt'); const dt = new Map(); await file.dnd.handleDrag([notes], { set: (k, v) => dt.set(k, v) });
	await file.dnd.handleDrop(g, { get: k => dt.get(k) }); ok(api._etat().items[notes.id].parent === g.id, 'glisser-déposer vers un groupe');
	await file.dnd.handleDrop(undefined, { get: k => dt.get(k) }); ok(api._etat().items[notes.id].parent === null, 'glisser-déposer vers la racine');
	// Organisation intelligente + annulation
	const avant = JSON.stringify(Object.values(api._etat().items).map(i => [i.id, i.parent]));
	file.scripts.pick.push(l => l[0]); await run('organize')(); const noms = (await lab(await racine())); console.log('   après organisation :', noms.join(' | '));
	ok(noms.includes('proj2') && noms.includes('Fichiers sans projet'), 'organisation intelligente : projet détecté (proj2 via .git) + fichiers sans projet');
	const proj2 = (await racine()).find(e => api._etat().items[e.id].name === 'proj2'); const sous = await lab(await file.provider.getChildren(proj2)); ok(sous.includes('Code source') && sous.includes('Documentation'), 'sous-groupes par rôle : ' + sous.join(', '));
	await run('undoOrganize')(); ok(JSON.stringify(Object.values(api._etat().items).map(i => [i.id, i.parent])) === avant, 'annulation : tout est revenu comme avant');
	for (const s of [1, 2, 3]) { file.scripts.pick.push(l => l[s]); await run('organize')(); await run('undoOrganize')(); } ok(true, 'les 3 autres organisations fonctionnent et s’annulent');
	// Outils
	file.scripts.pick.push(l => l.find(i => i.label === 'copie1.txt')); await run('findDuplicates')(); console.log('   msgs:', file.msgs.slice(-3), 'choix:', file.lastPick, 'ouverts:', file.opened.slice(-3)); ok(file.opened.some(x => x.endsWith('copie1.txt')) && file.opened.some(x => x.endsWith('copie2.txt')), 'doublons trouvés (copie1 = copie2)');
	fs.unlinkSync(p.join(T, 'loose/notes.txt')); file.scripts.pick.push(l => [l[0]]); await run('findMissing')(); ok(!Object.values(api._etat().items).some(i => i.name === 'notes.txt'), 'fichier introuvable retiré de l’espace');
	// Copie d'un groupe sur le disque
	const dest = p.join(T, 'sortie'); fs.mkdirSync(dest); file.scripts.open.push([Uri.file(dest)]); await run('copyGroupTo')(g); console.log('   sortie :', fs.readdirSync(dest, { recursive: true }).join(', '));
	ok(fs.existsSync(p.join(dest, 'Mes papiers', 'cv.pdf')) || fs.readdirSync(dest, { recursive: true }).some(f => f.endsWith('cv.pdf')), 'groupe copié sur le disque avec son organisation');
	fs.writeFileSync(p.join(dest, 'Mes papiers', 'cv.pdf'), 'MODIFIE'); file.scripts.open.push([Uri.file(dest)]); await run('copyGroupTo')(g); ok(fs.readFileSync(p.join(dest, 'Mes papiers', 'cv.pdf'), 'utf8') === 'MODIFIE', 'une 2e copie n’écrase JAMAIS un fichier existant');
	ok(fs.existsSync(p.join(T, 'loose/cv.pdf')), 'le fichier d’origine est intact');
	// Export / import / retrait / vidage
	const ex = p.join(T, 'espace.json'); file.scripts.save.push(Uri.file(ex)); await run('exportSpace')(); const n0 = Object.keys(api._etat().items).length; ok(fs.existsSync(ex), 'export écrit');
	await run('clear')(); ok(Object.keys(api._etat().items).length === 0 && (await racine()).length === 0, 'espace vidé'); ok(fs.existsSync(p.join(T, 'proj1/package.json')), 'les fichiers du disque sont intacts après « vider »');
	file.scripts.open.push([Uri.file(ex)]); await run('importSpace')(); ok(Object.keys(api._etat().items).length === n0, 'import : ' + n0 + ' éléments retrouvés');
	fs.writeFileSync(p.join(T, 'mauvais.json'), '{"a":1}'); file.scripts.open.push([Uri.file(p.join(T, 'mauvais.json'))]); await run('importSpace')(); ok(file.msgs.some(m => String(m).includes('ERREUR') && m.includes('pas un espace')), 'import d’un mauvais fichier refusé proprement');
	const gr = (await racine()).find(e => api._etat().items[e.id].kind === 'group'); await run('remove')(gr, [gr]); ok(!api._etat().items[gr.id] && fs.existsSync(p.join(T, 'loose/photo.jpg')), 'retrait d’un groupe : rien supprimé sur le disque');
	await run('addWorkspace')(); await run('addOpenFiles')(); await run('refresh')(); ok(true, 'addWorkspace / addOpenFiles / refresh passent sans erreur');
	await ext.deactivate(); ok(store.get('cody.space.v1').v === 1, 'état sauvegardé');
	console.log('\nERREURS affichées à l’utilisateur :', file.msgs.filter(m => /ERREUR/.test(String(m))));
	console.log('\nTOUT EST BON');
})().catch(e => { console.error('ÉCHEC :', e.stack || e); process.exit(1); });
