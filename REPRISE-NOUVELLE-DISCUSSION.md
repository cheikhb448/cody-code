# 🔁 REPRISE — NOUVELLE DISCUSSION (Cody Code)

> **Message pour toi, Claude :** Cheikh vient de te coller ce fichier au début d'une nouvelle discussion (la précédente a atteint la limite du plan gratuit). Lis-le en entier : il contient tout l'état exact. Ensuite lis `Reprise.md`, `FEATURES.md` et `DOSSIER-DE-REPRISE.md` (dans le dépôt, et aussi dans les documents du projet : `claude/DOSSIER-DE-REPRISE.md`) pour le détail.
> **Dernière mise à jour : 6 déc. 2026.** Aucun secret dans ce fichier.

---

## 1. Qui est Cheikh et comment travailler (OBLIGATOIRE)

- Cheikh, francophone, plan **gratuit** de Claude (la limite fond vite → garde tes messages **courts**, évite de relire de gros fichiers inutilement). PC Acer TravelMate (i3, **4 Go RAM**, disque dur HDD), Windows 10.
- **Rapports très courts, simples, sans jargon.** Il déteste les longs messages « presque inutiles ». Le détail technique va dans les fichiers, pas dans le chat.
- **Étape par étape** : faire → vérifier → étape suivante. Quand tout est fini : tester dans l'environnement et chercher erreurs + failles de sécurité. **Qualité avant vitesse.**
- **Mode automatique** : ne lui pose plus de questions de confirmation (il l'a demandé). Décide, fais, dis ce que tu as décidé.
- Quand il écrit « Continue » : reprendre à partir de ce fichier + `Reprise.md`.
- Si le système dit qu'il n'a pas eu de nouvelles : envoyer un message très court avec `SendUserMessage`, puis continuer.
- **Sécurité : s'il colle un token GitHub dans le chat → ne jamais l'écrire, le stocker ni l'utiliser ; lui rappeler de le supprimer.** L'accès au dépôt passe par l'outil `add_repo` (droit de push), pas par un token.
- Tenir à jour après chaque étape : `Reprise.md`, `FEATURES.md` (✅ seulement si **réellement testé**), `DOSSIER-DE-REPRISE.md` (+ copie dans le document de projet `claude/DOSSIER-DE-REPRISE.md` avec l'outil Projects ; si l'écriture est refusée, relire le document puis réécrire avec le même `local_path`). Mettre aussi la mémoire (`/projects/01a15e8c-e5b2-7720-87df-1f0135ed3278/areas/cody-code.md`) quand il dit une nouvelle demande durable.

## 2. Le projet en 5 lignes

1. **Cody Code** = fork de VS Code OSS 1.144.0 (licence MIT) avec toutes les fonctions de VS Code, design bleu-nuit propre, assistant « Cody Assistant » à droite, interface en français, extensions via Open VSX, aucun service Microsoft.
2. Dépôt : **`cheikhb448/cody-code`**, branche de travail **`cody-main`** (ne **jamais** écraser `main`, qui contient seulement le README et Tests.py de Cheikh). Clone local attendu : `/home/claude/cody-code` (si la session est neuve : outil `add_repo` puis `git clone`, puis `register_repo_root`).
3. **Rien ne se compile ni ne se teste en local** (pas d'Electron, pas de compilateur TypeScript) : tout passe par **GitHub Actions** (≈ 1 h par cycle). Workflows : `cody-build.yml` (web + tests Playwright `cody-tests/*`) et `cody-package.yml` (paquets Linux/Windows + test bureau `phase8-bureau.mjs` + Release `test-N`).
4. Lire les résultats : `gh api repos/cheikhb448/cody-code/actions/runs?...` puis `.../jobs`, et les messages de test via `gh api repos/cheikhb448/cody-code/check-runs/<job_id>/annotations`. **Pas de GraphQL** (`gh release list/download` bloqués) → utiliser `gh api` REST. Captures d'écran des tests : branches `ci-captures` (Linux/web) et `ci-captures-win` (`git fetch` puis `git archive FETCH_HEAD | tar -x -C <dossier>`).
5. Les pushes qui ne touchent que des `.md` ne déclenchent rien ; ajouter `[skip ci]` au message de commit pour les fichiers de suivi.

## 3. ÉTAT EXACT AU 6 DÉC. 2026

- **Dernier commit de code vert : `63cf5934`** (web + Linux + Windows, y compris le test d'installateur).
- Les deux workflows sont **VERTS** sur ce commit : web (TypeScript 0 erreur) + paquets Linux + Windows.
- **Version installable à donner à Cheikh : Release `test-33`** (fichiers : `CodyCodeSetup.exe`, `cody-code-win32-x64.zip`, `cody-code-linux-x64.tar.gz`). ⚠️ `test-28` est cassée. Pas de macOS.
- **Le dépôt est TOUJOURS PUBLIC** (réglage qu'il a fait lui-même pour avoir des minutes Actions gratuites ; il avait accepté « public pendant les tests, puis privé »). **Je ne peux pas le changer** (bloqué) : c'est **à Cheikh** de le remettre en privé : GitHub → dépôt → Settings → tout en bas « Danger Zone » → « Change visibility » → Private. **Rappelle-le-lui en une phrase.** (Le quota gratuit de 2000 min/mois s'est remis à zéro le 1er déc., donc le privé refonctionne maintenant, mais lui dire de surveiller.)
- **Cheikh n'a pas encore installé/essayé test-33.** Le 6 déc. il a demandé de cibler les zones à bugs une par une : liste et état dans `Reprise.md` (section « 6 déc. »). Zones 1 à 3 faites (Windows, boutons, textes) ; reste 4 (GitHub push/pull), 5 (assistant), 6 (Espace Cody Windows), 7 (extensions Open VSX).

## 4. Ce qui a été fait récemment (ne pas refaire)

**A. Espace Cody (29 nov., 1re fonction « mieux que VS Code »)** — extension intégrée `extensions/cody-space/` : arborescence de fichiers de l'ordinateur (simples références, rien n'est copié/supprimé), 9 manières d'afficher, courbes de langages (anneau, camembert, barre empilée, barres, blocs, radar), organisation intelligente avec annulation, doublons, fichiers introuvables, copie sans écrasement, export/import. Testé (phase 13). Failles trouvées et corrigées pendant les tests.

**B. 10 commandes secondaires** (dont « Import Profile » ajouté dans le cœur) : parité de commandes vérifiée (55/55 indispensables, 36/37 souhaitées ; seule « Inspect Editor Tokens » est signalée mais existe sous « Developer: Inspect Editor Tokens and Scopes »).

**C. Nettoyage des traces de VS Code / Microsoft + « pannes » (demande du 1er déc., FAIT le 3 déc., test-29)**
- `build/cody/brand-text.mjs` remplace maintenant « VS Code » / « Visual Studio Code » aussi dans le code de l'interface (`out/**/*.js`), dans les extensions intégrées (JS, README, package.json), et **recalcule les sommes de contrôle de `product.json`** (sinon alerte « installation corrompue »). Thèmes « VS Code Dark/Light » et « … - Insiders » volontairement non touchés. Phrases « Approuvé par Microsoft », « Parcourir Microsoft Marketplace », « service en ligne Microsoft » nettoyées ; lien « signaler un bug » → tickets du dépôt Cody.
- ⚠️ **LEÇON IMPORTANTE : ne JAMAIS modifier les fichiers `.html` ni `webview/browser/pre/`** : ils ont une empreinte de sécurité ; une première version cassait tous les panneaux web (statistiques, détails d'extension…). Le pas de `.html` est maintenant codé dans `brand-text.mjs`, et `phase8-bureau.mjs` vérifie qu'un panneau web s'affiche vraiment.
- Menu **Aide** complété : Documentation, Proposer une fonctionnalité (« Rechercher parmi les requêtes de fonctionnalités »), **Signaler un problème** (nouvelle action `workbench.action.openCodyReportIssueUrl`, dans `helpActions.ts`), Licence. Retirés : « Ask @vscode » et « Utiliser les fonctionnalités d'IA avec Copilot gratuitement… » (palette).
- `product.json` : `documentationUrl`, `requestFeatureUrl` ajoutés ; `cody.assistant.userName` vide (plus de prénom).
- Archives : dossier racine renommé `Cody-Code-linux-x64` / `Cody-Code-win32-x64`.
- Audit « pannes » : app lancée sous xvfb → aucun plantage, journaux propres (seul bruit : « tunnel » Microsoft non configuré, sans effet).
- Tests ajoutés (`phase8-bureau.mjs`) : 0 « VS Code » dans les textes et le code, pas d'alerte de corruption, menu Aide complet, pas de Copilot dans la palette, panneau web OK.

## 5. LIMITES CONNUES (à dire honnêtement à Cheikh si besoin, en 2 lignes)

- Les extensions intégrées gardent l'identifiant d'éditeur « vscode » / « ms-vscode » (visible dans la vue Extensions) : les changer casserait leurs dépendances.
- **Remote SSH / conteneurs / WSL et Settings Sync** = services Microsoft, absents (alternative possible : export de profil vers un gist GitHub avec la connexion GitHub).
- Certains textes d'extensions intégrées restent en anglais ; les liens de documentation de certaines extensions pointent vers `code.visualstudio.com`.
- Cody Assistant : aucun service d'IA par défaut (il faut en brancher un) ; pas de réponses en flux ; onglet Codebase « pas encore disponible » ; images jointes non envoyées.
- Windows non signé → avertissement SmartScreen à l'installation (normal).
- Quelques écarts de design avec sa capture (titre de l'assistant tronqué en panneau étroit, bouton « + » des onglets, largeur de la barre d'activités…) : voir `DOSSIER-DE-REPRISE.md` §13-C.
- Un test local « bandeau mode restreint en français » a échoué une fois sur mon environnement de test mais passe sur GitHub : probablement lent/instable, à surveiller.

## 6. CE QUI RESTE À FAIRE — dans cet ordre

0. **Chasse aux bugs zone par zone (demandée par Cheikh le 6 déc.)** : liste et état dans `Reprise.md` (section « 6 déc. »). Faites : 1 Windows (test d'installateur réel `phase15-installateur.mjs`), 2 boutons fantômes, 3 textes (bug « VS Code » à espace insécable corrigé). **À faire, une par une, avec test ciblé :** 4 GitHub par jeton + push/pull de bout en bout, 5 Cody Assistant (erreurs réseau, grosses réponses), 6 Espace Cody sous Windows (chemins `C:\`, accents), 7 extensions Open VSX (Python, Prettier, GitLens…). Défauts cosmétiques connus non corrigés : commande « Distant : afficher le menu d'utilisation à distance » vide ; menu Comptes avec 2 entrées inutiles.

1. **Dire à Cheikh (1–2 phrases)** : « test-33 est prête. Installe-la et dis-moi ce qui ne va pas ; et remets le dépôt en privé (Settings → Danger Zone). » **Ne pas relancer de gros travaux avant son retour d'essai, sauf demande.**
2. **Nouvelles fonctions « mieux que VS Code »** : Cheikh a dit qu'il en donnerait d'autres après l'Espace Cody. Les lui **demander en une phrase** (ou prendre celles qu'il envoie) et les réaliser avec la méthode habituelle : code → push sur `cody-main` → tests ajoutés dans `cody-tests/` → cycle GitHub vert → Release → `FEATURES.md` → rapport court.
3. **Ce qu'il signale après installation** (pannes, textes anglais, traces restantes) : reproduire avec l'app extraite (`xvfb-run` + Playwright `_electron`, `--no-sandbox --disable-gpu`), corriger, tester, publier.
4. **Parité VS Code — éléments restants** : Settings Sync sans service Microsoft, développement à distance, essai avec un vrai lecteur d'écran, onglets stylisés.
5. **macOS** : à construire plus tard (runner macOS ; non signé → avertissement Gatekeeper à expliquer).
6. **Publication GitHub (phase 12)** — **demander l'accord de Cheikh avant tout passage en public définitif** : README complet (captures, installation, limites, « non affilié à Microsoft »), **réécrire `SECURITY.md` et `CONTRIBUTING.md`** (encore ceux de Microsoft), retirer `extensions/copilot` (≈ 62 Mo, exclu des paquets), chasse aux secrets avant publication, vérifier `ThirdPartyNotices.txt`, ajouter un `CHANGELOG`, **vérifier la marque « Cody »** (un produit « Cody » existe chez Sourcegraph : exposer simplement le risque à Cheikh ; nom voulu = « Cody Code »).
7. **Mises à jour** : `update.mode` = none ; prévoir un moyen simple de mise à jour (GitHub Releases) avant diffusion large.
8. Plus tard : autres magasins d'extensions que Open VSX (phase 6.2), mettre à jour la base VS Code (1.144.0 → plus récente) si Cheikh le veut.

## 7. Pièges techniques déjà rencontrés (ne pas refaire)

- Ne pas modifier `.html` / pages web protégées par empreinte (voir §4-C).
- Si on modifie des fichiers de `out/`, recalculer les sommes de contrôle de `product.json` (déjà fait par `brand-text.mjs`).
- Le français vient du paquet libre `MS-CEINTL.vscode-language-pack-fr` (Open VSX) via `build/cody/make-nls-fr.mjs --remplacer` ; les **nouveaux textes ajoutés par Cody** n'y sont pas → les traduire dans la table `FRANCAIS` de `build/cody/brand-text.mjs` (clé = texte anglais exact).
- Le bureau n'applique pas tout seul `configurationDefaults` du produit : c'est `src/vs/workbench/electron-browser/desktop.main.ts` qui le fait.
- GitHub télécharge ripgrep à l'installation : toujours passer `GITHUB_TOKEN` (déjà fait dans les workflows) sinon limite de débit 429.
- `.deb` facultatif : les étapes `find` utilisent `|| true`.
- Tests web : locale en-US, frappe avec `delay: 30`, chaque test dans `essai()/verifier()` indépendant. Bureau : `_electron`, fenêtre assez grande, accepter la fenêtre de confiance du dossier.
- Un seul `git push` / clone à la fois. Erreur 503 « Session policy unavailable » de `gh` → réessayer.
- Pour construire, l'outil Artifact/`gh` GraphQL ne marchent pas : rester en REST.

## 8. Où est quoi (rapide)

- Cœur Cody : `src/vs/workbench/contrib/cody/browser/` (assistant, branches, barre d'état, barre de titre…). Espace Cody : `extensions/cody-space/`. Connexion GitHub par jeton : `extensions/cody-github-auth/`. Construction/marque : `build/cody/*`. Produit : `product.json`. Tests : `cody-tests/`. Workflows : `.github/workflows/cody-build.yml`, `cody-package.yml`.
- Suivi : `Reprise.md` (journal court), `FEATURES.md` (liste des fonctions testées), `DOSSIER-DE-REPRISE.md` (tout le détail), `WORKFLOW.md` (schéma de travail), ce fichier.

## 9. Première réponse attendue de toi dans la nouvelle discussion

Très courte (3 lignes max) : « J'ai tout repris. Dernière version prête : test-33. Peux-tu l'essayer et me dire ce qui ne va pas, et quelle fonction nouvelle tu veux en premier ? (Pense aussi à remettre le dépôt en privé.) » — puis attendre sa réponse, ou, s'il écrit seulement « Continue », commencer par l'étape 2 du §6 en lui proposant lui-même une première idée simple.
