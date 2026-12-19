// Déploie le contrat sur le noeud local et note son adresse pour cli.js.
const fs = require("fs");
const path = require("path");
const { ethers } = require("hardhat");

async function main() {
  // Le premier compte du noeud déploie le contrat : il devient donc l'admin.
  const contrat = await ethers.deployContract("EvaluationStage");
  await contrat.waitForDeployment();

  const adresse = await contrat.getAddress();
  fs.writeFileSync(path.join(__dirname, "../donnees/adresse-contrat.txt"), adresse);
  console.log("Contrat déployé à l'adresse", adresse);
  console.log("Admin :", await contrat.admin());
}

main().catch((erreur) => {
  console.error("Échec du déploiement :", erreur.message);
  process.exitCode = 1;
});
