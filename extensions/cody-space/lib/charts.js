// Cody Code - Espace Cody : graphiques en SVG pur (aucune bibliothèque, aucun accès réseau).
// Tout texte venant des fichiers est échappé avant d'entrer dans le SVG / HTML.
'use strict';

const esc = s => String(s).replace(/[&<>"'`]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;', '`': '&#96;' }[c]));
// Une couleur n'est acceptée que si elle a la forme #rgb ou #rrggbb
const col = c => (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(c) ? c : '#8b949e');

const TYPES = {
	anneau: 'Anneau (courbe circulaire)',
	camembert: 'Camembert',
	empilee: 'Barre empilée (comme GitHub)',
	barres: 'Barres horizontales',
	blocs: 'Blocs proportionnels (treemap)',
	radar: 'Radar',
};
const METRIQUES = { fichiers: 'Nombre de fichiers', taille: 'Taille sur le disque', lignes: 'Lignes de texte' };

function formatTaille(o) {
	if (o < 1024) { return `${o} o`; }
	const u = ['Ko', 'Mo', 'Go', 'To']; let v = o / 1024, i = 0;
	while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
	return `${v >= 100 ? v.toFixed(0) : v.toFixed(1).replace('.0', '')} ${u[i]}`.replace('.', ',');
}
function formatValeur(v, metrique) { return metrique === 'taille' ? formatTaille(v) : new Intl.NumberFormat('fr-FR').format(v); }
const pct = (v, total) => (total ? (v * 100 / total) : 0);
const fmtPct = p => (p > 0 && p < 0.1 ? '< 0,1 %' : `${p.toFixed(1).replace('.', ',')} %`);

/** Garde les `max` plus grosses tranches et regroupe le reste dans « Autres ». */
function preparer(tranches, max = 10) {
	const bonnes = tranches.filter(t => t.valeur > 0).sort((a, b) => b.valeur - a.valeur);
	if (bonnes.length <= max) { return bonnes; }
	const tete = bonnes.slice(0, max - 1);
	const reste = bonnes.slice(max - 1);
	tete.push({ label: `Autres (${reste.length})`, valeur: reste.reduce((n, t) => n + t.valeur, 0), couleur: '#6e7681' });
	return tete;
}

const polaire = (cx, cy, r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
function arc(cx, cy, rExt, rInt, a0, a1) {
	if (a1 - a0 >= Math.PI * 2 - 1e-6) { // un seul morceau : cercle complet
		const e = `M${cx - rExt},${cy}a${rExt},${rExt} 0 1,0 ${rExt * 2},0a${rExt},${rExt} 0 1,0 ${-rExt * 2},0`;
		return rInt > 0 ? e + `M${cx - rInt},${cy}a${rInt},${rInt} 0 1,1 ${rInt * 2},0a${rInt},${rInt} 0 1,1 ${-rInt * 2},0` : e;
	}
	const [x0, y0] = polaire(cx, cy, rExt, a0), [x1, y1] = polaire(cx, cy, rExt, a1);
	const grand = a1 - a0 > Math.PI ? 1 : 0;
	if (rInt <= 0) { return `M${cx},${cy}L${x0.toFixed(2)},${y0.toFixed(2)}A${rExt},${rExt} 0 ${grand} 1 ${x1.toFixed(2)},${y1.toFixed(2)}Z`; }
	const [x2, y2] = polaire(cx, cy, rInt, a1), [x3, y3] = polaire(cx, cy, rInt, a0);
	return `M${x0.toFixed(2)},${y0.toFixed(2)}A${rExt},${rExt} 0 ${grand} 1 ${x1.toFixed(2)},${y1.toFixed(2)}L${x2.toFixed(2)},${y2.toFixed(2)}A${rInt},${rInt} 0 ${grand} 0 ${x3.toFixed(2)},${y3.toFixed(2)}Z`;
}

function titre(t, total, metrique) { return `<title>${esc(t.label)} : ${esc(formatValeur(t.valeur, metrique))} (${fmtPct(pct(t.valeur, total))})</title>`; }

function circulaire(tr, total, metrique, creux, centre) {
	const W = 360, cx = 180, cy = 180, rE = 160, rI = creux ? 98 : 0;
	let a = -Math.PI / 2;
	const parts = tr.map(t => {
		const a1 = a + (t.valeur / total) * Math.PI * 2;
		const d = arc(cx, cy, rE, rI, a, a1); a = a1;
		return `<path d="${d}" fill="${col(t.couleur)}" fill-rule="evenodd" stroke="var(--fond)" stroke-width="2">${titre(t, total, metrique)}</path>`;
	}).join('');
	const texte = creux ? `<text x="${cx}" y="${cy - 4}" text-anchor="middle" class="centre-grand">${esc(centre.grand)}</text><text x="${cx}" y="${cy + 22}" text-anchor="middle" class="centre-petit">${esc(centre.petit)}</text>` : '';
	return `<svg viewBox="0 0 ${W} ${W}" role="img" aria-label="${esc(centre.petit)}">${parts}${texte}</svg>`;
}

function empilee(tr, total, metrique) {
	const W = 720, H = 56; let x = 0;
	const parts = tr.map(t => {
		const w = (t.valeur / total) * W; const r = `<rect x="${x.toFixed(2)}" y="0" width="${Math.max(w, 0.5).toFixed(2)}" height="${H}" fill="${col(t.couleur)}">${titre(t, total, metrique)}</rect>`; x += w; return r;
	}).join('');
	return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="bande" role="img"><clipPath id="arrondi"><rect width="${W}" height="${H}" rx="12"/></clipPath><g clip-path="url(#arrondi)">${parts}</g></svg>`;
}

function barres(tr, total, metrique) {
	const L = 150, W = 720, h = 30, ecart = 10, H = tr.length * (h + ecart);
	const max = tr[0].valeur;
	const lignes = tr.map((t, i) => {
		const y = i * (h + ecart); const w = Math.max(2, ((W - L - 110) * t.valeur) / max);
		return `<text x="${L - 10}" y="${y + h / 2 + 5}" text-anchor="end" class="etiq">${esc(t.label.length > 20 ? t.label.slice(0, 19) + '…' : t.label)}</text>` +
			`<rect x="${L}" y="${y}" width="${w.toFixed(2)}" height="${h}" rx="6" fill="${col(t.couleur)}">${titre(t, total, metrique)}</rect>` +
			`<text x="${(L + w + 8).toFixed(2)}" y="${y + h / 2 + 5}" class="etiq">${esc(fmtPct(pct(t.valeur, total)))}</text>`;
	}).join('');
	return `<svg viewBox="0 0 ${W} ${H}" role="img">${lignes}</svg>`;
}

// Treemap : on coupe le rectangle en bandes proportionnelles (plus gros d'abord)
function blocs(tr, total, metrique) {
	const W = 720, H = 400; const rects = [];
	(function couper(liste, x, y, w, h) {
		if (!liste.length) { return; }
		if (liste.length === 1) { rects.push({ t: liste[0], x, y, w, h }); return; }
		const somme = liste.reduce((n, t) => n + t.valeur, 0);
		let acc = 0, i = 0;
		while (i < liste.length - 1 && acc + liste[i].valeur <= somme / 2) { acc += liste[i].valeur; i++; }
		if (i === 0) { acc = liste[0].valeur; i = 1; }
		const part = acc / somme;
		if (w >= h) { couper(liste.slice(0, i), x, y, w * part, h); couper(liste.slice(i), x + w * part, y, w * (1 - part), h); }
		else { couper(liste.slice(0, i), x, y, w, h * part); couper(liste.slice(i), x, y + h * part, w, h * (1 - part)); }
	})(tr, 0, 0, W, H);
	const parts = rects.map(r => {
		const lisible = r.w > 70 && r.h > 34;
		return `<g><rect x="${r.x.toFixed(2)}" y="${r.y.toFixed(2)}" width="${r.w.toFixed(2)}" height="${r.h.toFixed(2)}" fill="${col(r.t.couleur)}" stroke="var(--fond)" stroke-width="3" rx="6">${titre(r.t, total, metrique)}</rect>` +
			(lisible ? `<text x="${(r.x + 10).toFixed(2)}" y="${(r.y + 22).toFixed(2)}" class="bloc-texte">${esc(r.t.label.length > Math.floor(r.w / 9) ? r.t.label.slice(0, Math.max(3, Math.floor(r.w / 9) - 1)) + '…' : r.t.label)}</text>` : '') + '</g>';
	}).join('');
	return { svg: `<svg viewBox="0 0 ${W} ${H}" role="img">${parts}</svg>`, rects };
}

function radar(tr, total, metrique) {
	const n = Math.max(tr.length, 3), cx = 190, cy = 190, R = 130; const max = tr[0].valeur;
	const pt = (i, r) => polaire(cx, cy, r, -Math.PI / 2 + (i * 2 * Math.PI) / n);
	let grille = '';
	for (const k of [0.25, 0.5, 0.75, 1]) { grille += `<polygon points="${Array.from({ length: n }, (_, i) => pt(i, R * k).map(v => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="var(--trait)"/>`; }
	let axes = '', etiq = '';
	for (let i = 0; i < n; i++) { const [x, y] = pt(i, R); axes += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--trait)"/>`; }
	tr.forEach((t, i) => { const [x, y] = pt(i, R + 16); etiq += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" class="etiq">${esc(t.label.length > 12 ? t.label.slice(0, 11) + '…' : t.label)}</text>`; });
	const pts = tr.map((t, i) => pt(i, R * Math.sqrt(t.valeur / max)).map(v => v.toFixed(1)).join(',')).join(' ');
	const dots = tr.map((t, i) => { const [x, y] = pt(i, R * Math.sqrt(t.valeur / max)); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" fill="${col(t.couleur)}" stroke="var(--fond)" stroke-width="2">${titre(t, total, metrique)}</circle>`; }).join('');
	return `<svg viewBox="0 0 380 380" role="img">${grille}${axes}<polygon points="${pts}" fill="var(--accent)" fill-opacity="0.22" stroke="var(--accent)" stroke-width="2"/>${dots}${etiq}</svg>`;
}

/**
 * @param type  anneau | camembert | empilee | barres | blocs | radar
 * @param tranches [{label, valeur, couleur}]
 * @returns {{svg:string, legende:string, total:number}}
 */
function dessiner(type, tranches, metrique = 'fichiers', max = 10) {
	const tr = preparer(tranches, type === 'radar' ? Math.min(max, 8) : max);
	const total = tr.reduce((n, t) => n + t.valeur, 0);
	if (!tr.length || total <= 0) { return { svg: '', legende: '', total: 0 }; }
	const centre = { grand: formatValeur(total, metrique), petit: metrique === 'taille' ? 'au total' : metrique === 'lignes' ? 'lignes' : 'fichiers' };
	let svg;
	if (type === 'camembert') { svg = circulaire(tr, total, metrique, false, centre); }
	else if (type === 'empilee') { svg = empilee(tr, total, metrique); }
	else if (type === 'barres') { svg = barres(tr, total, metrique); }
	else if (type === 'blocs') { svg = blocs(tr, total, metrique).svg; }
	else if (type === 'radar') { svg = radar(tr, total, metrique); }
	else { svg = circulaire(tr, total, metrique, true, centre); }
	const legende = tr.map(t => `<li><span class="pastille" data-c="${col(t.couleur)}"></span><span class="nom">${esc(t.label)}</span><span class="val">${esc(formatValeur(t.valeur, metrique))}</span><span class="pct">${esc(fmtPct(pct(t.valeur, total)))}</span></li>`).join('');
	return { svg, legende, total };
}

module.exports = { dessiner, preparer, esc, col, formatTaille, formatValeur, fmtPct, TYPES, METRIQUES, blocs, arc };
