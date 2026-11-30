/* ==================================================================
   THE DROWNED LANDS — TABLEAU DES DETTES · FICHIER 1/4 : CONFIG
   ------------------------------------------------------------------
   TOUT ce qui se dit ou se règle vit ici : textes du panneau,
   statuts, types, doigts, prix, notifications, archive. Les trois
   autres fichiers ne portent aucune phrase utilisateur.
   ================================================================== */
(function(){
"use strict";

var CFG={
  NODE:"dossiers_main", NODE_MEMBRES:"membres", NODE_CAGNOTTES:"cagnottes",
  CAGNOTTE:"Providence", BANDE:"main",
  CHEF_BONUS:50, PART_FIXE:50, COMMISSION:0.2,
  CREANCIER:"La Main de la Providence",
  EDIT_URL:"https://thedrownedlands.forumactif.com/post?p=469&mode=editpost",
  FORUM_HOME:"https://thedrownedlands.forumactif.com/",
  SCHEMA:2, VEILLE_MS:15000,
  ICONS:{badge:"fi-tr-hands-usd", edit:"fi-tr-edit", home:"fi-tr-house-flood"},
  /* types jamais ouverts à la main : ils viennent des Faiseuses ou de la boutique */
  NON_MANUELS:{silence:1,negociation:1,service:1,murmure:1}
};

/* ---- Statuts : les codes ne changent JAMAIS (base Firebase),
       seuls les libellés sont jouables. close = mené à terme (effets
       réels : argent, créance acquittée) ; classee = sans suite. ---- */
CFG.STATUTS={
  accord_attendu:{label:"Accord attendu", c:"var(--clair2)"},
  ouvert:        {label:"Ouvert",         c:"var(--gr3-color)"},
  saisi:         {label:"Saisi",          c:"var(--gr1-color)"},
  en_validation: {label:"En validation",  c:"var(--gr5-color)"},
  close:         {label:"Mené à terme",   c:"var(--gr2-color)"},
  classee:       {label:"Sans suite",     c:"var(--gr6-color)"}
};
CFG.GEL_STATUTS={ouvert:1,saisi:1,en_validation:1};

CFG.TYPES={
  recouvrement:{label:"Recouvrement",      ic:"fi-tr-hands-usd"},
  protection:  {label:"Protection",        ic:"fi-tr-shield-check"},
  silence:     {label:"Silence rompu",     ic:"fi-tr-comment-slash"},
  negociation: {label:"Négociation",      ic:"fi-tr-balance-scale-left"},
  service:     {label:"Service à rendre", ic:"fi-tr-handshake"},
  murmure:     {label:"Murmure",           ic:"fi-tr-comment-quote"}
};
/* miroir de BHL_CONFIG.bande.main.doigts — à aligner si la structure y change */
CFG.DOIGTS={pouce:"Le Pouce", index:"L'Index", majeur:"Le Majeur",
            annulaire:"L'Annulaire", auriculaire:"L'Auriculaire"};
CFG.CIBLES={aucune:"Aucune", pj:"Un personnage joueur", pnj:"Un PNJ", famille:"Une famille",
            groupe:"Un groupe", entreprise:"Une entreprise"};
CFG.CERTITUDE={certitude:"Certitude", indices:"Faisceau d'indices", soupcon:"Simple soupçon"};
CFG.CONCLUSIONS={confirmee:"Menace confirmée", neutralisee:"Menace neutralisée",
                 non_identifiee:"Source non identifiée", fausse:"Fausse alerte"};
/* issue d'une négociation jouée en RP — le responsable choisit, le staff corrige */
CFG.ISSUES={
  cc:{label:"Réussite critique", desc:"La Main accepte le prix proposé, tel quel."},
  rs:{label:"Réussite",          desc:"La Main consent à un geste : rabais de moitié."},
  es:{label:"Échec",             desc:"Aucun rabais, le prix indicatif s'applique."},
  ce:{label:"Échec critique",    desc:"Le demandeur a agacé la Main : majoration de 10 %."}
};


/* ---- archive du topic (moteur partagé TDLArchives) ---- */
CFG.ARCHIVE={
  prefixPanneau:"DETTES", bloc:"dossier", puce:"- ", champTitre:"titre",
  cles:{titre:"TITRE", type:"TYPE", doigt:"DOIGT", responsable:"RESPONSABLE",
        demandeur:"DEMANDEUR", protege:"PROTEGE", cible:"CIBLE", cible_type:"CIBLE_TYPE",
        certitude:"CERTITUDE", urgence:"URGENCE", montant:"MONTANT",
        prixFinal:"PRIX_FINAL", prime:"PRIME", issue:"ISSUE",
        contexte:"CONTEXTE", objectif:"OBJECTIF", sujet:"SUJET",
        resume:"RESUME", consequences:"CONSEQUENCES", conclusion:"CONCLUSION",
        statut:"STATUT", cree:"OUVERTURE", clos:"CLOS", id:"REF"},
  ordre:["titre","type","statut","doigt","responsable","demandeur","protege","cible","cible_type",
         "certitude","urgence","montant","prixFinal","prime","issue","cree","clos",
         "sujet","contexte","objectif","resume","consequences","conclusion"],
  listes:{
    contraintes:{cle:"CONTRAINTES", fmt:function(x){return String(x);},
                 parse:function(t){return t.trim();}},
    participants:{cle:"PARTICIPANTS", fmt:function(x){return String(x);},
                  parse:function(t){return t.trim();}},
    valides:{cle:"VALIDES", fmt:function(x){return String(x);},
             parse:function(t){return t.trim();}}
  }
};

/* ---- identifiants EcoNotif (textes gérés côté notifications) ---- */
CFG.NOTIFS={
  accordCible:120, accordRepStaff:121, dossierOuvert:122, gelDebiteur:124,
  dossierClos:125, appelContact:126, demandeValidation:127, classeSansSuite:128,
  prisEnCharge:123, prixNegocie:161, phase2Ouverte:162, negoPrelevee:163,
  serviceFini:164, paiement:165, rejoint:166
};

/* ===================== TEXTES DU PANNEAU ===================== */
CFG.TEXTES={
  titre:"Tableau des dettes", accueil:"Accueil", titreEditer:"Éditer le message du tableau",
  ouvrirDossier:"Ouvrir un dossier", retourListe:"‹ Retour",
  chargement:"Chargement des dossiers…", ecoIndispo:"EcoCore indisponible.",
  connexionBase:"Connexion à la base…",
  socleIntrouvable:"EcoCore ou tdl-base introuvable — vérifiez l'ordre de chargement des scripts.",
  videDossiers:"Aucun dossier ouvert.", videFiltre:"Aucun dossier pour ce filtre.",
  filtreTous:"Tous", filtreATraiter:"À traiter", filtreArdoise:"Ardoise",

  metaNature:"Nature", metaDoigt:"Doigt", metaResponsable:"Responsable",
  metaProtege:"Sous protection", metaDemandeur:"Demandeur", metaGel:"Somme gelée",
  metaPrixIndicatif:"Prix indicatif", metaPrixFinal:"Prix final",
  metaRedistrib:"À redistribuer", metaCertitude:"Degré de certitude",
  metaUrgence:"Urgence", metaSujetRP:"Sujet RP", lblCible:"Cible", lblMenace:"Menace",
  lblNomCible:"Nom de la cible", lblNomMenace:"Nom de la menace",
  nonRattache:"non rattaché", aDesigner:"à désigner", sur:"sur", propose:"proposé",
  ouvrirSujet:"Ouvrir le sujet →",

  secContexte:"Contexte", secSavoir:"Ce que nous savons", secEvoquees:"Personnes évoquées",
  secObjectif:"Objectif", secContraintes:"Contraintes", secDossier:"Sur le dossier",
  secResume:"Résumé", secConsequences:"Conséquences", secConclusion:"Conclusion",
  secQui:"Qui s'en est chargé", secIssue:"Issue de la négociation",
  secArdoise:"Ce qu'on doit à la Main", secAvant:"Avant d'écrire",
  phase1:"Négociation", phase2:"Service à rendre",
  evoqueesNote:"Il ne s'agit pas d'accusations : rien n'est prouvé.",
  ardoiseIntro:"Le grand livre, pas le registre. Tant que le débiteur est de bonne foi, tout se règle au panel staff — on n'ouvre un dossier que sur un refus.",
  ardoiseVide:"Personne ne doit rien à la Main.", ardoiseSolde:"solde", ardoiseCouvert:"dossier ouvert",

  accordTitre:"Accord du personnage visé",
  accordMien:"La Main souhaite ouvrir ce dossier contre votre personnage. Rien ne sera jouable sans votre accord.",
  accordAutre:"Le dossier attend l'accord de", accordInvisible:". Il reste invisible pour les autres.",
  accepter:"J'accepte", refuser:"Je refuse", accordConsigne:"Accord consigné",
  defautTitre:"Défaut caractérisé", consignePar:"Consigné par", le:"le",
  recoursTitre:"Recours au protecteur", recoursLigne:"appel", recoursLignes:"appels",
  recoursSans:"sans suite ou fausse alerte", aJour:"à ce jour",

  attenteTitre:"Ce que la Main attend de vous",
  attenteNego:"a proposé", pourUnService:"pour un service affiché à", jouerScene:"Jouez la scène avec",
  attenteNegoSuite:", puis précisez au bilan comment la négociation a tourné : le prix final en découle.",
  attenteService:"Service acheté", etPaye:"et payé", serviceJoue:". Il se joue en RP",
  serviceVise:"et vise", serviceOuvrez:". Ouvrez le sujet, jouez-le, puis renseignez le bilan.",
  aCloturePartages:"À la clôture,", serontPartages:"seront partagés entre les participants validés",
  partFixeChacun:"chaque participant validé touchera", plusBonusChef:"de bonus pour le responsable.",
  unSeulMembre:"Un seul membre de la Main mène la négociation. Le staff relira le RP et pourra corriger l'issue avant le prélèvement.",
  validationTitre:"Le responsable demande la validation",
  cloturePrelevera:"La clôture prélèvera", surSoldeDe:"sur le solde de", auProfitDe:"au profit de la cagnotte",
  relisBilan:"Relis le bilan, puis clos le dossier.",

  participantsVide:"Personne ne s'en est encore saisi.", responsableLbl:"responsable",
  btnSaisir:"Je m'en saisis", btnJoin:"Je participe",

  roles:{resp:"Responsable", staff:"Staff", laMain:"La Main", cavalier:"Cavalier",
         membre:"Membre de la Main", cible:"Personnage visé", demandeur:"Demandeur",
         invite:"Invité", visiteur:"Visiteur"},
  roleVous:"Vous : ",
  idleCible:"Votre réponse est attendue ci-dessus.",
  idleDemandeur:"Dossier transmis à la Main — statut :",
  idleSaisir:"Saisissez-vous du dossier ci-dessus.",
  idleRien:"Rien à faire pour l'instant.", idleConnexion:"Connectez-vous.",
  idleHors:"Ce registre ne vous concerne pas.",

  btnSujet:"Renseigner le sujet RP", btnSujetMod:"Modifier le sujet RP",
  btnBilan:"Bilan & validation", btnBilanMod:"Modifier le bilan",
  btnClore:"Clore le dossier", btnEdit:"Modifier les termes",
  btnClasser:"Classer sans suite", btnSupprimer:"Supprimer",
  btnArchiver:"Archiver", btnDejaArchive:"Déjà archivé ✓", btnFinaliser:"Finaliser",

  drawerSujetTitre:"Sujet RP du dossier", drawerBilanTitre:"Bilan du dossier",
  drawerEditTitre:"Modifier les termes (staff)",
  flTitre:"Titre", flDoigt:"Doigt rattaché", flProtege:"Sous protection",
  flObjectif:"Objectif", flContraintes:"Contraintes (une par ligne)", flContexte:"Contexte",
  flResume:"Résumé", flConsequences:"Conséquences", flConclusion:"Conclusion",
  flIssue:"Issue de la négociation", flNonRattache:"— non rattaché —",
  flChoisir:"— choisir —", flChoisirDebiteur:"— choisir un débiteur d'abord —",
  flAucuneCreance:"— aucune créance tracée —", flDebiteur:"Débiteur", flCreance:"Créance",
  flMontant:"Somme à geler ($)", flNature:"Nature", flUrgence:"Urgence",
  flMenace:"Ce qui vous menace", flCibleNom:"Nom de la cible", flNom:"Nom du PNJ ou de la famille",
  placeTitre:"Ce que voient les autres en un coup d'œil", placeProtege:"Pseudo, famille, commerce…",
  placeUrgence:"Immédiate, dans les jours qui viennent…", placeMenace:"Qui, ou quoi, si vous le savez",
  placeContexte:"Ce qui a mené jusque-là…", placeObjectif:"Ce que la Main doit obtenir…",
  placeCible:"Ce qui pèse, ce qui menace : une rumeur, un nom, un lieu…",
  placeMotif:"Motif : refus en RP, dette laissée courir…",
  defautChk:"Défaut caractérisé — ouvrir sans l'accord du PJ visé",
  introMain:"Un dossier ne s'ouvre que lorsque quelqu'un refuse de s'exécuter, ou qu'une menace pèse sur un protégé. La bonne foi se règle ailleurs.",
  introContact:"Vous faites partie du réseau de la Main. Ce n'est pas un service que vous achetez : c'est un dû que vous invoquez.",
  enregistrer:"Enregistrer", envoyerValidation:"Envoyer en validation",
  enregistrerSans:"Enregistrer sans envoyer", annuler:"Annuler",

  toast:{
    ancienFormat:"Dossier au format ancien — lancez d'abord la conversion (bouton staff).",
    saisi:"Dossier saisi : vous en êtes responsable.", pasOuvert:"Ce dossier ne vous est pas ouvert.",
    inscrit:"Inscrit·e au dossier.", negoSolo:"Une négociation ne nécessite qu'un seul membre de la Main.",
    reserveMain:"Réservé aux membres de la Main.",
    sujetOk:"Sujet RP enregistré.", sujetRetire:"Sujet RP retiré.",
    resumeManquant:"Renseigne au moins le résumé.", envoye:"Dossier envoyé en validation.",
    bilanOk:"Bilan enregistré.", termesOk:"Termes enregistrés.",
    pasCible:"Vous n'êtes pas le personnage visé.",
    accordOk:"Accord consigné : le dossier est ouvert.", accordKo:"Refus consigné, dossier classé.",
    sansDebiteur:"Dossier monétaire sans débiteur rattaché.",
    soldeInsuffisant:"Solde insuffisant (", resteOuvert:") — le dossier reste ouvert.",
    dejaPreleve:"Prélèvement déjà effectué ailleurs — rien n'a été pris une seconde fois.",
    fondsLimites:"Solde devenu insuffisant — rien n'a été prélevé, mais le dossier est marqué réglé : vérifiez le solde avant de le reclore.",
    prelevementIncomplet:"Prélèvement incomplet — le dossier est marqué réglé, vérifiez la cagnotte avant de le reclore.",
    issueManquante:"Le responsable doit d'abord renseigner l'issue de la négociation.",
    sansDemandeur:"Dossier sans demandeur.", negoDejaClose:"Négociation déjà close ailleurs — rien n'a été prélevé une seconde fois.",
    phase2:"Négociation close — le service à rendre est ouvert.", negoClose:"Négociation close.",
    dejaVerse:"Versement déjà effectué.", coche:"Coche au moins un participant.",
    cagnotteInsuffisante:"Cagnotte insuffisante (", necessaires:") nécessaires) — rien n'a été versé, mais le dossier est marqué payé : renflouez la cagnotte avant de le reclore.",
    primeDejaVerse:"Prime déjà versée ailleurs — rien n'a été versé une seconde fois.",
    versementIncomplet:"Versement incomplet — le dossier est marqué payé, vérifiez les soldes avant de reverser.",
    verses:" versés.", serviceClos:"Service clos —", acquitEchoue:"Acquittement échoué — dossier non clos.",
    dossierClos:"Dossier clos.", pasClassable:"Un service acheté ne se classe pas : il doit être mené à son terme.",
    classe:"Dossier classé sans suite.", supprime:"Dossier supprimé.",
    creationRefusee:"Vous n'êtes pas habilité à ouvrir un dossier.", titreManquant:"Donne un titre au dossier.",
    debiteurCreance:"Choisis un débiteur et la créance concernée.", creanceIntrouvable:"Créance introuvable.",
    soldeNeCouvrePas:" ne couvre pas la somme — inutile d'ouvrir.", leSoldeDe:"Le solde de",
    protegeManquant:"Nomme la personne ou le groupe que la Main protège.", cibleManquante:"Nomme la cible.",
    defautExigeCreance:"Le défaut caractérisé exige une créance tracée.",
    ouvertureEchouee:"Ouverture échouée.",
    dossierCreeAccord:"Dossier créé : en attente de l'accord de", pointLog:".",
    dossierOuvertGel:"Dossier ouvert ; ", gels:" gelés.", dossierOuvert:"Dossier ouvert.",
    archivRefuse:"Seul un dossier terminé peut être archivé.",
    archivErreur:"Impossible de poster l'archive : réponse rapide introuvable sur cette page.",
    finalise:"Dossier archivé : il vit désormais dans son post.", finaliseErreur:"Finalisation échouée — le dossier reste en base."
  },
  confirmes:{
    clore:"Clore « ", cloreSuite:" » ?", serontPreleves:" seront prélevés sur le solde de ",
    versesCagnotte:" et versés à la cagnotte « ", irreversible:". Irréversible.",
    acquittera:"\nLa créance rattachée sera acquittée.",
    cloreNego:"Clore la négociation ?", phase2Ouverte:"\nLe service à rendre s'ouvrira ensuite.",
    cloreService:"participant(s) :", chacun:" chacun", auChef:" (+", auChef2:" au chef)",
    bonusChef:" bonus chef.", surCagnotte:"\nPrélevé sur la cagnotte « ", sansPrelevement:"\nAucun prélèvement sur la cagnotte.",
    classer:"Classer « ", classerSuite:" » sans suite ?", libereGel:"\nLa somme gelée sera libérée.",
    supprimer:"Supprimer définitivement « ", supprimerSuite:" » ?\nAucun mouvement d'argent n'est effectué.",
    refuser:"Pour le staff : en quelques mots, pourquoi refusez-vous ?",
    refuserConfirm:"Refuser d'être visé par ce dossier ?\nIl sera classé et votre réponse consignée.",
    accepterConfirm:"Accepter que votre personnage soit visé par ce dossier ?\nIl deviendra visible des membres de la Main.",
    defautConfirm:"Ouvrir sans l'accord de ", defautConfirm2:" ?\nLe joueur doit avoir été prévenu au préalable. Le constat sera consigné et visible."
  }
};

window.TDLD_CFG=CFG;
})();
