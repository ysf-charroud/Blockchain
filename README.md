# Projet 19 : Système d'Évaluation de Stage

Projet pédagogique du module « Sécurité de données et Blockchain ».

Un smart contract suit un stage, de sa création au certificat final. Chaque étape est réservée à un acteur, et tout le monde peut vérifier qu'un certificat est authentique.

| Exigence | Où elle est réalisée |
|---|---|
| L'entreprise valide le stage | `validerStage` |
| L'encadrant valide le rapport | `validerRapport` |
| Attribution de la note | `attribuerNote` |
| Certificat final | `emettreCertificat`, `verifierCertificat` et `scripts/certificat.js` |

## Installation

Il faut [Node.js](https://nodejs.org) (projet testé avec la version 22) et une connexion Internet la première fois.

```
npm install
npm run compile
npm test
```

Les 26 tests doivent réussir.

> Utilisez `npm run ...` et non `npx hardhat ...`. Sous Windows, `npx` échoue si le chemin du dossier contient le caractère `&`.

## Démonstration rapide

```
npm run demo
```

Cette commande joue tout le scénario sur une blockchain temporaire : étapes normales, actions refusées, certificat falsifié et journal d'audit.

## Utilisation étape par étape

**Terminal 1** : démarrer la blockchain locale et laisser la fenêtre ouverte.

```
npm run noeud
```

**Terminal 2** : déployer le contrat.

```
npm run deployer
```

On peut ensuite utiliser la page web ou la ligne de commande. Les deux parlent au même contrat.

### Avec la page web

Ouvrir `interface/index.html` dans un navigateur (double-clic sur le fichier).

1. Choisir un acteur en haut de la page.
2. Cliquer sur l'action correspondante, de 1 à 6. Un rapport d'exemple se trouve dans `donnees/rapports/`.
3. Le certificat émis est téléchargé par le navigateur. Le choisir dans « Vérifier un certificat » pour le contrôler.

Après un nouveau `npm run deployer`, recharger la page.

### Avec la ligne de commande

```
node scripts/cli.js creer
node scripts/cli.js valider-stage 1
node scripts/cli.js soumettre-rapport 1 donnees/rapports/rapport-exemple.txt
node scripts/cli.js valider-rapport 1
node scripts/cli.js noter 1 15
node scripts/cli.js emettre-certificat 1
node scripts/cli.js verifier-certificat 1 donnees/certificats/certificat-1.json
node scripts/cli.js journal 1
```

`node scripts/cli.js` sans paramètre affiche toutes les commandes.

### Montrer la sécurité en direct

Dans la page web, il suffit de garder le mauvais acteur ou de cliquer sur une étape trop tôt. En ligne de commande :

- **Mauvais rôle** : `node scripts/cli.js creer --role etudiant` est refusé par le contrat.
- **Mauvais ordre** : créer un stage, puis lancer `noter` tout de suite. Le contrat répond « Etape incorrecte ».
- **Certificat falsifié** : copier `certificat-1.json`, changer la note dans la copie, puis lancer `verifier-certificat` sur cette copie.

### En cas de problème

| Message | Solution |
|---|---|
| `Noeud non démarré` | Lancer `npm run noeud` dans un autre terminal |
| `Contrat introuvable` ou `Contrat non déployé` | Lancer `npm run deployer`, puis recharger la page web |

Le nœud garde tout en mémoire. Après un redémarrage, il faut redéployer le contrat et recréer les stages.

## Organisation

```
contracts/EvaluationStage.sol   le smart contract
scripts/certificat.js           empreintes, signature et vérification (hors chaîne)
scripts/journal.js              affichage du journal d'audit
scripts/deployer.js             déploiement sur le noeud local
scripts/cli.js                  interface en ligne de commande
scripts/demo.js                 démonstration automatique
interface/                      page web (HTML, CSS, JavaScript)
test/                           tests du contrat et du certificat
donnees/                        fichiers stockés hors chaîne
docs/                           documentation
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md) : schémas et choix de conception
- [Explication du code](docs/EXPLICATION_CODE.md) : chaque fichier et chaque fonction
- [Questions du prof](docs/QUESTIONS_PROF.md) : 10 questions probables et leurs réponses
