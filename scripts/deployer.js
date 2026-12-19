// Déploie le contrat sur le noeud local et note son adresse pour le CLI et la page web.
const fs = require("fs");
const path = require("path");
const { ethers } = require("hardhat");

async function main() {
  // Le premier compte du noeud déploie le contrat : il devient donc l'admin.
  const contrat = await ethers.deployContract("EvaluationStage");
  await contrat.waitForDeployment();

  const adresse = await contrat.getAddress();
  fs.writeFileSync(path.join(__dirname, "../donnees/adresse-contrat.txt"), adresse);

  // La page web ne peut pas lire les fichiers du projet : on lui prépare un petit script
  // avec l'adresse du contrat et son ABI (la description de ses fonctions).
  const infos = { adresse, abi: JSON.parse(contrat.interface.formatJson()) };
  fs.writeFileSync(path.join(__dirname, "../interface/contrat.js"), `const CONTRAT = ${JSON.stringify(infos)};\n`);

  console.log("Contrat déployé à l'adresse", adresse);
  console.log("Admin :", await contrat.admin());
}

main().catch((erreur) => {
  console.error("Échec du déploiement :", erreur.message);
  process.exitCode = 1;
});
