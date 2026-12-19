// Interface en ligne de commande : une commande par étape du stage.
// Utilisation : node scripts/cli.js <commande> [paramètres] [--role <acteur>]
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");
const { hacherFichier, creerCertificat, verifierCertificat } = require("./certificat");
const { afficherJournal } = require("./journal");

const DONNEES = path.join(__dirname, "../donnees");
const ETATS = ["Inexistant", "Cree", "StageValide", "RapportSoumis", "RapportValide", "Note", "CertificatEmis"];

// Chaque acteur utilise un des comptes de test fournis par le noeud Hardhat.
const COMPTES = { admin: 0, entreprise: 1, etudiant: 2, encadrant: 3 };
const NOMS = { etudiant: "Étudiant Exemple", entreprise: "Entreprise Exemple", encadrant: "Encadrant Exemple" };

const AIDE = `Commandes (dans l'ordre du stage) :
  creer                              l'admin crée un stage
  valider-stage <id>                 l'entreprise valide le stage
  soumettre-rapport <id> <fichier>   l'étudiant soumet son rapport
  valider-rapport <id>               l'encadrant valide le rapport
  noter <id> <note>                  l'encadrant attribue la note (0 à 20)
  emettre-certificat <id>            l'encadrant signe et émet le certificat

Consultation (ouverte à tous) :
  etat <id>                          affiche le stage
  journal <id>                       affiche le journal d'audit
  verifier-rapport <id> <fichier>    compare un rapport à son empreinte
  verifier-certificat <id> <fichier> vérifie un certificat

Option : --role <admin|entreprise|etudiant|encadrant>
  agit avec un autre compte, pour montrer que le contrat refuse.`;

// Se connecte au noeud local et au contrat déployé par deployer.js.
async function connecter() {
  const noeud = new ethers.JsonRpcProvider("http://127.0.0.1:8545", 31337, { staticNetwork: true });
  const fichierAdresse = path.join(DONNEES, "adresse-contrat.txt");
  const adresse = fs.existsSync(fichierAdresse) ? fs.readFileSync(fichierAdresse, "utf8") : ethers.ZeroAddress;

  // Le noeud garde tout en mémoire : s'il a redémarré, le contrat n'existe plus.
  if ((await noeud.getCode(adresse)) === "0x") {
    throw new Error("Contrat introuvable. Lancez d'abord : npm run deployer");
  }
  const { abi } = require("../artifacts/contracts/EvaluationStage.sol/EvaluationStage.json");
  return { noeud, contrat: new ethers.Contract(adresse, abi, noeud) };
}

async function main() {
  const { values, positionals } = require("util").parseArgs({
    options: { role: { type: "string" } },
    allowPositionals: true,
  });
  const [commande, id, parametre] = positionals;

  // Nombre de paramètres attendus par chaque commande.
  const attendus = {
    creer: 0, "valider-stage": 1, "soumettre-rapport": 2, "valider-rapport": 1, noter: 2, "emettre-certificat": 1,
    etat: 1, journal: 1, "verifier-rapport": 2, "verifier-certificat": 2,
  };
  if (attendus[commande] !== positionals.length - 1) return console.log(AIDE);
  if (values.role && !(values.role in COMPTES)) return console.log(AIDE);

  const { noeud, contrat } = await connecter();
  // Donne le compte d'un acteur (ou celui demandé avec --role).
  const compte = (acteur) => noeud.getSigner(COMPTES[values.role ?? acteur]);

  if (commande === "creer") {
    const adresse = async (acteur) => (await noeud.getSigner(COMPTES[acteur])).address;
    const tx = await contrat.connect(await compte("admin"))
      .creerStage(await adresse("etudiant"), await adresse("entreprise"), await adresse("encadrant"));
    await tx.wait(); // attend que la transaction soit dans un bloc
    console.log(`[OK] Stage n°${await contrat.nombreStages()} créé.`);
  }

  if (commande === "valider-stage") {
    const tx = await contrat.connect(await compte("entreprise")).validerStage(id);
    await tx.wait();
    console.log("[OK] Stage validé par l'entreprise.");
  }

  if (commande === "soumettre-rapport") {
    const hash = hacherFichier(parametre);
    const tx = await contrat.connect(await compte("etudiant")).soumettreRapport(id, hash);
    await tx.wait();
    console.log("[OK] Rapport soumis. Empreinte enregistrée :", hash);
  }

  if (commande === "valider-rapport") {
    const tx = await contrat.connect(await compte("encadrant")).validerRapport(id);
    await tx.wait();
    console.log("[OK] Rapport validé par l'encadrant.");
  }

  if (commande === "noter") {
    const tx = await contrat.connect(await compte("encadrant")).attribuerNote(id, parametre);
    await tx.wait();
    console.log(`[OK] Note attribuée : ${parametre}/20.`);
  }

  if (commande === "emettre-certificat") {
    const encadrant = await compte("encadrant");
    const contratEncadrant = contrat.connect(encadrant);
    // Simulation gratuite : si le contrat refuse, on s'arrête avant d'écrire le fichier.
    await contratEncadrant.emettreCertificat.staticCall(id, ethers.id("simulation"));

    const chemin = path.join(DONNEES, "certificats", `certificat-${id}.json`);
    await creerCertificat(contrat, id, NOMS, encadrant, chemin);
    const tx = await contratEncadrant.emettreCertificat(id, hacherFichier(chemin));
    await tx.wait();
    console.log("[OK] Certificat signé et émis :", path.relative(process.cwd(), chemin));
  }

  if (commande === "etat") {
    const stage = await contrat.lireStage(id);
    console.log(`Stage n°${id} : ${ETATS[stage.etat]}`);
    console.log("  étudiant        :", stage.etudiant);
    console.log("  entreprise      :", stage.entreprise);
    console.log("  encadrant       :", stage.encadrant);
    console.log("  note            :", stage.etat >= 5n ? `${stage.note}/20` : "pas encore attribuée");
    console.log("  hash rapport    :", stage.hashRapport);
    console.log("  hash certificat :", stage.hashCertificat);
  }

  if (commande === "journal") await afficherJournal(contrat, id);

  if (commande === "verifier-rapport") {
    const { hashRapport } = await contrat.lireStage(id);
    const identique = hacherFichier(parametre) === hashRapport;
    console.log(identique ? "[OK] Rapport authentique." : "[ALERTE] Ce fichier n'est pas le rapport soumis.");
  }

  if (commande === "verifier-certificat") {
    const { integrite, authenticite, valide } = await verifierCertificat(contrat, id, parametre);
    console.log("Intégrité (empreinte du fichier)        :", integrite ? "OK" : "ÉCHEC");
    console.log("Authenticité (signature de l'encadrant) :", authenticite ? "OK" : "ÉCHEC");
    console.log(valide ? "[OK] Certificat valide." : "[ALERTE] Certificat NON valide.");
  }
}

main().catch((erreur) => {
  // "reason" contient le message du require() quand c'est le contrat qui refuse.
  if (erreur.reason) console.error("[REFUSÉ par le contrat]", erreur.reason);
  else if (erreur.code === "ECONNREFUSED") console.error("[ERREUR] Noeud non démarré. Lancez d'abord : npm run noeud");
  else console.error("[ERREUR]", erreur.shortMessage ?? erreur.message);
  process.exitCode = 1;
});
