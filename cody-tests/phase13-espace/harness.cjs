// Faux « vscode » minimal + vrais fichiers dans un dossier temporaire : exerce toutes les commandes de l'Espace Cody.
const Module = require('module'), fs = require('fs'), os = require('os'), pathm = require('path');
const rep = require('path').resolve(__dirname, '../../extensions/cody-space');
class Uri {
	constructor(path, scheme = 'file') { this.path = path; this.scheme = scheme; }
	static parse(s) { if (s.startsWith('data:')) return new Uri(s, 'data'); const m = /^([a-z][a-z0-9+.-]*):\/\/([^/]*)(\/[^?#]*)?/i.exec(s); if (!m) throw new Error('uri invalide ' + s); return new Uri(decodeURIComponent(m[3] || '/'), m[1]); }
	static file(p) { return new Uri(p.replace(/\\/g, '/')); }
	static joinPath(u, ...segs) { const parts = (u.path + '/' + segs.join('/')).split('/'); const out = []; for (const p of parts) { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); } return new Uri('/' + out.join('/'), u.scheme); }
	with(o) { return new Uri(o.path ?? this.path, this.scheme); }
	get fsPath() { return this.path; }
	toString() { return this.scheme + '://' + this.path.split('/').map(encodeURIComponent).join('/'); }
}
const types = { File: 1, Directory: 2, SymbolicLink: 64 };
const fsv = {
	stat: async u => { const st = fs.lstatSync(u.path); return { type: st.isDirectory() ? 2 : st.isSymbolicLink() ? 64 : 1, size: st.size, mtime: st.mtimeMs }; },
	readDirectory: async u => fs.readdirSync(u.path, { withFileTypes: true }).map(d => [d.name, d.isDirectory() ? 2 : d.isSymbolicLink() ? 64 : 1]),
	readFile: async u => fs.readFileSync(u.path), writeFile: async (u, b) => fs.writeFileSync(u.path, b),
	createDirectory: async u => fs.mkdirSync(u.path, { recursive: true }),
	copy: async (a, b, o) => { if (!o.overwrite && fs.existsSync(b.path)) throw new Error('existe'); fs.copyFileSync(a.path, b.path); },
};
const file = { cmds: {}, files: [], scripts: { open: [], input: [], pick: [], save: [], modal: [] }, msgs: [], opened: [] };
class TreeItem { constructor(l, c = 0) { if (typeof l === 'object') { this.resourceUri = l; this.label = l.path.split('/').pop(); } else { this.label = l; } this.collapsibleState = c; } }
class EventEmitter { constructor() { this.l = []; this.event = f => { this.l.push(f); return { dispose() { } }; }; } fire(x) { this.l.forEach(f => f(x)); } }
const faux = {
	Uri, TreeItem, EventEmitter, ThemeIcon: class { constructor(id) { this.id = id; } }, TreeItemCollapsibleState: { None: 0, Collapsed: 1, Expanded: 2 },
	DataTransferItem: class { constructor(v) { this.v = v; } asString() { return Promise.resolve(this.v); } }, ProgressLocation: { Notification: 15 }, ViewColumn: { Active: -1 }, FileType: types,
	window: {
		createTreeView: (id, o) => { file.provider = o.treeDataProvider; file.dnd = o.dragAndDropController; file.view = { selection: [], dispose() { } }; return file.view; },
		showOpenDialog: async () => file.scripts.open.shift(), showSaveDialog: async () => file.scripts.save.shift(),
		showInputBox: async o => { const v = file.scripts.input.shift(); if (v && o.validateInput && typeof v === 'string' && o.validateInput(v)) throw new Error('validation refusée'); return v; },
		showQuickPick: async (items, o) => { const f = file.scripts.pick.shift(); const l = Array.isArray(items) ? items : await items; file.lastPick = l.map(i => i.label ?? i); return typeof f === 'function' ? f(l) : l[f]; },
		createQuickPick: () => { const q = { items: [], selectedItems: [], _a: [], _h: [], onDidChangeValue() { }, onDidAccept(f) { q._a.push(f); }, onDidHide(f) { q._h.push(f); }, show() { q.selectedItems = [{ label: file.scripts.pick.shift() }]; q._a.forEach(f => f()); }, hide() { q._h.forEach(f => f()); }, dispose() { } }; return q; },
		showInformationMessage: async (m, ...r) => { file.msgs.push(m); const o = r.find(x => typeof x === 'object' && x); const b = r.filter(x => typeof x === 'string'); return o && b.length ? (file.scripts.modal.shift() ?? b[0]) : undefined; },
		showWarningMessage: async (m, ...r) => { file.msgs.push('⚠ ' + m); const b = r.filter(x => typeof x === 'string'); return b.length ? (file.scripts.modal.shift() ?? b[0]) : undefined; },
		showErrorMessage: async m => { file.msgs.push('ERREUR ' + m); }, setStatusBarMessage: m => { file.msgs.push(m); },
		withProgress: async (o, fn) => fn({ report() { } }, { isCancellationRequested: false }), tabGroups: { all: [{ tabs: [{ input: { uri: Uri.file('/tmp/ouvert.txt') } }] }] },
		showTextDocument: async u => { file.opened.push(u.path); }, createWebviewPanel: () => { throw new Error('non testé ici'); },
	},
	workspace: { fs: fsv, getConfiguration: () => ({ get: (k, d) => d }), workspaceFolders: [], getWorkspaceFolder: () => undefined },
	commands: { registerCommand: (id, fn) => { file.cmds[id] = fn; return { dispose() { } }; }, executeCommand: async (id, ...a) => { file.opened.push(id + ' ' + (a[0] && a[0].path)); } },
	env: { clipboard: { writeText: async t => { file.clip = t; } } },
};
const orig = Module._load; Module._load = function (r, ...a) { return r === 'vscode' ? faux : orig.call(this, r, ...a); };
module.exports = { file, Uri, rep, run: id => file.cmds['cody.space.' + id] };
