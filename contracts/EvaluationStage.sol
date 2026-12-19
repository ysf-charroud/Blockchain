// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Système d'évaluation de stage (Projet 19)
/// @notice Suit un stage étape par étape, de sa création au certificat final.
/// @dev Les fichiers restent hors chaîne : seules leurs empreintes (hash) sont stockées ici.
contract EvaluationStage {
    // Les étapes d'un stage, toujours parcourues dans cet ordre.
    // "Inexistant" vaut 0 : c'est la valeur par défaut d'un stage jamais créé.
    enum Etat { Inexistant, Cree, StageValide, RapportSoumis, RapportValide, Note, CertificatEmis }

    struct Stage {
        address etudiant;
        address entreprise;
        address encadrant;
        Etat etat;
        uint8 note;             // de 0 à 20
        bytes32 hashRapport;    // empreinte du rapport
        bytes32 hashCertificat; // empreinte du certificat final
    }

    uint8 public constant NOTE_MAX = 20;
    uint8 public constant NOTE_MIN_CERTIFICAT = 10;

    address public immutable admin; // l'université, fixée au déploiement
    uint256 public nombreStages;    // sert aussi à numéroter les stages (1, 2, 3...)
    mapping(uint256 => Stage) private stages;

    // --- Événements : le journal d'audit, un par étape ---
    event StageCree(uint256 indexed id, address etudiant, address entreprise, address encadrant);
    event StageValideParEntreprise(uint256 indexed id, address entreprise);
    event RapportDepose(uint256 indexed id, address etudiant, bytes32 hashRapport);
    event RapportValideParEncadrant(uint256 indexed id, address encadrant);
    event NoteAttribuee(uint256 indexed id, address encadrant, uint8 note);
    event CertificatFinalEmis(uint256 indexed id, address encadrant, bytes32 hashCertificat);

    // --- Contrôle d'accès : qui a le droit d'appeler ? ---
    modifier onlyAdmin() {
        require(msg.sender == admin, "Reserve a l'admin");
        _;
    }

    modifier onlyEntreprise(uint256 id) {
        require(msg.sender == stages[id].entreprise, "Reserve a l'entreprise du stage");
        _;
    }

    modifier onlyEtudiant(uint256 id) {
        require(msg.sender == stages[id].etudiant, "Reserve a l'etudiant du stage");
        _;
    }

    modifier onlyEncadrant(uint256 id) {
        require(msg.sender == stages[id].encadrant, "Reserve a l'encadrant du stage");
        _;
    }

    // --- Contrôle de l'ordre : est-ce la bonne étape ? ---
    modifier dansEtat(uint256 id, Etat attendu) {
        require(stages[id].etat == attendu, "Etape incorrecte");
        _;
    }

    /// Celui qui déploie le contrat devient l'admin.
    constructor() {
        admin = msg.sender;
    }

    /// Étape 1 : l'admin enregistre un stage et ses trois participants.
    function creerStage(address etudiant, address entreprise, address encadrant) external onlyAdmin {
        require(etudiant != address(0) && entreprise != address(0) && encadrant != address(0), "Adresse vide");
        // Une même personne ne doit pas pouvoir se valider elle-même.
        require(etudiant != entreprise && etudiant != encadrant && entreprise != encadrant, "Roles non distincts");

        nombreStages++;
        stages[nombreStages] = Stage(etudiant, entreprise, encadrant, Etat.Cree, 0, 0, 0);
        emit StageCree(nombreStages, etudiant, entreprise, encadrant);
    }

    /// Étape 2 : l'entreprise confirme le stage.
    function validerStage(uint256 id) external onlyEntreprise(id) dansEtat(id, Etat.Cree) {
        stages[id].etat = Etat.StageValide;
        emit StageValideParEntreprise(id, msg.sender);
    }

    /// Étape 3 : l'étudiant dépose l'empreinte de son rapport (le fichier reste hors chaîne).
    function soumettreRapport(uint256 id, bytes32 hashRapport)
        external onlyEtudiant(id) dansEtat(id, Etat.StageValide)
    {
        require(hashRapport != 0, "Hash vide");
        stages[id].hashRapport = hashRapport;
        stages[id].etat = Etat.RapportSoumis;
        emit RapportDepose(id, msg.sender, hashRapport);
    }

    /// Étape 4 : l'encadrant valide le rapport.
    function validerRapport(uint256 id) external onlyEncadrant(id) dansEtat(id, Etat.RapportSoumis) {
        stages[id].etat = Etat.RapportValide;
        emit RapportValideParEncadrant(id, msg.sender);
    }

    /// Étape 5 : l'encadrant attribue une note de 0 à 20.
    function attribuerNote(uint256 id, uint8 note) external onlyEncadrant(id) dansEtat(id, Etat.RapportValide) {
        require(note <= NOTE_MAX, "Note superieure a 20");
        stages[id].note = note;
        stages[id].etat = Etat.Note;
        emit NoteAttribuee(id, msg.sender, note);
    }

    /// Étape 6 : l'encadrant enregistre l'empreinte du certificat (si la note est suffisante).
    function emettreCertificat(uint256 id, bytes32 hashCertificat)
        external onlyEncadrant(id) dansEtat(id, Etat.Note)
    {
        require(stages[id].note >= NOTE_MIN_CERTIFICAT, "Note insuffisante");
        require(hashCertificat != 0, "Hash vide");
        stages[id].hashCertificat = hashCertificat;
        stages[id].etat = Etat.CertificatEmis;
        emit CertificatFinalEmis(id, msg.sender, hashCertificat);
    }

    /// Étape 7 : tout le monde peut comparer une empreinte à celle du certificat officiel.
    function verifierCertificat(uint256 id, bytes32 hashCertificat) external view returns (bool) {
        return stages[id].etat == Etat.CertificatEmis && stages[id].hashCertificat == hashCertificat;
    }

    /// Lecture publique de toutes les informations d'un stage.
    function lireStage(uint256 id) external view returns (Stage memory) {
        return stages[id];
    }
}
