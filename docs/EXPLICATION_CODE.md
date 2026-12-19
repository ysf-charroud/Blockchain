# Explication du code

Ce document explique chaque fichier et chaque fonction, pour préparer la présentation.

## Vocabulaire

- **Hash (empreinte)** : résultat de taille fixe calculé à partir d'un fichier. Le moindre changement du fichier donne une empreinte différente, et on ne peut pas retrouver le fichier à partir d'elle.
- **Adresse** : identifiant public d'un compte, obtenu à partir de sa clé publique.
- **Clé privée** : secret du compte. Elle sert à signer.
- **Transaction** : appel signé qui modifie la blockchain. Elle coûte du gaz.
- **Événement** : message que le contrat écrit dans le journal de la blockchain.

## 1. `contracts/EvaluationStage.sol`

### Les données

- **`enum Etat`** : liste des étapes, numérotées à partir de 0. `Inexistant` est en premier, car Solidity remplit de zéros tout ce qui n'a pas été écrit. Un stage jamais créé est donc `Inexistant`.
- **`struct Stage`** : la fiche d'un stage (trois adresses, état, note, deux empreintes).
- **`NOTE_MAX`, `NOTE_MIN_CERTIFICAT`** : constantes 20 et 10, pour ne pas laisser de nombres sans explication dans le code.
- **`admin`** : adresse de l'université. `immutable` signifie qu'elle est fixée au déploiement et ne change plus.
- **`nombreStages`** : compteur, qui sert aussi de numéro aux stages.
- **`mapping stages`** : retrouve une fiche à partir de son numéro. `private` empêche les autres contrats de la lire directement, mais ne cache rien : toute donnée sur la chaîne est lisible.

### Les modifiers

Un modifier est un contrôle exécuté avant la fonction. Le symbole `_;` indique où le code de la fonction s'exécute.

- **`onlyAdmin`, `onlyEntreprise(id)`, `onlyEtudiant(id)`, `onlyEncadrant(id)`** : comparent `msg.sender`, le compte qui appelle, à l'adresse enregistrée.
- **`dansEtat(id, attendu)`** : vérifie que le stage est à la bonne étape.

Si un `require` échoue, toute la transaction est annulée (`revert`) et aucune donnée ne change.

### Les fonctions

| Fonction | Acteur | Ce qu'elle fait |
|---|---|---|
| `constructor` | Celui qui déploie | Enregistre l'admin |
| `creerStage` | Admin | Refuse les adresses vides ou identiques, puis crée la fiche |
| `validerStage` | Entreprise | Passe à `StageValide` |
| `soumettreRapport` | Étudiant | Enregistre l'empreinte du rapport |
| `validerRapport` | Encadrant | Passe à `RapportValide` |
| `attribuerNote` | Encadrant | Refuse une note supérieure à 20, puis l'enregistre |
| `emettreCertificat` | Encadrant | Exige une note d'au moins 10, puis enregistre l'empreinte du certificat |
| `verifierCertificat` | Tout le monde | Compare une empreinte à celle enregistrée |
| `lireStage` | Tout le monde | Renvoie la fiche du stage |

Les fonctions des étapes 2 à 6 suivent le même modèle : vérifier le rôle, vérifier l'état, enregistrer, changer d'état, émettre un événement.

Il n'y a pas de contrôle « note >= 0 » : le type `uint8` ne peut pas être négatif.

Les deux dernières fonctions sont `view` : elles lisent sans modifier. Appelées depuis un script, elles sont gratuites.

## 2. `scripts/certificat.js`

- **`hacherFichier(chemin)`** : lit les octets du fichier et calcule leur empreinte keccak256.
- **`creerCertificat(contrat, id, noms, encadrant, chemin)`** :
  1. lit la note et l'empreinte du rapport dans le contrat ;
  2. rassemble les données du certificat ;
  3. transforme ces données en texte avec `JSON.stringify` et les fait signer par l'encadrant ;
  4. écrit les données et la signature dans un fichier JSON.
- **`retrouverSignataire(chemin)`** : `verifyMessage` calcule l'adresse du signataire à partir des données et de la signature. Si les données ont changé, l'adresse obtenue est différente. Un fichier illisible donne `null`.
- **`verifierCertificat(contrat, id, chemin)`** : contrôle l'intégrité (empreinte) et l'authenticité (signataire). Le certificat est valide si les deux contrôles réussissent.

**Pourquoi signer avant de calculer l'empreinte ?** L'empreinte enregistrée est celle du fichier complet. La signature doit donc déjà s'y trouver.

## 3. `scripts/journal.js`

**`afficherJournal(contrat, id)`** demande au nœud tous les événements du contrat depuis le bloc 0. Elle garde ceux du stage demandé et affiche leur bloc, leur date et leur contenu.

## 4. `scripts/deployer.js`

Déploie le contrat avec le premier compte du nœud, qui devient l'admin. L'adresse du contrat est écrite dans `donnees/adresse-contrat.txt` pour que `cli.js` la retrouve. Le script crée aussi `interface/contrat.js`, qui donne à la page web l'adresse et l'ABI du contrat.

## 5. `scripts/cli.js`

- **`COMPTES`** : associe chaque acteur à un compte de test du nœud.
- **`connecter()`** : se connecte au nœud, lit l'adresse du contrat et vérifie qu'un contrat existe à cette adresse. L'**ABI** est la description des fonctions du contrat, produite par la compilation.
- **`main()`** : lit la commande, vérifie le nombre de paramètres, puis exécute le bloc `if` correspondant.
- **`tx.wait()`** : attend que la transaction soit dans un bloc.
- **`--role`** : utilise un autre compte, pour montrer que le contrat refuse.
- **`staticCall`** dans `emettre-certificat` : simule l'appel sans rien modifier. Si le contrat refuse, aucun fichier n'est écrit, et un certificat déjà émis n'est pas remplacé.
- **`main().catch(...)`** : affiche un message clair en cas d'erreur.

Le CLI n'applique **aucune règle de sécurité** lui-même. C'est toujours le contrat qui refuse : modifier le CLI ne permettrait donc pas de tricher.

## 6. `scripts/demo.js`

Joue tout le scénario sur une blockchain en mémoire. **`doitEchouer`** tente une action interdite et affiche la raison du refus. Si l'action réussissait, la démo s'arrêterait avec une erreur.

Dans le journal de la démo, certains numéros de bloc manquent. Ces blocs contiennent les transactions refusées, qui n'émettent aucun événement.

## 7. La page web (`interface/`)

- **`index.html`** : la structure de la page (listes, boutons, champs de fichier).
- **`style.css`** : les couleurs et la mise en page, sans aucune logique.
- **`contrat.js`** : fichier généré par `npm run deployer`.
- **`app.js`** : relie les boutons au contrat.

Les fonctions de `app.js` :

| Fonction | Ce qu'elle fait |
|---|---|
| `connecter` | Se connecte au nœud et vérifie que le contrat existe |
| `afficherMessage`, `creerBalise` | Affichent du texte. `textContent` n'interprète pas le HTML, ce qui évite l'injection de code (XSS) |
| `afficherListe` | Remplit la liste des stages |
| `afficherStage` | Affiche l'avancement et les informations du stage |
| `afficherJournal` | Affiche les événements, comme `scripts/journal.js` |
| `lireFichier` | Lit les octets d'un fichier choisi, sans l'envoyer nulle part |
| `telecharger` | Propose le certificat en téléchargement |
| `ACTIONS` | Une fonction par bouton, de 1 à 6 |
| `executer` | Lance une action avec le compte de l'acteur choisi et affiche le résultat |
| `afficherErreur` | Affiche la raison du refus |
| `retrouverSignataire`, `verifier` | Mêmes contrôles que dans `certificat.js` |
| `demarrer` | Se connecte, affiche le stage et active les boutons |

Les boutons ne sont jamais désactivés. Cela montre que la sécurité vient du contrat, pas de la page.

La liste des acteurs n'est **pas une vraie connexion** : elle choisit un des comptes de test du nœud. En réalité, chaque acteur utiliserait son propre portefeuille, par exemple MetaMask.

## 8. Les tests

- **`test/EvaluationStage.test.js`** (20 tests) : déroulement normal, mauvais rôles, mauvais ordre, valeurs refusées, intégrité.
- **`test/certificat.test.js`** (6 tests) : vrais fichiers et vraies signatures, avec note falsifiée, mauvais signataire, certificat non enregistré, fichier illisible et rapport modifié.

`beforeEach` crée un contrat neuf avant chaque test : les tests ne dépendent pas les uns des autres.

## 9. Les fichiers de configuration

- **`hardhat.config.js`** : version du compilateur Solidity et chargement des outils Hardhat.
- **`package.json`** : dépendances et commandes `npm run`. Les commandes lancent Hardhat avec `node`, car le raccourci habituel échoue sous Windows si le chemin contient `&`.
- **`.gitattributes`** : empêche Git de modifier les fins de ligne dans `donnees/`, ce qui changerait les empreintes.
- **`.gitignore`** : exclut les fichiers générés et les dépendances.
