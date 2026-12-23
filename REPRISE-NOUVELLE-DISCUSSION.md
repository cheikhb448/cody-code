# 🔁 REPRISE — NOUVELLE DISCUSSION (Cody Code)

> **Message pour toi, Claude :** Cheikh vient de te coller ce fichier (ou de te demander de le lire) au début d'une nouvelle discussion, car la précédente a atteint la limite de son plan gratuit. Lis-le en entier : il contient l'état exact. Pour plus de détail : `Reprise.md` (journal), `FEATURES.md` (fonctions testées), `DOSSIER-DE-REPRISE.md` (historique complet), `WORKFLOW.md`. Ces fichiers sont dans le dépôt ET dans les documents du projet (`claude/…`, outil Projects).
> **Dernière mise à jour : 23 déc. 2026.** Aucun secret dans ce fichier.

---

# PARTIE 1 — LE PROJET (en simple)

**Cody Code** est un éditeur de code pour ordinateur, créé par Cheikh : une « autre version de VS Code » (l'éditeur gratuit et libre de Microsoft), avec son propre look (bleu-nuit), entièrement **en français**, sans aucun service Microsoft, et avec un assistant intelligent intégré, **Cody Assistant**, dans un panneau à droite.

Ce qu'il doit être :
- Faire **tout ce que fait VS Code** (éditer, chercher, terminal, Git, débogage, extensions…).
- Avoir **son propre design** (copié sur la capture d'écran de Cheikh) et son propre nom/logo.
- Ne rien envoyer à Microsoft ; installer les extensions depuis **Open VSX** (magasin libre) ; ne jamais envoyer de données à une IA **sans l'accord** de l'utilisateur.
- Être léger pour un **petit PC** (Cheikh a un Acer i3, 4 Go de RAM, disque dur, Windows 10).
- Offrir des **fonctions « mieux que VS Code »** imaginées par Cheikh (la 1re est faite : l'**Espace Cody**).

**Cheikh** : francophone, plan gratuit de Claude (la limite fond vite → **messages courts**). Il décide, je réalise.

---

# PARTIE 2 — COMMENT TRAVAILLER AVEC CHEIKH (OBLIGATOIRE)

- **Réponses très courtes, simples, sans jargon.** Il déteste les longs messages « presque inutiles » ; trop de technique peut lui faire abandonner. Le détail va dans les fichiers, pas dans le chat.
- **Étape par étape** : faire → vérifier → étape suivante. À la fin : tester dans l'environnement et chercher erreurs + failles de sécurité. **Qualité avant vitesse.**
- **Mode automatique** : pas de questions de confirmation ; décider, faire, dire ce qui a été décidé.
- Il écrit « Continue » pour reprendre : lire ce fichier + `Reprise.md` puis reprendre exactement où c'est écrit en PARTIE 5.
- Si le système signale qu'il n'a pas eu de nouvelles : un message très court (`SendUserMessage`), puis continuer.
- **Secrets : s'il colle un token GitHub dans le chat → ne jamais l'écrire, le stocker ni l'utiliser ; lui rappeler de le supprimer.** L'accès au dépôt passe par l'outil `add_repo` (droit de push).
- Tenir à jour après chaque étape : `Reprise.md`, `FEATURES.md` (✅ seulement si réellement testé), `DOSSIER-DE-REPRISE.md`, ce fichier (+ copies dans les documents du projet via l'outil Projects : lire le document d'abord, puis `project_write` avec le même `local_path`), et la mémoire `/projects/01a15e8c-e5b2-7720-87df-1f0135ed3278/areas/cody-code.md`.
- Il se plaint quand une attente est longue : lui expliquer en 3 lignes (≈ 1 h par essai sur GitHub) et dire ce qui est en cours.

---

# PARTIE 3 — DÉTAILS TECHNIQUES

## 3.1 Dépôt, outils, limites de l'environnement
- Dépôt **`cheikhb448/cody-code`**, branche de travail **`cody-main`** (ne **jamais** écraser `main`, qui ne contient que le README et Tests.py de Cheikh). Clone local : `/home/claude/cody-code` (session neuve : `add_repo` → `git clone` → `register_repo_root`).
- Base : **VS Code OSS 1.144.0** (licence MIT). Le dépôt est **PUBLIC** (Cheikh a dit « tkt, il restera public » le 12 déc. ; la mise à jour automatique en dépend).
- **Rien ne se compile ni ne se teste en local** (pas d'Electron, pas de TypeScript local). Tout passe par **GitHub Actions** :
  - `cody-build.yml` « Construction et test de démarrage » (version web + tous les tests Playwright `cody-tests/*.mjs|cjs`), ≈ 30–50 min ;
  - `cody-package.yml` « Versions installables » (Linux + Windows : paquets, test bureau, installateur, tests installés, Release `test-N`), ≈ 50–60 min. Se déclenche sur changement des chemins listés en tête du fichier (dont `extensions/cody-update/**`, `src/vs/workbench/contrib/cody/**`, les tests phase 8/14/15/16/18/19).
- Lire les résultats **en REST** (GraphQL bloqué : pas de `gh release list`) : `gh run list --branch cody-main`, `gh run view <id> --json jobs`, annotations de test : `gh api repos/cheikhb448/cody-code/check-runs/<job_id>/annotations`. Captures : branches `ci-captures` (Linux/web) et `ci-captures-win` (`git fetch origin <branche>:refs/remotes/origin/<branche>` puis `git show origin/<branche>:<fichier>.png`). Téléchargement d'artefacts : bloqué par le proxy.
- Attendre un run : boucle `sleep 30` ≤ 9 min par appel de commande (limite 10 min), la répéter.
- Un seul `git push`/clone à la fois. Les `.md` seuls ne déclenchent rien (ajouter `[skip ci]`).
- Tests : `essai()/verifier()`, annotations `::notice/::error title=Test phase N::`. Bureau : Playwright `_electron` sous xvfb (`--no-sandbox --disable-gpu --disable-dev-shm-usage`).

## 3.2 Ce qui est FAIT (tout testé et vert sur web + Linux + Windows au dernier état vert)
- **Identité et design Cody** (nom, logo, bleu-nuit, barre de titre, barre d'état avec mémoire, section BRANCHES), **interface en français par défaut** (≈ 76 % des textes traduits), aucune trace « VS Code/Microsoft » visible (remplacements faits à la construction par `build/cody/brand-text.mjs`).
- **Parité VS Code** (éditeur, recherche, terminal, Git, débogage Node, tâches, notebooks, profils, Zen, thèmes…) ; 55/55 commandes essentielles.
- **Cody Assistant** (`src/vs/workbench/contrib/cody/browser/assistant/`) : panneau à droite, connexion à tout service « compatible OpenAI » (Ollama local ou service en ligne), accord demandé par service avant tout envoi, clé dans le stockage sécurisé, erreurs expliquées en français (clé refusée, introuvable, limite, panne), jamais bloqué. Aucun service par défaut.
- **Espace Cody** (`extensions/cody-space/`) : arborescence de fichiers de l'ordinateur, 9 affichages, courbes de langages, organisation automatique + annulation, doublons, export/import. Testé aussi sur dossier Windows avec espaces/accents et après redémarrage.
- **Connexion GitHub par jeton** (`extensions/cody-github-auth/`), Git push/pull avec mot de passe testé (aucun secret écrit).
- **Extensions Open VSX** : 10 extensions courantes installées et actives sur la version installée (Prettier, ESLint, GitLens, YAML, EditorConfig, Intelephense…). **Bug majeur corrigé** : l'installation était bloquée par la vérification de signature Microsoft (maintenant désactivée par défaut, `extensionManagementService.ts` + `extensions.contribution.ts`).
- **Mode « PC modeste »**, mémoire visible, réglages légers.
- **Windows** : installateur réel testé (installation dans un dossier avec espace/accent, registre, PATH, associations, réinstallation par-dessus qui garde tout, désinstallation propre) ; `phase15-installateur.mjs`.
- **Chasse aux bugs « zone par zone » (demande de Cheikh) : TERMINÉE** (7 zones, voir `Reprise.md` « 6–12 déc. »).
- **Release `test-43`** (commit `fb99ada1`) = dernière version donnée à Cheikh comme « à installer » ; il ne l'a pas encore essayée.

## 3.3 EN COURS : mise à jour automatique en un clic (demandée le 12 déc.)
But : Cheikh ne veut plus **réinstaller à la main** à chaque version ; Cody Code doit proposer « Nouvelle version disponible → Mettre à jour », télécharger, s'installer **par-dessus** (réglages, extensions, projets conservés) et se rouvrir.
- Code : **`extensions/cody-update/`** (`extension.js`, `lib/choisir.js` logique pure, `lib/reseau.js` réseau prudent). Commande « Cody Code : Rechercher une mise à jour » + vérification 1×/jour (réglage `cody.update.autoCheck`), 20 s après le démarrage. Windows : installation automatique ; Linux : ouvre la page de téléchargement.
- Règles de sécurité déjà codées : seules les adresses `https://github.com/cheikhb448/cody-code/releases/download/…/CodyCodeSetup.exe` sont acceptées ; taille bornée ; **empreinte sha256 fournie par GitHub obligatoire** (vérifiée au téléchargement, fichier supprimé si faux) ; redirections limitées aux hôtes GitHub ; rien sans clic de l'utilisateur ; confirmation modale avant de fermer l'appli.
- **Règle de « version validée »** : seules les Releases **non marquées « pré-version »** et **plus récentes** que la version installée sont proposées. Les builds CI créent toutes les Releases en **pré-version** (même cassées, car la publication est `if: always()`). **Après chaque cycle entièrement vert, c'est moi qui « valide » la Release** : `gh api -X PATCH repos/cheikhb448/cody-code/releases/<id> -F prerelease=false` (l'id : `gh api repos/cheikhb448/cody-code/releases --jq '.[]|select(.tag_name=="test-N")|.id'`). Sans cela, personne ne reçoit de mise à jour.
- La version installée connaît son numéro via `product.json` → `commit` (= `target_commitish` de la Release).
- Windows : un script PowerShell (`maj.ps1`, écrit dans `%TEMP%\cody-update\`) est lancé par le **planificateur de tâches** (tâche `CodyCodeUpdate`, car un processus lancé directement par l'extension risquait d'être tué à la fermeture). Il attend que Cody Code soit fermé (jusqu'à 30 min), lance `CodyCodeSetup.exe /SILENT /MERGETASKS=runcode /LOG=…` (réouverture automatique), efface l'installateur, supprime la tâche. Traces dans `installation.log.trace`.
- **Tests** : `cody-tests/phase20-miseajour-unitaire.cjs` (logique + téléchargement : VERT) ; scénario de bout en bout dans `phase15-installateur.mjs` §5b (faux « GitHub » local via la variable `CODY_UPDATE_URL_TEST`, réservée à `http://127.0.0.1`). État du scénario : proposition ✅, fichier à empreinte fausse refusé et supprimé ✅, confirmation avant fermeture ✅, réglages/projets conservés ✅. **Restait à confirmer** : fermeture → installation par-dessus → réouverture. Constat : dans le test (appli pilotée par Playwright) la commande « quitter » ne ferme pas l'appli ; le script abandonnait après 5 min. Correctifs poussés dans le commit **`7263dae3`** : attente 30 min, message à l'utilisateur « ferme la fenêtre » si l'appli reste ouverte 15 s, et le test ferme la fenêtre lui-même (`app.close()`). **Le run de ce commit est à lire en premier.**
- Autre point vu : un test Linux flottant (`phase14` « expression surveillée 6*7 » a échoué une fois, vert ensuite) → à surveiller, pas à corriger sans reproduction.
- **Cette fonction est dans le code mais PAS encore dans une Release** : la prochaine Release sera la 1re à pouvoir se mettre à jour toute seule (Cheikh devra installer cette version-là à la main une dernière fois, puis les suivantes arriveront par la mise à jour).

## 3.4 Limites connues (à dire honnêtement en 2 lignes si besoin)
- Textes : ≈ 24 % non traduits ; erreurs Git en anglais ; deux entrées inutiles du menu Comptes ; commande « Distant : afficher le menu… » vide.
- Python : l'extension de Microsoft n'existe pas sur Open VSX (non testée).
- Identifiants d'éditeur « vscode/ms-vscode » des extensions intégrées conservés. Settings Sync et développement à distance (SSH/WSL) = services Microsoft, absents.
- Cody Assistant : pas de réponses en direct (flux), onglet Codebase « pas encore disponible », images jointes non envoyées.
- Windows non signé → avertissement SmartScreen à l'installation (normal). Pas de macOS.
- Écarts de design mineurs avec la capture (titre de l'assistant tronqué en panneau étroit, bouton « + » des onglets, largeur de la barre d'activités).

## 3.5 Pièges déjà rencontrés (ne pas refaire)
- **Ne JAMAIS modifier les fichiers `.html` ni `webview/browser/pre/`** (empreinte de sécurité : casse tous les panneaux web).
- Après toute modification de `out/`, recalculer les sommes de contrôle de `product.json` (déjà fait par `brand-text.mjs`). Le paquet français écrit « VS Code » avec une espace insécable (U+00A0/U+202F) : les regex l'acceptent.
- Nouveaux textes ajoutés par Cody : à traduire dans la table `FRANCAIS` de `build/cody/brand-text.mjs`.
- Le bureau n'applique pas seul `configurationDefaults` : c'est `desktop.main.ts` qui le fait.
- TypeScript `noUnusedLocals` : un import inutilisé casse la construction (pas de compilateur local → relire à la main).
- Windows : `signtool` dans le PATH ; GCM peut gêner Git (tests : `GIT_CONFIG_GLOBAL` vide).
- Tests web : locale en-US, frappe avec `delay`, focus parfois resté dans une page web intégrée (passer par F1 plutôt que Ctrl+P).
- GitHub : toujours passer `GITHUB_TOKEN` aux étapes qui téléchargent (ripgrep) sinon erreur 429.

---

# PARTIE 4 — CE QUI RESTE À FAIRE (dans l'ordre)

1. **Finir la mise à jour en un clic** : lire le run du commit `7263dae3` (web + Linux + Windows). Si le scénario §5b de `phase15` est vert partout → c'est fini ; sinon lire la trace (`mise à jour : attente de N s ; trace : …`) et corriger. Puis mettre `FEATURES.md`/`Reprise.md`/`DOSSIER`/ce fichier à jour.
2. **Publier et valider** : vérifier que la Release du dernier commit vert existe (`gh api repos/cheikhb448/cody-code/releases`), la **valider** (`prerelease=false`, voir 3.3), et dire à Cheikh en 3 lignes : « installe cette version une dernière fois à la main ; ensuite les mises à jour arrivent toutes seules ».
3. **Cheikh essaie** la version et signale ce qui ne va pas (pannes, textes anglais, traces restantes) → reproduire avec l'app extraite (xvfb + Playwright), corriger, tester, publier.
4. **Nouvelles fonctions « mieux que VS Code »** : Cheikh en a d'autres à donner après l'Espace Cody ; les lui demander en une phrase. Méthode : code → push `cody-main` → test dans `cody-tests/` → cycle vert → Release → `FEATURES.md` → rapport court.
5. Plus tard : Cody Assistant (réponses en direct, onglet Codebase, images, choix simple d'un service d'IA pour débutant) ; macOS (runner macOS ; non signé) ; Settings Sync sans service Microsoft ; autres magasins d'extensions que Open VSX ; mise à jour de la base VS Code (1.144.0 → plus récente).
6. **Publication « officielle » du dépôt** — *demander l'accord de Cheikh d'abord* : README complet (captures, installation, limites, « non affilié à Microsoft »), réécrire `SECURITY.md` et `CONTRIBUTING.md` (encore ceux de Microsoft), retirer `extensions/copilot` (≈ 62 Mo, exclu des paquets), chasse aux secrets, `ThirdPartyNotices.txt`, `CHANGELOG`, **vérifier la marque « Cody »** (un produit « Cody » existe chez Sourcegraph : expliquer simplement le risque ; nom voulu = « Cody Code »).

---

# PARTIE 5 — PREMIÈRE RÉPONSE ATTENDUE DANS LA NOUVELLE DISCUSSION

Très courte (3 lignes max) : « J'ai tout repris. En cours : la mise à jour en un clic (il reste à confirmer le test Windows). Je regarde le dernier résultat et je continue. » Puis exécuter PARTIE 4 §1 sans poser de question. Rappeler à Cheikh, une seule fois, que s'il veut tester avant la mise à jour automatique, la dernière version stable est la **test-43**.
