// Partie HORS CHAÎNE du projet : empreintes de fichiers, création et vérification du certificat.
// Le contrat ne voit jamais les fichiers, seulement leurs empreintes.
const fs = require("fs");
const { ethers } = require("ethers");

// Calcule l'empreinte keccak256 d'un fichier (rapport ou certificat).
// Changer un seul octet du fichier donne une empreinte complètement différente.
function hacherFichier(chemin) {
  return ethers.keccak256(fs.readFileSync(chemin));
}

// Crée le certificat signé d'un stage noté et l'enregistre dans un fichier JSON.
// "noms" contient les noms des participants : ils restent hors chaîne (vie privée).
async function creerCertificat(contrat, id, noms, encadrant, chemin) {
  // La note et l'empreinte du rapport sont lues dans le contrat, pas saisies à la main.
  const stage = await contrat.lireStage(id);
  const donnees = {
    contrat: await contrat.getAddress(),
    stage: Number(id),
    etudiant: noms.etudiant,
    entreprise: noms.entreprise,
    encadrant: noms.encadrant,
    note: Number(stage.note),
    hashRapport: stage.hashRapport,
    date: new Date().toISOString().slice(0, 10), // AAAA-MM-JJ
  };

  // L'encadrant signe les données avec sa clé privée, puis on joint la signature.
  const signature = await encadrant.signMessage(JSON.stringify(donnees));
  fs.writeFileSync(chemin, JSON.stringify({ donnees, signature }, null, 2));
}

// Retrouve l'adresse qui a signé le certificat (null si le fichier est illisible).
function retrouverSignataire(chemin) {
  try {
    const { donnees, signature } = JSON.parse(fs.readFileSync(chemin, "utf8"));
    return ethers.verifyMessage(JSON.stringify(donnees), signature);
  } catch {
    return null;
  }
}

// Vérifie un certificat. Deux contrôles indépendants :
// - intégrité : l'empreinte du fichier est celle enregistrée dans le contrat ;
// - authenticité : le signataire est bien l'encadrant enregistré pour ce stage.
async function verifierCertificat(contrat, id, chemin) {
  const stage = await contrat.lireStage(id);
  const integrite = await contrat.verifierCertificat(id, hacherFichier(chemin));
  const authenticite = retrouverSignataire(chemin) === stage.encadrant;
  return { integrite, authenticite, valide: integrite && authenticite };
}

module.exports = { hacherFichier, creerCertificat, verifierCertificat };
