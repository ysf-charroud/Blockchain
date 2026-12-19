// Affiche le journal d'audit d'un stage : tous les événements émis par le contrat.
async function afficherJournal(contrat, id) {
  const evenements = await contrat.queryFilter("*", 0); // "*" = tous, depuis le bloc 0
  for (const evenement of evenements) {
    if (evenement.args.id !== BigInt(id)) continue; // événement d'un autre stage
    const bloc = await evenement.getBlock();
    const date = new Date(bloc.timestamp * 1000).toLocaleString("fr-FR");
    console.log(`  bloc ${bloc.number} | ${date} | ${evenement.eventName}`);
    for (const [nom, valeur] of Object.entries(evenement.args.toObject())) {
      if (nom !== "id") console.log(`      ${nom} : ${valeur}`);
    }
  }
}

module.exports = { afficherJournal };
