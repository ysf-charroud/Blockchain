// Interface web : relie les boutons de la page aux fonctions du contrat.
// Aucune règle de sécurité ici : c'est toujours le contrat qui accepte ou refuse.

// Les étapes, dans le même ordre que l'enum Etat du contrat (0 = Inexistant).
const ETATS = ["Inexistant", "Créé", "Stage validé", "Rapport soumis", "Rapport validé", "Noté", "Certificat émis"];
const NOTE = 5; // numéro de l'état "Noté"

// Mêmes comptes de test et mêmes noms que dans scripts/cli.js.
const COMPTES = { admin: 0, entreprise: 1, etudiant: 2, encadrant: 3 };
const NOMS = { etudiant: "Étudiant Exemple", entreprise: "Entreprise Exemple", encadrant: "Encadrant Exemple" };

const element = (id) => document.getElementById(id);
const stageChoisi = () => element("stage").value || "0"; // 0 = aucun stage

let noeud, contrat;

// ---------- Connexion ----------

async function connecter() {
  // CONTRAT vient de contrat.js, créé par "npm run deployer".
  if (typeof CONTRAT === "undefined") throw new Error("Contrat non déployé. Lancez : npm run deployer, puis rechargez la page.");

  // cacheTimeout: -1 -> toujours relire la blockchain, jamais une réponse gardée en mémoire.
  noeud = new ethers.JsonRpcProvider("http://127.0.0.1:8545", 31337, { staticNetwork: true, cacheTimeout: -1 });
  if ((await noeud.getCode(CONTRAT.adresse)) === "0x") {
    throw new Error("Contrat introuvable : le noeud a redémarré. Lancez : npm run deployer, puis rechargez la page.");
  }
  contrat = new ethers.Contract(CONTRAT.adresse, CONTRAT.abi, noeud);
}

// ---------- Affichage ----------

function afficherMessage(texte, type) {
  element("message").textContent = texte;
  element("message").className = type;
}

// Crée une balise avec du texte. textContent n'interprète jamais le HTML.
function creerBalise(nom, texte, classe = "") {
  const balise = document.createElement(nom);
  balise.textContent = texte;
  balise.className = classe;
  return balise;
}

// Remplit la liste des stages, en gardant le choix actuel si possible.
async function afficherListe(choix = element("stage").value) {
  const nombre = Number(await contrat.nombreStages());
  const options = [];
  for (let id = 1; id <= nombre; id++) options.push(new Option(`Stage n°${id}`, id));
  element("stage").replaceChildren(...options);
  if (choix) element("stage").value = choix;
}

// Affiche l'avancement, les informations et le journal du stage choisi.
async function afficherStage() {
  const id = stageChoisi();
  const stage = await contrat.lireStage(id);
  const etat = Number(stage.etat);

  const etapes = ETATS.slice(1).map((nom, i) => {
    const numero = i + 1;
    return creerBalise("li", nom, numero === etat ? "actuel" : numero < etat ? "fait" : "");
  });
  element("progression").replaceChildren(...etapes);

  const details = etat === 0 ? { Stage: "aucun stage créé" } : {
    "Étudiant": stage.etudiant,
    "Entreprise": stage.entreprise,
    "Encadrant": stage.encadrant,
    "Note": etat >= NOTE ? `${stage.note}/20` : "pas encore attribuée",
    "Hash du rapport": etat >= 3 ? stage.hashRapport : "aucun",
    "Hash du certificat": etat >= 6 ? stage.hashCertificat : "aucun",
  };
  element("details").replaceChildren(
    ...Object.entries(details).flatMap(([nom, valeur]) => [creerBalise("dt", nom), creerBalise("dd", valeur)]));

  await afficherJournal(id);
}

// Affiche les événements émis par le contrat pour ce stage.
async function afficherJournal(id) {
  const lignes = [];
  for (const evenement of await contrat.queryFilter("*", 0)) {
    if (evenement.args.id !== BigInt(id)) continue; // événement d'un autre stage
    const bloc = await evenement.getBlock();
    const date = new Date(bloc.timestamp * 1000).toLocaleString("fr-FR");
    const ligne = creerBalise("li", `${evenement.eventName} (bloc ${bloc.number}, ${date})`);
    for (const [nom, valeur] of Object.entries(evenement.args.toObject())) {
      if (nom !== "id") ligne.append(creerBalise("small", `${nom} : ${valeur}`));
    }
    lignes.push(ligne);
  }
  element("journal").replaceChildren(...lignes);
}

// ---------- Fichiers ----------

// Lit les octets du fichier choisi par l'utilisateur.
async function lireFichier(idChamp) {
  const fichier = element(idChamp).files[0];
  if (!fichier) throw new Error("Choisissez d'abord un fichier.");
  return new Uint8Array(await fichier.arrayBuffer());
}

// Prépare le lien de téléchargement du certificat et lance le téléchargement.
function telecharger(texte, nomFichier) {
  const lien = element("telechargement");
  lien.href = URL.createObjectURL(new Blob([texte], { type: "application/json" }));
  lien.download = nomFichier;
  lien.hidden = false;
  lien.click();
}

// ---------- Actions ----------

// Chaque action reçoit le contrat connecté au compte choisi, ce compte, et le numéro du stage.
const ACTIONS = {
  "creer": async (contratActeur) => {
    const adresse = async (acteur) => (await noeud.getSigner(COMPTES[acteur])).address;
    const tx = await contratActeur.creerStage(
      await adresse("etudiant"), await adresse("entreprise"), await adresse("encadrant"));
    await tx.wait();
    await afficherListe(await contrat.nombreStages()); // affiche le nouveau stage
    return "Stage créé.";
  },

  "valider-stage": async (contratActeur, compte, id) => {
    const tx = await contratActeur.validerStage(id);
    await tx.wait();
    return "Stage validé par l'entreprise.";
  },

  "soumettre-rapport": async (contratActeur, compte, id) => {
    // Seule l'empreinte est envoyée : le fichier ne quitte pas l'ordinateur.
    const tx = await contratActeur.soumettreRapport(id, ethers.keccak256(await lireFichier("rapport")));
    await tx.wait();
    return "Rapport soumis : son empreinte est enregistrée.";
  },

  "valider-rapport": async (contratActeur, compte, id) => {
    const tx = await contratActeur.validerRapport(id);
    await tx.wait();
    return "Rapport validé par l'encadrant.";
  },

  "noter": async (contratActeur, compte, id) => {
    const note = element("note").value;
    // Simple contrôle de saisie (1 ou 2 chiffres). La limite de 20 est vérifiée par le contrat.
    if (!/^\d{1,2}$/.test(note)) throw new Error("La note doit être un nombre entier de 0 à 20.");
    const tx = await contratActeur.attribuerNote(id, note);
    await tx.wait();
    return `Note attribuée : ${note}/20.`;
  },

  "emettre-certificat": async (contratActeur, compte, id) => {
    // Simulation gratuite : si le contrat refuse, on s'arrête avant de créer le certificat.
    await contratActeur.emettreCertificat.staticCall(id, ethers.id("simulation"));

    // Même format que creerCertificat() dans scripts/certificat.js.
    const stage = await contrat.lireStage(id);
    const donnees = {
      contrat: CONTRAT.adresse,
      stage: Number(id),
      etudiant: NOMS.etudiant,
      entreprise: NOMS.entreprise,
      encadrant: NOMS.encadrant,
      note: Number(stage.note),
      hashRapport: stage.hashRapport,
      date: new Date().toISOString().slice(0, 10),
    };
    const signature = await compte.signMessage(JSON.stringify(donnees));
    const certificat = JSON.stringify({ donnees, signature }, null, 2);

    const tx = await contratActeur.emettreCertificat(id, ethers.keccak256(ethers.toUtf8Bytes(certificat)));
    telecharger(certificat, `certificat-${id}.json`);
    await tx.wait();
    return "Certificat signé, enregistré et téléchargé. Conservez bien ce fichier.";
  },
};

// Exécute une action avec le compte choisi, puis affiche le résultat.
async function executer(action) {
  try {
    const compte = await noeud.getSigner(COMPTES[element("acteur").value]);
    const message = await action(contrat.connect(compte), compte, stageChoisi());
    await afficherStage();
    afficherMessage(message, "ok");
  } catch (erreur) {
    afficherErreur(erreur);
  }
}

// "reason" contient le message du require() quand c'est le contrat qui refuse.
function afficherErreur(erreur) {
  const texte = erreur.reason ? `Refusé par le contrat : ${erreur.reason}`
    : erreur.message.includes("Failed to fetch") ? "Noeud non démarré. Lancez : npm run noeud, puis npm run deployer, et rechargez la page."
    : erreur.shortMessage ?? erreur.message;
  afficherMessage(texte, "erreur");
}

// ---------- Vérification ----------

// Retrouve l'adresse qui a signé le certificat (null si le fichier est illisible).
function retrouverSignataire(octets) {
  try {
    const { donnees, signature } = JSON.parse(new TextDecoder().decode(octets));
    return ethers.verifyMessage(JSON.stringify(donnees), signature);
  } catch {
    return null;
  }
}

// Mêmes contrôles que verifierCertificat() dans scripts/certificat.js.
async function verifier() {
  element("verification").replaceChildren(); // efface le résultat précédent
  try {
    const octets = await lireFichier("certificat");
    const stage = await contrat.lireStage(stageChoisi());
    const integrite = await contrat.verifierCertificat(stageChoisi(), ethers.keccak256(octets));
    const authenticite = retrouverSignataire(octets) === stage.encadrant;

    const ligne = (texte, reussi) =>
      creerBalise("li", `${texte} : ${reussi ? "OK" : "ÉCHEC"}`, reussi ? "ok" : "erreur");
    element("verification").replaceChildren(
      ligne("Intégrité (empreinte du fichier)", integrite),
      ligne("Authenticité (signature de l'encadrant)", authenticite));

    const valide = integrite && authenticite;
    afficherMessage(valide ? "Certificat valide." : "Certificat NON valide.", valide ? "ok" : "erreur");
  } catch (erreur) {
    afficherErreur(erreur);
  }
}

// ---------- Démarrage ----------

async function demarrer() {
  try {
    await connecter();
    await afficherListe();
    await afficherStage();
    // Les boutons sont reliés seulement une fois la connexion réussie.
    for (const [id, action] of Object.entries(ACTIONS)) element(id).onclick = () => executer(action);
    element("verifier").onclick = verifier;
    element("stage").onchange = () => {
      element("verification").replaceChildren();
      afficherStage().catch(afficherErreur);
    };
    afficherMessage("Connecté au contrat.", "ok");
  } catch (erreur) {
    afficherErreur(erreur);
  }
}

demarrer();
