// Démonstration complète en une commande : npm run demo
// Utilise une blockchain temporaire en mémoire (pas besoin de lancer le noeud).
const fs = require("fs");
const path = require("path");
const { ethers } = require("hardhat");
const { hacherFichier, creerCertificat, verifierCertificat } = require("./certificat");
const { afficherJournal } = require("./journal");

const RAPPORT = path.join(__dirname, "../donnees/rapports/rapport-exemple.txt");
const CERTIFICAT = path.join(__dirname, "../donnees/certificats/demo-certificat.json");
const CERTIFICAT_FALSIFIE = path.join(__dirname, "../donnees/certificats/demo-certificat-falsifie.json");
const NOMS = { etudiant: "Étudiant Exemple", entreprise: "Entreprise Exemple", encadrant: "Encadrant Exemple" };

const titre = (texte) => console.log(`\n=== ${texte} ===`);

// Tente une action interdite et affiche le refus du contrat.
async function doitEchouer(description, action) {
  try {
    await action();
  } catch (erreur) {
    // Hardhat place le message du require() entre apostrophes, à la fin du texte.
    const raison = erreur.message.match(/reverted with reason string '(.*)'/)?.[1];
    if (!raison) throw erreur; // autre erreur : ce n'est pas un refus du contrat
    return console.log(`[REFUSÉ] ${description} -> ${raison}`);
  }
  throw new Error(`Cette action aurait dû être refusée : ${description}`);
}

async function main() {
  const [admin, entreprise, etudiant, encadrant] = await ethers.getSigners();
  const contrat = await ethers.deployContract("EvaluationStage", admin);

  titre("1. L'admin crée le stage");
  await contrat.creerStage(etudiant.address, entreprise.address, encadrant.address);
  console.log("[OK] Stage n°1 créé");

  titre("2. L'entreprise valide le stage");
  await doitEchouer("L'étudiant valide son propre stage", () => contrat.connect(etudiant).validerStage(1));
  await contrat.connect(entreprise).validerStage(1);
  console.log("[OK] Stage validé");

  titre("3. L'étudiant soumet son rapport");
  await contrat.connect(etudiant).soumettreRapport(1, hacherFichier(RAPPORT));
  console.log("[OK] Empreinte enregistrée :", hacherFichier(RAPPORT));

  titre("4. L'encadrant valide le rapport");
  await doitEchouer("Noter avant de valider le rapport", () => contrat.connect(encadrant).attribuerNote(1, 15));
  await contrat.connect(encadrant).validerRapport(1);
  console.log("[OK] Rapport validé");

  titre("5. L'encadrant attribue la note");
  await doitEchouer("L'étudiant se note lui-même", () => contrat.connect(etudiant).attribuerNote(1, 20));
  await contrat.connect(encadrant).attribuerNote(1, 15);
  console.log("[OK] Note : 15/20");

  titre("6. L'encadrant signe et émet le certificat");
  await creerCertificat(contrat, 1, NOMS, encadrant, CERTIFICAT);
  await contrat.connect(encadrant).emettreCertificat(1, hacherFichier(CERTIFICAT));
  console.log(fs.readFileSync(CERTIFICAT, "utf8"));

  titre("7. Vérification du certificat original");
  console.log(await verifierCertificat(contrat, 1, CERTIFICAT));

  titre("8. Un fraudeur change la note de 15 à 18");
  const contenu = fs.readFileSync(CERTIFICAT, "utf8");
  fs.writeFileSync(CERTIFICAT_FALSIFIE, contenu.replace('"note": 15', '"note": 18'));
  console.log(await verifierCertificat(contrat, 1, CERTIFICAT_FALSIFIE));

  titre("9. Journal d'audit");
  await afficherJournal(contrat, 1);
}

main().catch((erreur) => {
  console.error(erreur);
  process.exitCode = 1;
});
