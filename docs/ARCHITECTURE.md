# Architecture

## Vue d'ensemble

Le projet a deux parties :

- **sur la chaîne** : le contrat `EvaluationStage`, qui applique les règles et garde les empreintes ;
- **hors chaîne** : les fichiers (rapport, certificat), les scripts et la page web qui les manipulent.

```mermaid
flowchart LR
    Acteurs["Admin, Entreprise,<br/>Étudiant, Encadrant"] --> CLI["scripts/cli.js"]
    Acteurs --> Page["interface/<br/>page web"]
    Page -->|"transactions et empreintes"| Contrat
    CLI --> Cert["scripts/certificat.js"]
    Cert --> Fichiers[("donnees/<br/>rapport et certificat")]
    CLI -->|"transactions et empreintes"| Contrat["Contrat EvaluationStage"]
    Contrat -->|"événements"| Journal["Journal d'audit"]
    subgraph HorsChaine["Hors chaîne"]
        CLI
        Page
        Cert
        Fichiers
    end
    subgraph SurChaine["Sur la chaîne"]
        Contrat
        Journal
    end
```

La page web et le CLI font la même chose. La page parle directement au nœud local, sans serveur web. Elle refait les calculs de `certificat.js` dans le navigateur, car une page ne peut pas lire les fichiers du projet. Les certificats ont le même format des deux côtés.

## Machine à états

Un stage avance toujours dans cet ordre, sans saut ni retour en arrière.

```mermaid
stateDiagram-v2
    state "Note" as EtatNote
    [*] --> Cree : Admin - creerStage
    Cree --> StageValide : Entreprise - validerStage
    StageValide --> RapportSoumis : Étudiant - soumettreRapport
    RapportSoumis --> RapportValide : Encadrant - validerRapport
    RapportValide --> EtatNote : Encadrant - attribuerNote
    EtatNote --> CertificatEmis : Encadrant - emettreCertificat si note >= 10
    EtatNote --> [*] : note < 10, pas de certificat
    CertificatEmis --> [*]
```

Dans le code, les noms n'ont pas d'accent car Solidity ne les accepte pas dans les identifiants.

## Flux de données

```mermaid
sequenceDiagram
    actor Admin
    actor Entreprise
    actor Etudiant as Étudiant
    actor Encadrant
    actor Verificateur as Vérificateur
    participant F as Fichiers (hors chaîne)
    participant C as Contrat (sur la chaîne)

    Admin->>C: creerStage(3 adresses)
    Entreprise->>C: validerStage(id)
    Etudiant->>F: conserve le rapport
    Etudiant->>C: soumettreRapport(id, hash du rapport)
    Encadrant->>C: validerRapport(id)
    Encadrant->>C: attribuerNote(id, note)
    C-->>Encadrant: note et hash du rapport
    Encadrant->>F: crée et signe le certificat
    Encadrant->>C: emettreCertificat(id, hash du certificat)
    Verificateur->>F: lit le certificat et recalcule son hash
    Verificateur->>C: verifierCertificat(id, hash)
    C-->>Verificateur: vrai ou faux
    Verificateur->>Verificateur: contrôle la signature de l'encadrant
```

## Qui peut faire quoi ?

| Action | Admin | Entreprise | Étudiant | Encadrant | Public |
|---|:-:|:-:|:-:|:-:|:-:|
| Créer un stage | ✔ | | | | |
| Valider le stage | | ✔ | | | |
| Soumettre le rapport | | | ✔ | | |
| Valider le rapport, noter, émettre le certificat | | | | ✔ | |
| Lire un stage, vérifier un certificat | ✔ | ✔ | ✔ | ✔ | ✔ |

L'entreprise, l'étudiant et l'encadrant sont ceux **de ce stage**. L'encadrant d'un autre stage est refusé.

## Où sont stockées les données ?

| Donnée | Emplacement | Raison |
|---|---|---|
| Rapport et certificat complets | Hors chaîne | Trop volumineux, donc coûteux, et personnels |
| Noms des participants | Hors chaîne | Vie privée : une donnée sur la chaîne ne s'efface pas |
| Empreintes (hash) | Sur la chaîne | Petites (32 octets), elles prouvent l'intégrité |
| Adresses et état | Sur la chaîne | Nécessaires au contrôle d'accès et à l'ordre des étapes |
| Note | Sur la chaîne | Le contrat doit vérifier la règle « note >= 10 » |

## Concepts de sécurité

| Concept | Réalisation |
|---|---|
| Intégrité | Empreinte keccak256 du rapport et du certificat |
| Authenticité | Signature numérique de l'encadrant dans le certificat |
| Contrôle d'accès | `onlyAdmin`, `onlyEntreprise`, `onlyEtudiant`, `onlyEncadrant` |
| Respect de l'ordre | `dansEtat` |
| Séparation des rôles | Trois adresses différentes obligatoires par stage |
| Traçabilité | Un événement par étape |

## Pourquoi le certificat a-t-il deux protections ?

| Situation | Intégrité (hash) | Authenticité (signature) |
|---|:-:|:-:|
| Certificat original | ✔ | ✔ |
| Note modifiée dans le fichier | ✘ | ✘ |
| Signé par une autre personne | ✔ | ✘ |
| Signé, mais jamais enregistré sur la chaîne | ✘ | ✔ |

Le hash prouve que le fichier est celui qui a été enregistré. La signature prouve qui a approuvé son contenu. Il faut les deux.

## Limites connues

- **La note est publique** pour toute personne ayant accès à la blockchain.
- **L'encadrant ne peut pas refuser un rapport** ni demander une correction. S'il ne le valide pas, le stage reste à l'état `RapportSoumis`.
- **Aucune erreur n'est corrigeable** : une note mal saisie ne peut pas être modifiée.
- **Les fichiers peuvent être perdus** : l'empreinte permet de vérifier un fichier, pas de le reconstituer.
- **Le lien entre une adresse et une personne réelle** repose sur la confiance accordée à l'admin.
- **Un seul nœud local** : il n'y a ni décentralisation ni vraie résistance à la falsification, contrairement à un réseau réel.
- **Les clés sont des clés de test** publiques, gardées par le nœud. Elles ne doivent jamais servir sur un vrai réseau.
