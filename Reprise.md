# Reprise.md — Suivi du travail de Claude (Cody Code)

> Fiche écrite et mise à jour par **Claude**, en continu.
> **Règle n°1 :** quand Cheikh écrit **« Continue »**, je lis ce fichier en premier, puis je reprends exactement où on s'est arrêté.
> Je mets ce fichier à jour **après chaque étape terminée** (et avant d'en commencer une nouvelle), car le plan gratuit peut couper mon travail à tout moment.

---

## 23 déc. (soir) — Mise à jour en un clic : TERMINÉE ✅ (Release test-51)

- Cycle entièrement vert (web + Linux + Windows), commit `aa155191`, scénario Windows complet : proposition, empreinte fausse refusée, installation par-dessus, réouverture, réglages et projets conservés.
- Corrigé : `Start-Process -Wait` attendait aussi Cody Code rouvert (sans fin) ; traces du script en UTF-8 ; test débogage phase14 plus robuste.
- **Reste** : marquer test-51 comme version validée (`prerelease=false`). Bloqué par le mode automatique : **demander l'accord de Cheikh** avant.
- Cheikh doit installer test-51 à la main une dernière fois : https://github.com/cheikhb448/cody-code/releases/tag/test-51

## 24 déc. — « Visual Studio Code » dans l'accueil : corrigé

- Signalé par Cheikh : l'étape « didacticiels vidéo » montrait une image/vidéo « Visual Studio Code » (du texte dans une image : les remplacements ne la voyaient pas). Étape retirée ; écran de connexion Copilot (commande développeur) caché.
- Test phase 8 : ouvre vraiment la page « Démarrage » et refuse tout didacticiel vidéo (l'ancien test ne vérifiait rien). Tout vert, commit `027a9666`.

## 1. État actuel (à lire en premier)

> **Le fichier `DOSSIER-DE-REPRISE.md` fait foi** (état complet, où est quoi, ce qui reste). Ce fichier-ci garde le journal.

| Élément | Valeur |
|---|---|
| Dernière mise à jour | 2026-11-17 |
| Phases terminées | 0 à 10 (identité, design, assistant, parité, extensions, sécurité, Windows + Linux, améliorations, 5 remarques) |
| Dernier état vert | web : run 44045977787 (commit cb801255) phases 1 à 9 + TypeScript 0 erreur ; installable : Release **test-15** (français, SANS les nouveautés du 16 nov.) |
| Tâche en cours | **Demandes du 16 nov. (phase 13) : code ENVOYÉ (commit 6d907c2b), mais PAS ENCORE TESTÉ en entier ni empaqueté** : barre du haut sans dossier ni petite icône ; menu ☰ + boutons de disposition visibles ; extension `cody-github-auth` (connexion GitHub par jeton, sans Microsoft) ; remplacement des noms VS Code/Microsoft dans les textes (`build/cody/brand-text.mjs`, 130 textes) ; mode « PC modeste » (`codyLightMode.contribution.ts`) ; problèmes + position du curseur visibles dans la barre d'état ; tests `phase11-parite.mjs`, `phase11-github-unitaire.cjs`, `phase12-commandes.mjs` |
| Ensuite | 1) relancer les constructions dès que GitHub Actions marche ; 2) lire phase 11 et 12 (le test 12 listera les commandes VS Code qui manquent vraiment) ; 3) réglages « incomplets » (voir test 11) ; 4) fonctions que Cheikh veut ajouter pour dépasser VS Code (il les donnera quand tout sera fini) ; 5) macOS, publication (accord de Cheikh) |
| Bloqué ? | **OUI : GitHub Actions refuse de démarrer** (« recent account payments have failed or your spending limit needs to be increased »). Minutes gratuites du compte probablement épuisées (dépôt privé). Solutions : dépôt public (minutes gratuites, = phase 12, accord de Cheikh requis), ou limite de dépense / moyen de paiement dans Réglages > Billing, ou attendre le mois suivant. NE PAS supprimer d'artefacts sans accord (refusé par le système). Les artefacts GitHub sont aussi pleins : la publication se fait maintenant directement depuis chaque job (plus d'artefacts requis) |

**Comment je regarde le résultat visuel :** le test `cody-tests/phase3-design.mjs` prend une capture (1671×941, projet « DropLink » reconstitué dans `cody-tests/fixtures/DropLink`) ; le workflow la publie sur la branche **`ci-captures`** ; je fais `git fetch origin ci-captures && git archive FETCH_HEAD | tar -x -C /home/claude/captures` puis je lis `p3-1-ecran.png` et je compare à `cody-design/reference-capture.png`.

**Changements de code faits en phase 3 :**
- Thème par défaut sombre même sur le web (`themeConfiguration.ts`), couleurs de chargement Cody (`workbenchThemeService.ts`).
- `product.json` : `configurationDefaults` (menu caché, commandCenter, minimap off, `chat.disableAIFeatures` true tant que Cody Assistant n'existe pas, startupEditor none…) + `codyVersion` 1.0.0. Transmis au navigateur par `src/vs/server/node/webClientServer.ts`. ⚠ La version bureau (Electron, phase 8) aura besoin d'un autre mécanisme pour ces réglages.
- Barre de titre : logo + « Cody Code » + sélecteur de projet (`titlebarPart.ts` → `createCodyBrand`, style `media/cody-titlebar.css`). Barre de recherche centrale refaite (`commandCenterControl.ts`).
- Barre d'état : `src/vs/workbench/contrib/cody/browser/codyStatusbar.contribution.ts` (nom, v1.0.0, ● Prêt).
- ⚠ Écart assumé : le raccourci affiché dans la recherche est celui de VS Code (Ctrl+P), pas « Ctrl+K » comme sur la capture, car Ctrl+K est le préfixe de dizaines de raccourcis VS Code. À signaler à Cheikh dans le rapport de fin de phase.
- Leçons CI : `npm run gulp copy-codicons` doit passer AVANT `transpile-client` (sinon pas d'icônes) ; test sans fenêtre de confiance via `--disable-workspace-trust` (le produit garde la protection).

**Où est quoi :**
- Dépôt GitHub de Cheikh : `cheikhb448/cody-code` (privé). Branche de travail : **`cody-main`** (la branche `main` contient seulement `README.md` et `Tests.py` de Cheikh : ne pas l'écraser).
- Code local : `/home/claude/cody-code` (branche `cody-main`, remote `origin` = GitHub de Cheikh, `upstream` = microsoft/vscode).
- Base : VS Code 1.144.0 (commit `5b7277ed`). Historique aplati en 1 commit de départ ; 98 fichiers Git LFS de tests Copilot retirés (`extensions/copilot/test/simulation/cache`).
- Programme de construction : `.github/workflows/cody-build.yml`. Ceux de Microsoft : `.github/workflows-microsoft-desactives/`.
- Test réel : `cody-tests/phase1-ecrire-sauver.mjs` (Playwright : ouvre l'éditeur, ouvre un fichier, écrit, sauvegarde, vérifie le fichier).
- **Lire les résultats d'un run :** `gh api repos/cheikhb448/cody-code/actions/runs` ; les journaux complets ne sont PAS téléchargeables d'ici (403). Astuce : le test écrit ses messages en « annotations » → `gh api repos/cheikhb448/cody-code/check-runs/<job_id>/annotations`.

**Comment on compile (leçons apprises) :**
- Dépôt privé = machine GitHub petite (≈7 Go RAM, disque limité) → le workflow libère le disque, ajoute 8 Go de swap, et utilise `npm run transpile-client` (léger) au lieu de `compile-client` (trop lourd).
- Un run complet dure ≈ 13 min. Le serveur web se lance avec `./scripts/code-server.sh` (VSCODE_SKIP_PRELAUNCH=1).
- Les extensions intégrées ne sont PAS compilées dans ce run (messages « Cannot find module extensions/…/out ») : à traiter en phase 5/6 (`npm run gulp compile-extensions`).
- Dans les tests, taper avec `delay: 30` ms sinon le texte est perdu.

**Prochaine action exacte :** PHASE 10 (5 remarques de Cheikh) TERMINÉE : carré retiré, couleurs variées, CodyCodeSetup.exe, licence retirée de l'installateur (mention Microsoft MIT gardée dans LICENSE.txt, obligation légale), icônes Material Icon Theme (Windows : Python/PDF/Docker OK sur capture). Release test-14 (zip, CodyCodeSetup.exe, tar.gz). À VÉRIFIER : run web 43613758298 (phase 6 corrigé pour VSCode Icons, phase 9) puis rapport court à Cheikh. ENSUITE : (1) titre de l'assistant tronqué en panneau étroit ; (2) français par défaut sur bureau (installé encore en partie en anglais : « EXPLORER », « Restricted Mode… ») — important pour Cheikh ; (3) macOS après dépôt public ; (4) publication GitHub : README, licence, vider cody.assistant.userName « Cheikh », extensions/copilot du dépôt ; accord de Cheikh avant public ; (5) idées : profil PC modeste, alerte extensions lourdes.

**Règles GitHub apprises :**
- Le token collé dans le chat NE sert PAS (refusé) et ne doit jamais être écrit dans un fichier. Dépôt accessible via l'outil `add_repo` (push), déjà fait ; au besoin le refaire.
- Un seul `git clone`/`push` à la fois.

## 2. Rappel du projet
- **Cody Code** = éditeur basé sur le code libre de VS Code (Code - OSS, licence MIT), avec **toutes** les fonctionnalités de VS Code.
- **Design** : exactement comme la capture `Espace_de_développement_Cody_Code_en_français.png` (thème sombre, panneau « Cody Assistant » à droite).
- **Nom** : Cody Code (nom, logo et icônes propres, rien de Microsoft).
- **Extensions** : magasin libre **Open VSX** + autres services similaires si possible (pas le magasin Microsoft).
- **Propriétaire** : Cheikh.

## 3. Façon de travailler (obligatoire)
- Découper chaque phase en **petites étapes**.
- Enchaîner **automatiquement** : faire → vérifier → si OK, étape suivante.
- **Pas de rapport** à Cheikh tant que **toutes les étapes de la phase** ne sont pas finies.
- Rapports **courts, simples, sans jargon**.
- Après toutes les étapes : **test complet + recherche d'erreurs et de failles de sécurité**.
- Mettre à jour **ce fichier** après chaque étape, et `FEATURES.md` quand une fonctionnalité est vérifiée.

## 4. Contraintes à ne pas oublier
- PC de Cheikh : **Acer TravelMate (2010-2013), i3, 4 Go de RAM, disque dur HDD 500 Go**. Très modeste.
- **Aucune compilation sur son PC** : tout se fait dans le cloud.
- Cheikh est sur le **plan gratuit** : le travail peut être coupé à tout moment par la limite d'usage → toujours laisser ce fichier à jour.
- Pas de budget pour du matériel ou de l'hébergement payant.

---

## 5. Plan détaillé par phase

Légende : ✅ fait et vérifié · 🚧 en cours · ⬜ à faire · ⛔ bloqué

### Phase 0 — Préparation
- ✅ 0.1 Récupérer le code de VS Code OSS (GitHub `microsoft/vscode`)
- ✅ 0.2 Vérifier que le code est complet et que le fichier de licence MIT est présent
- ✅ 0.3 Créer le dépôt de travail « Cody Code » et copier le code dedans
- ✅ 0.4 Ajouter `WORKFLOW.md`, `FEATURES.md`, `Reprise.md` à la racine
- ✅ 0.5 Vérifier les outils nécessaires dans l'environnement (Node.js, Git, etc.)
- ⬜ 0.6 Vérification finale de la phase 0 + rapport court à Cheikh

### Phase 1 — Base qui tourne
- ✅ 1.1 Installer les dépendances
- ✅ 1.2 Compiler l'éditeur tel quel
- ✅ 1.3 Le lancer (version web ou bureau selon ce que permet l'environnement)
- ✅ 1.4 Tester : ouvrir, écrire, sauvegarder un fichier
- ✅ 1.5 Vérification finale de la phase 1 + rapport court

### Phase 2 — Identité Cody Code
- ✅ 2.1 Lister tous les endroits où apparaît « Visual Studio Code » / « Code - OSS »
- ✅ 2.2 Remplacer le nom par « Cody Code »
- ✅ 2.3 Créer le logo et les icônes de Cody Code
- ✅ 2.4 Remplacer les textes et fenêtres « À propos »
- ✅ 2.5 Vérifier qu'il ne reste aucune trace visible de Microsoft / VS Code
- ✅ 2.6 Vérification finale + rapport court

### Phase 3 — Design (identique à la capture) — ✅ TERMINÉE (cases ci-dessous non mises à jour, voir DOSSIER-DE-REPRISE.md)
- ⬜ 3.1 Relever les couleurs, polices et espacements de la capture
- ⬜ 3.2 Thème sombre Cody (couleurs de l'éditeur et du code)
- ⬜ 3.3 Barre de titre (nom du projet, recherche, notifications, compte)
- ⬜ 3.4 Barre d'activités à gauche et explorateur en arbre avec icônes colorées
- ⬜ 3.5 Onglets, fil d'Ariane, zone de code
- ⬜ 3.6 Panneau du bas (Terminal, Problèmes, Sortie, Débogage, Console)
- ⬜ 3.7 Barre d'état
- ⬜ 3.8 Basculement thème clair / sombre
- ⬜ 3.9 Comparaison côte à côte avec la capture + corrections
- ⬜ 3.10 Vérification finale + rapport court

### Phase 4 — Cody Assistant (panneau IA) — ✅ TERMINÉE (voir DOSSIER-DE-REPRISE.md)
- ⬜ 4.1 Panneau à droite (ouvrir / fermer)
- ⬜ 4.2 Onglets Assistant · Chat · Codebase · Context
- ⬜ 4.3 Écran d'accueil et 4 actions rapides
- ⬜ 4.4 Zone de saisie (pièces jointes, images)
- ⬜ 4.5 Branchement d'un service d'IA (aucune donnée envoyée sans accord)
- ⬜ 4.6 Vérification finale + rapport court

### Phase 5 — Parité des fonctionnalités avec VS Code — ✅ TERMINÉE (voir DOSSIER-DE-REPRISE.md)
- ⬜ 5.1 Tester chaque section de `FEATURES.md`, une par une
- ⬜ 5.2 Corriger ce qui ne marche pas
- ⬜ 5.3 Cocher dans `FEATURES.md` uniquement ce qui est testé
- ⬜ 5.4 Vérification finale + rapport court

### Phase 6 — Extensions — ✅ TERMINÉE (voir DOSSIER-DE-REPRISE.md)
- ⬜ 6.1 Brancher Open VSX
- ⬜ 6.2 Étudier d'autres services de magasins d'extensions compatibles
- ⬜ 6.3 Tester installation / activation / désinstallation d'extensions courantes
- ⬜ 6.4 Vérification finale + rapport court

### Phase 7 — Sécurité — ✅ TERMINÉE (voir DOSSIER-DE-REPRISE.md)
- ⬜ 7.1 Chercher secrets et clés dans le code
- ⬜ 7.2 Contrôler les dépendances (failles connues)
- ⬜ 7.3 Retirer ou désactiver la télémétrie et les connexions Microsoft
- ⬜ 7.4 Contrôler les permissions et le mode « dossier non fiable »
- ⬜ 7.5 Corriger puis re-tester
- ⬜ 7.6 Rapport court

### Phase 8 — Paquets d'installation — ✅ TERMINÉE (voir DOSSIER-DE-REPRISE.md ; macOS non fait)
- ⬜ 8.1 Version Windows
- ⬜ 8.2 Version Linux
- ⬜ 8.3 Version macOS
- ⬜ 8.4 Test d'installation propre
- ⬜ 8.5 Vérification finale + rapport court

### Phase 9 — Publication GitHub — ⬜ À FAIRE (devenue phase 12 dans DOSSIER-DE-REPRISE.md)
- ⬜ 9.1 README clair
- ⬜ 9.2 Licence et crédits (MIT, mention de Microsoft)
- ⬜ 9.3 `FEATURES.md` à jour
- ⬜ 9.4 Guide pour les développeurs qui veulent contribuer
- ⬜ 9.5 Vérification finale + rapport court

---

## 6. Journal (le plus récent en haut)

| Date | Ce qui a été fait | Résultat |
|---|---|---|
| 2026-11-14 (soir) | Français par défaut sur la version installée : `build/cody/fetch-language-pack-fr.mjs` + `make-nls-fr.mjs --remplacer` (remplace `nls.messages.json` du paquet), étape ajoutée dans `cody-package.yml` (Windows et Linux) ; test `phase8-bureau.mjs` exige « Explorateur » / « mode restreint » et mesure la mémoire / les plantages. Windows : test bureau vert (capture lue : tout en français). Linux : vert aussi, mémoire totale 1287 Mo (le chiffre Windows n'a pas pu être relu) | ✅ Windows et Linux OK |
| 2026-11-14 | Phases 9–10 : améliorations développeurs, 5 remarques (carré, CodyCodeSetup, icônes, couleurs, licence), Release test-14, run web vert 43616456597 ; dossier de reprise écrit | ✅ OK |
| 2026-10-27 | Phase 4 terminée côté code : Cody Assistant (panneau, onglets, accueil, saisie, connexion IA avec accord) ; tests verts (run 40586277812) | ✅ OK |
| 2026-10-26 | Phase 3 terminée côté code : français, BRANCHES, soleil clair/sombre, tests verts (run 40411800007) | ✅ OK |
| 2026-10-24 | Phase 2 terminée : identité Cody Code, tests phase 1+2 verts (run 40094108059). Corrigés en route : manifest « Code- OSS », test phase 1 gêné par la page Welcome | ✅ OK |
| 2026-10-23 (nuit) | Contrôle final : 1 échec dû à une course critique dans le TEST (texte tapé avant l'affichage du fichier), corrigé ; relancé = succès (run 40036901572) avec droits GitHub réduits | ✅ OK |
| 2026-10-23 (nuit) | Phase 1 terminée : installation, compilation légère, serveur web et test d'écriture/sauvegarde OK sur GitHub Actions (run 40034501361). Contrôle sécurité : aucun secret dans nos fichiers, serveur de test en local seulement, droits GitHub réduits | ✅ OK |
| 2026-10-23 | Dépôt GitHub `cheikhb448/cody-code` relié ; code poussé sur `cody-main` ; LFS Copilot retiré ; workflow `cody-build.yml` ajouté et lancé | 🚧 résultat à lire |
| 2026-10-21 (soir) | Phase 1.1 : bibliothèques système installées (libxkbfile, libsecret, libkrb5…). `npm ci` échoue 4 fois : téléchargement refusé (403) sur electronjs.org / nodejs.org | ⛔ Bloqué, voir section 1 |
| 2026-10-21 (soir) | Phase 0 : clone de VS Code 1.144.0 (20 996 fichiers), licence MIT présente, branche `cody-main`, fichiers de suivi ajoutés et commités, Node 24.22.0 installé | OK |
| 2026-10-21 | Création de `WORKFLOW.md`, `FEATURES.md` et `Reprise.md` | OK |

## 7. Problèmes rencontrés
- Le Node de l'environnement (22) est trop ancien : le projet exige 24.22.0. Réglé en installant Node 24 dans `/home/claude/tools`.
- Bibliothèques système à installer avant `npm ci` : `libxkbfile-dev`, `libsecret-1-dev`, `libkrb5-dev` (seule `libx11-dev` est présente). À vérifier que `apt` fonctionne ici.
- Le dossier contient un `copilot_shim` et un `AGENTS.md` venant de Microsoft : à examiner en phase 2 / 7 (traces Microsoft et Copilot à retirer).

## 8. Décisions prises par Cheikh
- Nom : **Cody Code**.
- Design : **identique à la capture**.
- Extensions : **Open VSX** + services similaires.
- Travail **automatique et continu**, rapport seulement à la fin de chaque phase.


## État du 20 nov.
- Dépôt passé TEMPORAIREMENT en public (quota gratuit d'Actions épuisé le 19 nov). Constructions et tests tous verts (web, Windows, Linux) sur le commit 25d4763 ; Release test-24 (Windows zip + CodyCodeSetup.exe, Linux tar.gz).
- Phase 12 : 55/55 commandes essentielles, 25/35 souhaitées (manquent surtout des noms/contextes : Inspect Editor Tokens, Open User Tasks, Timeline/Outline focus, Add Function Breakpoint, Import Profile, Git View History).
- Prénom retiré des réglages par défaut ; aucun secret trouvé.
- À FAIRE : Cheikh remet le dépôt en privé (Settings > Danger Zone > Change visibility) ; je ne peux pas le faire. Prochaines constructions : le repasser en public (quota remis à zéro le 1er déc.).
- Ensuite : demander à Cheikh ses fonctionnalités en plus.

## 21 nov.
- 10 « commandes secondaires » traitées : 9 existaient sous un autre nom (test aligné), 1 ajoutée (Profils : Importer un profil). Phase 12 : 55/55 essentielles, 36/37 souhaitées (la dernière existe, test à corriger). Nouvelle Release (voir tag le plus récent). Dépôt TOUJOURS PUBLIC : Cheikh doit le remettre en privé.

## 29 nov. — Espace Cody (1re fonction « mieux que VS Code »)
- Extension intégrée `extensions/cody-space` (JS simple, sans compilation) : arborescence de fichiers de l'ordinateur (références, rien copié/supprimé), 9 affichages, courbes de langages (6 types), organisation intelligente avec annulation, doublons, introuvables, copie sans écrasement, export/import.
- Tests : phase 13 (calcul + courbes + vrai éditeur) VERTS ; version installée (Release test-26) contient l'extension et l'icône ; mémoire Windows 1107 Mo.
- Failles trouvées et corrigées pendant les tests : type de courbe imposé par la page (`__proto__`), nom renommé utilisé pour la copie/le langage, import acceptant des adresses http/command.
- Dépôt TOUJOURS PUBLIC : Cheikh doit le remettre en privé (Settings > Danger Zone). Quota Actions gratuit revient le 1er déc.
- Prochaine étape : Cheikh essaie test-26 puis donne les fonctionnalités suivantes.


## 2 déc. — Nettoyage des traces de VS Code + menu Aide (demande du 1er déc.)
- `build/cody/brand-text.mjs` remplace maintenant « VS Code » / « Visual Studio Code » aussi dans le code de l'interface (`out/**/*.js`), dans les extensions intégrées (JS, README, package.json) et recalcule les sommes de contrôle de `product.json` (sinon alerte « installation corrompue »). Les thèmes « VS Code Dark/Light » et les noms « … - Insiders » ne sont pas touchés. Phrases « Approuvé par Microsoft », « Parcourir Microsoft Marketplace », « service en ligne Microsoft » nettoyées ; lien « signaler un bug » → dépôt Cody.
- `product.json` : `cody.assistant.userName` vide ; ajout `documentationUrl`, `requestFeatureUrl` (menu Aide : Documentation, Proposer une fonctionnalité).
- `helpActions.ts` : nouvelle entrée « Signaler un problème » (ouvre les tickets du dépôt) ; retrait de « Ask @vscode » ; `chatSetupContributions.ts` : plus de « Utiliser les fonctionnalités d'IA avec Copilot gratuitement… » dans la palette.
- Archives : dossier racine renommé `Cody-Code-linux-x64` / `Cody-Code-win32-x64`.
- Test `phase8-bureau.mjs` : vérifie 0 « VS Code » (textes + code), pas d'alerte de corruption, menu Aide complet, pas de Copilot dans la palette.
- Audit « pannes » (app lancée sous xvfb) : aucun plantage, journaux propres (seule trace : « tunnel » de Microsoft non configuré, sans effet visible). Limites connues restantes : identifiants d'éditeur « vscode »/« ms-vscode » des extensions intégrées (non modifiables sans casser les extensions), Remote SSH/WSL et Settings Sync = services Microsoft absents.
- **Leçon :** ne JAMAIS modifier les fichiers `.html` / `webview/browser/pre/` (empreinte de sécurité) : une 1re version cassait tous les panneaux web ; le test de panneau web (`phase8`) l'empêche de revenir.
- **Résultat : tout vert** (web + Linux + Windows), Release **test-29**. 0 « VS Code » dans les textes et le code, menu Aide complet, plus de Copilot dans la palette.

## 4 déc. (soir) — Fin des points « à confirmer » (test-30)
- Vérifiés sur la version installée : couper/coller de l'explorateur (marchait déjà), expressions surveillées, Zen plein écran, profils, mémoire TypeScript, terminal sans suggestions. Titre de l'assistant non tronqué à 1366 et 1024 px ; plus de « Hello » ni « Layout » dans la barre d'état.
- Bug trouvé et corrigé : désactiver le mode « PC modeste » effaçait les réglages personnels (`codyLightMode.contribution.ts` : valeurs notées à l'activation, rendues à la désactivation ; un réglage changé à la main entre-temps est gardé).
- Nouveau test `cody-tests/phase14-bureau.mjs` (job Linux de `cody-package.yml`, qui se déclenche aussi sur `contrib/cody/**`).
- Commit `259c6b84` : web + paquets VERTS, TypeScript 0 erreur, Release **test-30** ; phases 8 et 14 rejouées en local sur test-30 : OK. Seul avertissement : le `.deb` facultatif (téléchargement refusé), déjà présent avant.
- Dépôt TOUJOURS PUBLIC (Cheikh doit le remettre en privé).

## 6–12 déc. — Chasse aux bugs « zone par zone » (demande de Cheikh) : TERMINÉE
Zones classées de la plus risquée à la moins risquée (cocher ✅ quand ciblée et testée) :
1. ✅ **Windows** (installateur réel) — NOUVEAU test `phase15-installateur.mjs` dans le job Windows : installer dans un dossier avec espace/accent, registre, PATH, associations, mise à jour par-dessus, `cody-code --version`, lancement + ouverture d'un dossier accentué, désinstallation. Tout OK sur GitHub (run `63cf5934`, Release test-33).
2. ✅ **Boutons « fantômes »** — vérifiés sur la version installée : pas de « Se connecter / Settings Sync / Tunnel / Copilot » dans la palette ni le menu Comptes. Restent 3 petits défauts cosmétiques NON corrigés (cœur de VS Code) : commande « Distant : afficher le menu d'utilisation à distance » (ne montre rien), menu Comptes avec « Gérez l'accès au modèle de langage… » et « Gérez les préférences du compte d'extension… » (inutiles sans compte).
3. ✅ **Textes** — BUG trouvé et corrigé : « VS Code » écrit avec une espace insécable par le paquet français n'était pas remplacé (ex. « Démarrage de VS Code », 39 textes). `brand-text.mjs` accepte maintenant les 3 sortes d'espaces ; `phase8-bureau.mjs` vérifie aussi la page de bienvenue. Vérifié sur test-32 (0 restant). Reste : ≈ 24 % de textes non traduits (paquet libre), textes anglais d'extensions tierces (« Publish to GitHub », « Material Icons: … »).
4. ✅ **GitHub par jeton + push/pull** — test `phase16-git-auth.mjs` (faux serveur Git avec mot de passe) : mauvais mot de passe refusé, bon mot de passe accepté, récupération d'un autre clone, aucun secret écrit dans le projet ni les fichiers de l'éditeur. Vert sur Linux ET Windows. (Message d'erreur de Git en anglais : limite connue.)
5. ✅ **Cody Assistant** — BUGS corrigés : une erreur du service (clé refusée 401/403, introuvable 404, limite 429, panne 5xx) affichait « Impossible de joindre le service » ; une réponse qui n'est pas du JSON passait pour une panne réseau ; le panneau pouvait rester bloqué sur « Cody réfléchit… » ; les messages d'erreur étaient renvoyés au service avec l'historique ; attente de 2 min trop courte pour un petit modèle local (maintenant 15 min en local). Test `phase17-assistant-erreurs.mjs` (vert).
6. ✅ **Espace Cody sur Windows** — test `phase18-espace-bureau.mjs` (Windows + Linux, dossier « Mon Site » dans `C:\cody-tmp\cody-p18 été\`) : ajout, arbre, sous-dossier accentué, par langage, courbes, organisation automatique (projet reconnu) + annulation, redémarrage (l'espace est retrouvé), ouverture d'un fichier. Vert sur les deux.
7. ✅ **Extensions Open VSX** — GROS BUG trouvé et corrigé : sur la version installée (bureau), AUCUNE extension ne pouvait s'installer (« La vérification de signature n'a pas été exécutée ») ; la version web, testée avant, ne l'avait pas. Cause : la vérification des signatures Microsoft, inutile avec Open VSX. Corrigé dans `extensionManagementService.ts` (sans réglage explicite : pas de vérification ; réglage `extensions.verifySignature` conservé, défaut `false`). Test `phase19-extensions-reelles.mjs` (Windows + Linux) : Prettier, ESLint, GitLens, YAML, EditorConfig, Intelephense (PHP), Material Icon Theme (déjà fourni), Error Lens, Todo Tree, Live Server → 10/10 installées, 10/10 actives, Prettier remet un fichier en forme, YAML signale l'erreur. Non testé : Python (l'extension de Microsoft n'est pas sur Open VSX).
- Autre correctif de tests : tests 8, 13 plus patients (bandeau « mode restreint » tardif sur Linux ; focus resté dans la page des courbes).
- **Résultat final : tout vert** (web + Linux + Windows) sur le commit `fb99ada1`, Release **test-43**. Contrôle sécurité : l'assistant affiche les réponses en texte pur (pas de HTML), l'Espace Cody échappe les noms, aucun secret dans les fichiers (phase 16), vérification de signature désactivée volontairement (Open VSX, téléchargement chiffré en https).
- Version à donner à Cheikh : Release **test-43**.

## 12–23 déc. — Mise à jour en un clic (demande de Cheikh)
- Nouvelle extension `extensions/cody-update/` (logique, réseau prudent, installation Windows par planificateur de tâches). Voir `REPRISE-NOUVELLE-DISCUSSION.md` §3.3 pour les règles (version « validée » = Release non marquée pré-version, empreinte sha256 obligatoire).
- Tests : `phase20-miseajour-unitaire.cjs` (vert) ; scénario de bout en bout dans `phase15-installateur.mjs` §5b (Windows) : proposition, refus d'un fichier altéré, confirmation OK ; fermeture/installation/réouverture en cours de confirmation (commit `7263dae3`).
- Pas encore dans une Release.
