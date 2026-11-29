// Cody Code - Espace Cody : reconnaissance des langages (par extension ou nom de fichier), couleurs et catégories.
'use strict';

// [nom, couleur, catégorie]  — catégories : code, web, doc, data, config, image, media, archive, font, other
const L = {
	JavaScript: ['#f1e05a', 'code'], TypeScript: ['#3178c6', 'code'], Python: ['#3572a5', 'code'], Java: ['#b07219', 'code'],
	'C': ['#7a7a7a', 'code'], 'C++': ['#f34b7d', 'code'], 'C#': ['#178600', 'code'], Go: ['#00add8', 'code'], Rust: ['#dea584', 'code'],
	PHP: ['#4f5d95', 'code'], Ruby: ['#701516', 'code'], Swift: ['#f05138', 'code'], Kotlin: ['#a97bff', 'code'], Dart: ['#00b4ab', 'code'],
	Lua: ['#000080', 'code'], R: ['#198ce7', 'code'], Perl: ['#0298c3', 'code'], Scala: ['#c22d40', 'code'], Haskell: ['#5e5086', 'code'],
	Elixir: ['#6e4a7e', 'code'], Clojure: ['#db5855', 'code'], 'Objective-C': ['#438eff', 'code'], Shell: ['#89e051', 'code'],
	PowerShell: ['#012456', 'code'], Batch: ['#c1f12e', 'code'], SQL: ['#e38c00', 'code'], Assembly: ['#6e4c13', 'code'],
	Vue: ['#41b883', 'web'], Svelte: ['#ff3e00', 'web'], HTML: ['#e34c26', 'web'], CSS: ['#563d7c', 'web'], SCSS: ['#c6538c', 'web'],
	Less: ['#1d365d', 'web'], JSX: ['#61dafb', 'web'], TSX: ['#2b7489', 'web'],
	Markdown: ['#083fa1', 'doc'], Texte: ['#9aa0a6', 'doc'], PDF: ['#d93025', 'doc'], Word: ['#2b579a', 'doc'], Excel: ['#217346', 'doc'],
	PowerPoint: ['#d24726', 'doc'], LaTeX: ['#3d6117', 'doc'], reStructuredText: ['#141414', 'doc'],
	JSON: ['#a0a0a0', 'data'], CSV: ['#237346', 'data'], XML: ['#0060ac', 'data'], YAML: ['#cb171e', 'config'], TOML: ['#9c4221', 'config'],
	INI: ['#8f8f8f', 'config'], 'Variables d’environnement': ['#ecd53f', 'config'], Dockerfile: ['#384d54', 'config'], Makefile: ['#427819', 'config'],
	'Configuration Git': ['#f14e32', 'config'], 'Fichier de verrouillage': ['#6b6b6b', 'config'], Notebook: ['#da5b0b', 'data'],
	Image: ['#ff7bac', 'image'], SVG: ['#ffb13b', 'image'], Audio: ['#8a6fdf', 'media'], Vidéo: ['#c44dff', 'media'],
	Archive: ['#b0804a', 'archive'], Police: ['#808fa0', 'font'], Binaire: ['#555555', 'other'], Journal: ['#b0b0b0', 'other'], Autre: ['#8b949e', 'other'],
};

const EXT = {
	js: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript', jsx: 'JSX', ts: 'TypeScript', mts: 'TypeScript', cts: 'TypeScript', tsx: 'TSX',
	py: 'Python', pyw: 'Python', java: 'Java', c: 'C', h: 'C', cpp: 'C++', cc: 'C++', cxx: 'C++', hpp: 'C++', hh: 'C++', cs: 'C#',
	go: 'Go', rs: 'Rust', php: 'PHP', rb: 'Ruby', swift: 'Swift', kt: 'Kotlin', kts: 'Kotlin', dart: 'Dart', lua: 'Lua', r: 'R', pl: 'Perl',
	scala: 'Scala', hs: 'Haskell', ex: 'Elixir', exs: 'Elixir', clj: 'Clojure', m: 'Objective-C', mm: 'Objective-C',
	sh: 'Shell', bash: 'Shell', zsh: 'Shell', fish: 'Shell', ps1: 'PowerShell', psm1: 'PowerShell', bat: 'Batch', cmd: 'Batch',
	sql: 'SQL', asm: 'Assembly', s: 'Assembly', vue: 'Vue', svelte: 'Svelte', html: 'HTML', htm: 'HTML', css: 'CSS', scss: 'SCSS', sass: 'SCSS', less: 'Less',
	md: 'Markdown', markdown: 'Markdown', txt: 'Texte', rtf: 'Texte', pdf: 'PDF', doc: 'Word', docx: 'Word', odt: 'Word', xls: 'Excel', xlsx: 'Excel', ods: 'Excel',
	ppt: 'PowerPoint', pptx: 'PowerPoint', odp: 'PowerPoint', tex: 'LaTeX', rst: 'reStructuredText',
	json: 'JSON', jsonc: 'JSON', json5: 'JSON', csv: 'CSV', tsv: 'CSV', xml: 'XML', yml: 'YAML', yaml: 'YAML', toml: 'TOML', ini: 'INI', cfg: 'INI', conf: 'INI',
	env: 'Variables d’environnement', lock: 'Fichier de verrouillage', ipynb: 'Notebook', log: 'Journal',
	png: 'Image', jpg: 'Image', jpeg: 'Image', gif: 'Image', webp: 'Image', bmp: 'Image', ico: 'Image', tiff: 'Image', avif: 'Image', svg: 'SVG',
	mp3: 'Audio', wav: 'Audio', ogg: 'Audio', flac: 'Audio', m4a: 'Audio', aac: 'Audio', mp4: 'Vidéo', mkv: 'Vidéo', avi: 'Vidéo', mov: 'Vidéo', webm: 'Vidéo',
	zip: 'Archive', rar: 'Archive', '7z': 'Archive', tar: 'Archive', gz: 'Archive', tgz: 'Archive', bz2: 'Archive', xz: 'Archive',
	ttf: 'Police', otf: 'Police', woff: 'Police', woff2: 'Police', eot: 'Police', exe: 'Binaire', dll: 'Binaire', so: 'Binaire', bin: 'Binaire', o: 'Binaire', class: 'Binaire', jar: 'Binaire',
};

const NAMES = {
	dockerfile: 'Dockerfile', makefile: 'Makefile', '.gitignore': 'Configuration Git', '.gitattributes': 'Configuration Git', '.gitmodules': 'Configuration Git',
	'.env': 'Variables d’environnement', '.editorconfig': 'INI', 'package-lock.json': 'Fichier de verrouillage', 'yarn.lock': 'Fichier de verrouillage',
	'pnpm-lock.yaml': 'Fichier de verrouillage', 'composer.lock': 'Fichier de verrouillage', license: 'Texte', 'licence': 'Texte', readme: 'Markdown',
};

const CATEGORIES = {
	code: 'Code', web: 'Web', doc: 'Documents', data: 'Données', config: 'Configuration',
	image: 'Images', media: 'Audio et vidéo', archive: 'Archives', font: 'Polices', other: 'Autres',
};

function split(name) {
	const base = String(name || '').split(/[\\/]/).pop();
	const lower = base.toLowerCase();
	const dot = lower.lastIndexOf('.');
	return { base, lower, ext: dot > 0 ? lower.slice(dot + 1) : (dot === 0 ? lower.slice(1) : '') };
}

/** @returns {{lang:string,color:string,cat:string,ext:string}} */
function detect(name) {
	const { lower, ext } = split(name);
	let lang = NAMES[lower];
	if (!lang && lower.startsWith('.env')) { lang = 'Variables d’environnement'; }
	if (!lang && lower.endsWith('.d.ts')) { lang = 'TypeScript'; }
	if (!lang) { lang = EXT[ext]; }
	if (!lang) { lang = 'Autre'; }
	const [color, cat] = L[lang] || L['Autre'];
	return { lang, color, cat: cat || 'other', ext };
}

const catLabel = cat => CATEGORIES[cat] || CATEGORIES.other;
/** Langages « de programmation » au sens de GitHub (pour l'option « code seulement »). */
const isCodeLike = cat => cat === 'code' || cat === 'web';

module.exports = { detect, catLabel, isCodeLike, CATEGORIES, split };
