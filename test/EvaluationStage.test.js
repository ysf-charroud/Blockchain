// Tests du contrat EvaluationStage.
// Chaque test repart d'un contrat neuf, sur une blockchain temporaire en mémoire.
const { expect } = require("chai");
const { ethers } = require("hardhat");
// Ajoute à Chai les vérifications "emit" et "revertedWith". Le toolbox le fait déjà, mais
// sous Windows ce chargement est perdu si le terminal est ouvert dans "c:\" au lieu de "C:\".
require("@nomicfoundation/hardhat-chai-matchers");

// Numéros des états, dans le même ordre que l'enum Etat du contrat.
const ETAT = { Inexistant: 0, Cree: 1, StageValide: 2, RapportSoumis: 3, RapportValide: 4, Note: 5, CertificatEmis: 6 };

// Calcule l'empreinte keccak256 d'un texte.
const hacher = (texte) => ethers.keccak256(ethers.toUtf8Bytes(texte));

const RAPPORT = "Contenu du rapport de stage";
const CERTIFICAT = '{"stage":1,"note":15}';

describe("EvaluationStage", function () {
  let contrat, admin, entreprise, etudiant, encadrant, intrus;

  // Avant chaque test : déployer le contrat et créer le stage n°1.
  beforeEach(async function () {
    [admin, entreprise, etudiant, encadrant, intrus] = await ethers.getSigners();
    contrat = await ethers.deployContract("EvaluationStage");
    await contrat.creerStage(etudiant.address, entreprise.address, encadrant.address);
  });

  // Fait avancer le stage n°1 jusqu'à l'état demandé.
  async function avancerJusqua(etat, note = 15) {
    if (etat >= ETAT.StageValide) await contrat.connect(entreprise).validerStage(1);
    if (etat >= ETAT.RapportSoumis) await contrat.connect(etudiant).soumettreRapport(1, hacher(RAPPORT));
    if (etat >= ETAT.RapportValide) await contrat.connect(encadrant).validerRapport(1);
    if (etat >= ETAT.Note) await contrat.connect(encadrant).attribuerNote(1, note);
    if (etat >= ETAT.CertificatEmis) await contrat.connect(encadrant).emettreCertificat(1, hacher(CERTIFICAT));
  }

  describe("Déroulement normal", function () {
    it("va de la création au certificat, avec un événement à chaque étape", async function () {
      await expect(contrat.creerStage(etudiant.address, entreprise.address, encadrant.address))
        .to.emit(contrat, "StageCree").withArgs(2, etudiant.address, entreprise.address, encadrant.address);
      await expect(contrat.connect(entreprise).validerStage(2))
        .to.emit(contrat, "StageValideParEntreprise").withArgs(2, entreprise.address);
      await expect(contrat.connect(etudiant).soumettreRapport(2, hacher(RAPPORT)))
        .to.emit(contrat, "RapportDepose").withArgs(2, etudiant.address, hacher(RAPPORT));
      await expect(contrat.connect(encadrant).validerRapport(2))
        .to.emit(contrat, "RapportValideParEncadrant").withArgs(2, encadrant.address);
      await expect(contrat.connect(encadrant).attribuerNote(2, 15))
        .to.emit(contrat, "NoteAttribuee").withArgs(2, encadrant.address, 15);
      await expect(contrat.connect(encadrant).emettreCertificat(2, hacher(CERTIFICAT)))
        .to.emit(contrat, "CertificatFinalEmis").withArgs(2, encadrant.address, hacher(CERTIFICAT));

      const stage = await contrat.lireStage(2);
      expect(stage.etat).to.equal(ETAT.CertificatEmis);
      expect(stage.note).to.equal(15);
    });
  });

  describe("Contrôle d'accès : un mauvais rôle est refusé", function () {
    it("seul l'admin crée un stage", async function () {
      await expect(contrat.connect(intrus).creerStage(etudiant.address, entreprise.address, encadrant.address))
        .to.be.revertedWith("Reserve a l'admin");
    });

    it("seule l'entreprise du stage le valide", async function () {
      await expect(contrat.connect(etudiant).validerStage(1)).to.be.revertedWith("Reserve a l'entreprise du stage");
    });

    it("seul l'étudiant du stage soumet le rapport", async function () {
      await avancerJusqua(ETAT.StageValide);
      await expect(contrat.connect(intrus).soumettreRapport(1, hacher(RAPPORT)))
        .to.be.revertedWith("Reserve a l'etudiant du stage");
    });

    it("seul l'encadrant du stage valide le rapport", async function () {
      await avancerJusqua(ETAT.RapportSoumis);
      await expect(contrat.connect(etudiant).validerRapport(1)).to.be.revertedWith("Reserve a l'encadrant du stage");
    });

    it("seul l'encadrant du stage attribue la note", async function () {
      await avancerJusqua(ETAT.RapportValide);
      await expect(contrat.connect(etudiant).attribuerNote(1, 20)).to.be.revertedWith("Reserve a l'encadrant du stage");
    });

    it("seul l'encadrant du stage émet le certificat", async function () {
      await avancerJusqua(ETAT.Note);
      await expect(contrat.connect(admin).emettreCertificat(1, hacher(CERTIFICAT)))
        .to.be.revertedWith("Reserve a l'encadrant du stage");
    });

    it("l'encadrant d'un autre stage est refusé", async function () {
      // "intrus" est un vrai encadrant, mais du stage n°2 seulement.
      await contrat.creerStage(etudiant.address, entreprise.address, intrus.address);
      await avancerJusqua(ETAT.RapportSoumis);
      await expect(contrat.connect(intrus).validerRapport(1)).to.be.revertedWith("Reserve a l'encadrant du stage");
    });
  });

  describe("Ordre des étapes : une étape au mauvais moment est refusée", function () {
    it("pas de rapport avant la validation du stage", async function () {
      await expect(contrat.connect(etudiant).soumettreRapport(1, hacher(RAPPORT))).to.be.revertedWith("Etape incorrecte");
    });

    it("pas de validation avant la soumission du rapport", async function () {
      await avancerJusqua(ETAT.StageValide);
      await expect(contrat.connect(encadrant).validerRapport(1)).to.be.revertedWith("Etape incorrecte");
    });

    it("pas de note avant la validation du rapport", async function () {
      await avancerJusqua(ETAT.RapportSoumis);
      await expect(contrat.connect(encadrant).attribuerNote(1, 15)).to.be.revertedWith("Etape incorrecte");
    });

    it("pas de certificat avant la note", async function () {
      await avancerJusqua(ETAT.RapportValide);
      await expect(contrat.connect(encadrant).emettreCertificat(1, hacher(CERTIFICAT)))
        .to.be.revertedWith("Etape incorrecte");
    });

    it("pas de retour en arrière : stage, rapport et note ne sont plus modifiables", async function () {
      await avancerJusqua(ETAT.Note);
      await expect(contrat.connect(entreprise).validerStage(1)).to.be.revertedWith("Etape incorrecte");
      await expect(contrat.connect(etudiant).soumettreRapport(1, hacher("autre"))).to.be.revertedWith("Etape incorrecte");
      await expect(contrat.connect(encadrant).attribuerNote(1, 20)).to.be.revertedWith("Etape incorrecte");
    });
  });

  describe("Valeurs refusées", function () {
    it("une adresse vide ou deux rôles pour la même personne", async function () {
      await expect(contrat.creerStage(ethers.ZeroAddress, entreprise.address, encadrant.address))
        .to.be.revertedWith("Adresse vide");
      await expect(contrat.creerStage(etudiant.address, entreprise.address, etudiant.address))
        .to.be.revertedWith("Roles non distincts");
    });

    it("une note supérieure à 20 (mais 0 et 20 sont acceptés)", async function () {
      await contrat.creerStage(etudiant.address, entreprise.address, encadrant.address);
      await contrat.connect(entreprise).validerStage(2);
      await contrat.connect(etudiant).soumettreRapport(2, hacher(RAPPORT));
      await contrat.connect(encadrant).validerRapport(2);
      await avancerJusqua(ETAT.RapportValide);

      await expect(contrat.connect(encadrant).attribuerNote(1, 21)).to.be.revertedWith("Note superieure a 20");
      await contrat.connect(encadrant).attribuerNote(1, 20);
      await contrat.connect(encadrant).attribuerNote(2, 0);
    });

    it("un certificat avec 9/20", async function () {
      await avancerJusqua(ETAT.Note, 9);
      await expect(contrat.connect(encadrant).emettreCertificat(1, hacher(CERTIFICAT)))
        .to.be.revertedWith("Note insuffisante");
    });

    it("un certificat avec 10/20 est accepté", async function () {
      await avancerJusqua(ETAT.CertificatEmis, 10);
      expect((await contrat.lireStage(1)).etat).to.equal(ETAT.CertificatEmis);
    });
  });

  describe("Intégrité : une modification est détectée", function () {
    it("un rapport modifié n'a plus la même empreinte", async function () {
      await avancerJusqua(ETAT.RapportSoumis);
      const stage = await contrat.lireStage(1);
      expect(stage.hashRapport).to.equal(hacher(RAPPORT));
      expect(stage.hashRapport).to.not.equal(hacher(RAPPORT + "."));
    });

    it("le certificat original est reconnu, le certificat modifié est rejeté", async function () {
      await avancerJusqua(ETAT.CertificatEmis);
      expect(await contrat.verifierCertificat(1, hacher(CERTIFICAT))).to.equal(true);
      expect(await contrat.verifierCertificat(1, hacher(CERTIFICAT.replace("15", "18")))).to.equal(false);
    });

    it("aucun certificat n'est reconnu avant son émission, même avec un hash vide", async function () {
      expect(await contrat.verifierCertificat(1, ethers.ZeroHash)).to.equal(false);
    });
  });
});
