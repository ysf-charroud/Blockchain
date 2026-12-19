# Questions du prof

## 1. Pourquoi stocker le hash sur la chaîne, et pas le fichier ?

Pour deux raisons. Le coût : stocker un fichier entier sur une blockchain est très cher, alors qu'un hash fait 32 octets. La vie privée : une donnée sur la chaîne est lisible et ne s'efface pas. Le hash suffit pour prouver qu'un fichier n'a pas changé.

## 2. Pourquoi une blockchain plutôt qu'une base de données ?

Dans une base de données, l'administrateur peut changer une note sans laisser de trace. Ici, l'entreprise, l'étudiant, l'encadrant et l'université partagent les mêmes règles, et même l'admin ne peut pas modifier une note. Si une seule organisation était concernée et que tout le monde lui faisait confiance, une base de données suffirait.

## 3. Blockchain publique ou permissionnée ?

Pour un usage réel, nous choisirions une blockchain **permissionnée** : les participants sont connus (universités, entreprises), les données sont moins exposées et il n'y a pas de frais en cryptomonnaie publique. Une blockchain publique offre plus de décentralisation et une vérification ouverte à tous, mais la note serait visible par tout le monde. Notre projet utilise un simple nœud local, pour apprendre.

## 4. À quoi sert la signature si le hash est déjà sur la chaîne ?

Le hash prouve que le **fichier** n'a pas changé. La signature prouve que l'**encadrant** a approuvé son contenu, et elle reste dans le certificat. Un de nos tests le montre : un certificat signé par une autre personne passe le contrôle du hash, mais échoue au contrôle de la signature.

## 5. Comment le contrat sait-il qui l'appelle ?

Chaque transaction est signée avec la clé privée de son auteur. Le réseau vérifie cette signature et donne l'adresse au contrat dans `msg.sender`. Nos modifiers comparent cette adresse à celle enregistrée pour le stage.

## 6. Que se passe-t-il si une étape est faite dans le mauvais ordre ?

Le modifier `dansEtat` compare l'état du stage à l'état attendu. S'ils sont différents, `require` annule toute la transaction : rien n'est modifié et aucun événement n'est émis.

## 7. Que se passe-t-il si une clé privée est volée ?

Le voleur peut agir à la place de la victime, car le contrat ne voit que l'adresse. C'est une limite importante. En pratique, il faudrait protéger les clés (portefeuille matériel) et ajouter une fonction pour remplacer une adresse compromise. Nous ne l'avons pas fait, pour garder le contrat simple.

## 8. Les événements sont-ils la même chose que les données stockées ?

Non. Les données stockées (`storage`) donnent l'état actuel, et le contrat peut les relire. Les événements racontent l'historique : ils coûtent moins cher, mais le contrat ne peut pas les relire. Ils servent au journal d'audit, avec la date de chaque étape.

## 9. Quelles sont les limites du système ?

- La note est lisible sur la chaîne.
- L'encadrant ne peut pas refuser un rapport ni corriger une note.
- La blockchain garantit que les données n'ont pas changé, **pas qu'elles étaient vraies au départ**. Un encadrant malhonnête peut mettre une mauvaise note.
- Si un fichier est perdu, son hash ne permet pas de le récupérer.
- Avec un seul nœud local, il n'y a pas de décentralisation.

## 10. Comment pourrait-on améliorer le projet ?

- Permettre de refuser un rapport et d'en soumettre une nouvelle version.
- Stocker les fichiers chiffrés sur un système partagé comme IPFS.
- Ajouter une procédure de révocation du certificat en cas d'erreur.
- Garder la note hors chaîne et n'enregistrer qu'une preuve qu'elle est suffisante.
- Donner à chaque acteur son propre portefeuille, par exemple MetaMask.
