// Tests de la partie hors chaîne : de vrais fichiers, une vraie signature.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { expect } = require("chai");
const { ethers } = require("hardhat");
const { hacherFichier, creerCertificat, verifierCertificat } = require("../scripts/certificat");

const RAPPORT = path.join(__dirname, "../donnees/rapports/rapport-exemple.txt");
const NOMS = { etudiant: "Étudiant Exemple", entreprise: "Entreprise Exemple", encadrant: "Encadrant Exemple" };

describe("Certificat (hors chaîne)", function () {
  let contrat, entreprise, etudiant, encadrant, intrus, dossier, certificat;

  // Avant chaque test : un stage noté 15/20 et un dossier temporaire pour les fichiers.
  beforeEach(async function () {
    let admin;
    [admin, entreprise, etudiant, encadrant, intrus] = await ethers.getSigners();
    contrat = await ethers.deployContract("EvaluationStage", admin);
    await contrat.creerStage(etudiant.address, entreprise.address, encadrant.address);
    await contrat.connect(entreprise).validerStage(1);
    await contrat.connect(etudiant).soumettreRapport(1, hacherFichier(RAPPORT));
    await contrat.connect(encadrant).validerRapport(1);
    await contrat.connect(encadrant).attribuerNote(1, 15);

    dossier = fs.mkdtempSync(path.join(os.tmpdir(), "certificat-"));
    certificat = path.join(dossier, "certificat.json");
  });

  afterEach(function () {
    fs.rmSync(dossier, { recursive: true });
  });

  // Crée le certificat signé par "signataire" et enregistre son empreinte dans le contrat.
  async function emettre(signataire) {
    await creerCertificat(contrat, 1, NOMS, signataire, certificat);
    await contrat.connect(encadrant).emettreCertificat(1, hacherFichier(certificat));
  }

  // Remplace un texte dans un fichier, en vérifiant qu'il y était bien.
  function falsifier(chemin, avant, apres) {
    const contenu = fs.readFileSync(chemin, "utf8");
    expect(contenu).to.include(avant);
    fs.writeFileSync(chemin, contenu.replace(avant, apres));
  }

  it("le certificat original est valide et contient la note du contrat", async function () {
    await emettre(encadrant);
    expect(await verifierCertificat(contrat, 1, certificat))
      .to.deep.equal({ integrite: true, authenticite: true, valide: true });
    expect(JSON.parse(fs.readFileSync(certificat, "utf8")).donnees.note).to.equal(15);
  });

  it("une note falsifiée est détectée par le hash ET par la signature", async function () {
    await emettre(encadrant);
    falsifier(certificat, '"note": 15', '"note": 18');
    expect(await verifierCertificat(contrat, 1, certificat))
      .to.deep.equal({ integrite: false, authenticite: false, valide: false });
  });

  it("une signature qui n'est pas celle de l'encadrant est détectée", async function () {
    await emettre(intrus);
    expect(await verifierCertificat(contrat, 1, certificat))
      .to.deep.equal({ integrite: true, authenticite: false, valide: false });
  });

  it("un certificat signé mais jamais enregistré dans le contrat n'est pas valide", async function () {
    await creerCertificat(contrat, 1, NOMS, encadrant, certificat);
    expect(await verifierCertificat(contrat, 1, certificat))
      .to.deep.equal({ integrite: false, authenticite: true, valide: false });
  });

  it("un fichier illisible est refusé sans faire planter la vérification", async function () {
    await emettre(encadrant);
    fs.writeFileSync(certificat, "ceci n'est pas un certificat");
    expect((await verifierCertificat(contrat, 1, certificat)).valide).to.equal(false);
  });

  it("un rapport modifié est détecté", async function () {
    const copie = path.join(dossier, "rapport.txt");
    fs.copyFileSync(RAPPORT, copie);
    const { hashRapport } = await contrat.lireStage(1);
    expect(hacherFichier(copie)).to.equal(hashRapport);

    falsifier(copie, "Conclusion", "conclusion");
    expect(hacherFichier(copie)).to.not.equal(hashRapport);
  });
});
