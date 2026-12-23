// Cody Code - mise à jour en un clic.
// Cherche sur GitHub une version « validée » plus récente que celle-ci, la télécharge (taille et empreinte vérifiées),
// puis l'installe PAR-DESSUS l'ancienne : réglages, extensions et projets sont conservés. Rien ne se fait sans clic.
'use strict';
const vscode = require('vscode');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFile } = require('child_process');
const { choisirMiseAJour } = require('./lib/choisir');
const { lireJson, telecharger } = require('./lib/reseau');

const API_OFFICIELLE = 'https://api.github.com/repos/cheikhb448/cody-code/releases?per_page=30';
// Pour les tests automatiques uniquement : une adresse vers CET ordinateur (127.0.0.1) peut remplacer l'adresse de GitHub
const adresseTest = /^http:\/\/127\.0\.0\.1:\d{1,5}\//.test(process.env.CODY_UPDATE_URL_TEST || '') ? process.env.CODY_UPDATE_URL_TEST : '';
const MODE_TEST = !!adresseTest;
const INTERVALLE = 20 * 3600 * 1000;
const CLE_DERNIERE = 'cody.update.lastCheck';
let occupe = false;

const lireCommit = () => {
	try { return JSON.parse(fs.readFileSync(path.join(vscode.env.appRoot, 'product.json'), 'utf8')).commit; } catch { return undefined; }
};

async function chercher() {
	const releases = await lireJson(adresseTest || API_OFFICIELLE, MODE_TEST);
	return choisirMiseAJour(releases, lireCommit(), process.platform, MODE_TEST);
}

async function verifier(manuel, contexte) {
	if (occupe) { return; }
	occupe = true;
	try {
		let r;
		try {
			r = await chercher();
		} catch {
			if (manuel) { vscode.window.showWarningMessage('Impossible de vérifier les mises à jour pour le moment (pas de connexion à GitHub ?). Réessaie plus tard.'); }
			return;
		}
		if (r.etat === 'inconnu') {
			if (manuel) { vscode.window.showInformationMessage('Cette copie de Cody Code ne peut pas se comparer aux versions publiées (version de développement). Télécharge la dernière version sur la page des versions.'); }
			return;
		}
		if (r.etat === 'a-jour') {
			if (manuel) { vscode.window.showInformationMessage(`Cody Code est à jour (version ${r.actuelle}).`); }
			return;
		}
		await proposer(r, contexte);
	} finally {
		occupe = false;
	}
}

async function proposer(r, contexte) {
	if (!r.installateur) {
		// Linux / autre : pas d'installation automatique, on ouvre la page de téléchargement
		const c = await vscode.window.showInformationMessage(`Une nouvelle version de Cody Code est disponible : ${r.version} (la tienne : ${r.actuelle}).`, 'Ouvrir la page de téléchargement', 'Plus tard');
		if (c === 'Ouvrir la page de téléchargement') { await vscode.env.openExternal(vscode.Uri.parse(r.page)); }
		return;
	}
	const c = await vscode.window.showInformationMessage(`Une nouvelle version de Cody Code est disponible : ${r.version} (la tienne : ${r.actuelle}). Tes réglages, tes extensions et tes projets sont conservés.`, 'Mettre à jour', 'Plus tard');
	if (c !== 'Mettre à jour') { return; }
	await installer(r, contexte);
}

async function installer(r, contexte) {
	const dossier = path.join(os.tmpdir(), 'cody-update');
	fs.mkdirSync(dossier, { recursive: true });
	const fichier = path.join(dossier, 'CodyCodeSetup.exe');
	const journal = path.join(dossier, 'installation.log');
	try { fs.rmSync(journal, { force: true }); } catch { /* ignoré */ }
	const inst = r.installateur;
	try {
		await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Téléchargement de Cody Code ${r.version}…`, cancellable: true }, async (progression, jeton) => {
			let dernier = 0;
			await telecharger(inst.url, fichier, inst.taille, inst.sha256, MODE_TEST, recu => {
				const pct = Math.floor(recu * 100 / inst.taille);
				if (pct > dernier) { progression.report({ increment: pct - dernier, message: `${pct} %` }); dernier = pct; }
			}, () => jeton.isCancellationRequested);
		});
	} catch (e) {
		const raison = String(e && e.message || e);
		if (raison === 'annulé') { return; }
		const integrite = /empreinte|taille|plus gros/.test(raison);
		vscode.window.showErrorMessage(integrite
			? 'Le fichier téléchargé ne correspond pas à celui publié (il a été supprimé par sécurité). Rien n\'a été installé. Réessaie plus tard.'
			: `Le téléchargement a échoué (${raison.slice(0, 80)}). Rien n'a été installé. Réessaie plus tard.`);
		return;
	}
	const ok = await vscode.window.showInformationMessage(`Cody Code ${r.version} est prêt. Cody Code va se fermer, s'installer par-dessus l'ancienne version puis se rouvrir tout seul. Enregistre ton travail avant de continuer.`, { modal: true }, 'Installer maintenant');
	if (ok !== 'Installer maintenant') {
		try { fs.rmSync(fichier, { force: true }); } catch { /* ignoré */ }
		return;
	}
	await lancerInstallateur(fichier, journal);
	const noter = m => { try { fs.appendFileSync(journal + '.trace', `${new Date().toISOString()} [extension] ${m}\r\n`); } catch { /* ignoré */ } };
	noter('fermeture de Cody Code demandée');
	try {
		await vscode.commands.executeCommand('workbench.action.quit');
		noter('la commande de fermeture est revenue (Cody Code ne s\'est pas fermé tout de suite)');
		// Si Cody Code est encore là 15 s plus tard (fermeture refusée, fenêtre qui hésite…), on le dit : l'installation démarre dès que l'utilisateur ferme la fenêtre
		setTimeout(() => vscode.window.showInformationMessage('Cody Code ne s\'est pas fermé tout seul. Ferme la fenêtre (la croix en haut à droite) : la mise à jour démarrera aussitôt et Cody Code se rouvrira.'), 15000);
	} catch (e) {
		noter('la fermeture a échoué : ' + String(e && e.message || e).slice(0, 150));
	}
}

/**
 * Windows : un petit programme invisible attend que Cody Code soit fermé, lance l'installation (sans effacer quoi que ce soit d'autre), puis nettoie.
 * Il est démarré par le planificateur de tâches de Windows : ainsi il survit à la fermeture de Cody Code (un programme lancé directement
 * par l'extension peut être arrêté en même temps qu'elle).
 */
function lancerInstallateur(fichier, journal) {
	return new Promise(resolve => lancerInstallateurSuite(fichier, journal, resolve));
}

function lancerInstallateurSuite(fichier, journal, fini) {
	const trace = journal + '.trace';
	const note = m => { try { fs.appendFileSync(trace, `${new Date().toISOString()} [extension] ${m}\r\n`); } catch { /* ignoré */ } };
	const scriptFichier = path.join(path.dirname(fichier), 'maj.ps1');
	const lit = t => `'${String(t).replace(/'/g, "''")}'`; // texte littéral PowerShell
	const script = [
		`$n = ${lit(path.parse(process.execPath).name)}; $e = ${lit(fichier)}; $j = ${lit(journal)}; $tr = ${lit(trace)}`,
		'function Note($m) { Add-Content -Encoding UTF8 -LiteralPath $tr -Value ((Get-Date -Format o) + " [script] " + $m) }',
		'Note "attente de la fermeture de $n"',
		'$t = [Diagnostics.Stopwatch]::StartNew()',
		'while ((Get-Process -Name $n -ErrorAction SilentlyContinue) -and $t.Elapsed.TotalSeconds -lt 1800) { Start-Sleep -Seconds 1 }',
		'if (Get-Process -Name $n -ErrorAction SilentlyContinue) { Note "Cody Code encore ouvert : abandon"; schtasks /Delete /TN CodyCodeUpdate /F | Out-Null; exit 2 }',
		'Note "lancement de l\'installation"',
		// PAS de « Start-Process -Wait » : il attendrait aussi Cody Code, rouvert par l'installateur (donc sans fin)
		'$p = Start-Process -FilePath $e -ArgumentList @("/SILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/MERGETASKS=runcode", ("/LOG=`"" + $j + "`"")) -PassThru',
		'$null = $p.Handle; $p.WaitForExit()',
		'Note ("installation terminée, code " + $p.ExitCode)',
		'Remove-Item -LiteralPath $e -Force -ErrorAction SilentlyContinue',
		'schtasks /Delete /TN CodyCodeUpdate /F | Out-Null',
		'Remove-Item -LiteralPath $PSCommandPath -Force -ErrorAction SilentlyContinue'
	].join('\r\n');
	fs.writeFileSync(scriptFichier, '\ufeff' + script, 'utf8'); // BOM : PowerShell lit bien les accents des chemins
	const commande = `powershell.exe -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "${scriptFichier}"`;
	const direct = () => {
		note('lancement direct');
		const enfant = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', scriptFichier], { detached: true, stdio: 'ignore', windowsHide: true });
		enfant.on('error', e => note('erreur : ' + e.message));
		enfant.unref();
	};
	execFile('schtasks.exe', ['/Create', '/TN', 'CodyCodeUpdate', '/SC', 'ONCE', '/ST', '23:59', '/TR', commande, '/F'], { windowsHide: true, timeout: 30000 }, (e1, sortie1, erreur1) => {
		if (e1) { note('création de la tâche impossible : ' + String(erreur1 || e1.message).trim().slice(0, 200)); direct(); return fini(); }
		execFile('schtasks.exe', ['/Run', '/TN', 'CodyCodeUpdate'], { windowsHide: true, timeout: 30000 }, (e2, sortie2, erreur2) => {
			if (e2) { note('démarrage de la tâche impossible : ' + String(erreur2 || e2.message).trim().slice(0, 200)); direct(); return fini(); }
			note('tâche planifiée démarrée');
			fini();
		});
	});
}

function activate(contexte) {
	contexte.subscriptions.push(vscode.commands.registerCommand('cody.update.check', () => verifier(true, contexte)));
	if (!vscode.workspace.getConfiguration('cody.update').get('autoCheck', true)) { return; }
	const dernier = contexte.globalState.get(CLE_DERNIERE, 0);
	if (Date.now() - dernier < INTERVALLE) { return; }
	const minuteur = setTimeout(() => {
		// On note l'heure AVANT de regarder : une 2e fenêtre ouverte en même temps ne redemande pas
		if (Date.now() - contexte.globalState.get(CLE_DERNIERE, 0) < INTERVALLE) { return; }
		contexte.globalState.update(CLE_DERNIERE, Date.now());
		verifier(false, contexte);
	}, 20000);
	contexte.subscriptions.push({ dispose: () => clearTimeout(minuteur) });
}

function deactivate() { }

module.exports = { activate, deactivate };
