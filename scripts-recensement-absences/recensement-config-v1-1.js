/*
 * recensement-config.js — Configuration du recensement mensuel · TDL
 *
 * Résumé : Source unique de vérité pour sélecteurs FA, seuils temporels,
 * types d'absence et textes visibles. Aucune logique.
 *
 * CARTE DES BLOCS :
 *   CONFIG — constantes, sélecteurs, seuils
 *   TEXTES — tous les libellés visibles par l'utilisateur
 *
 * [v1-1] RAPPEL_AVANT_J (fenêtre d'expiration : dès la veille de la date de
 *   fin), textes des boutons
 *   membre (prolonger / clore sa propre absence), textes d'erreurs et de
 *   fin imminente. Fantômes retirés : RP_ZONES_FALLBACK (plus aucun lecteur
 *   depuis que eco-gain expose window.EcoCore.RP_ZONES), PAS_LE_1ER,
 *   OK_RETOUR, OK_PROLONGE, OK_GENERE, OK_FINALISE (jamais affichés).
 *   STAFF_USERS reste en REMPLI : la liste de référence est
 *   EcoCore.ADMIN_USERS (source unique), lue par estStaff().
 */

(function () {
  "use strict";

  window.RC = window.RC || {};

  /* === CONFIG === */

  window.RC.CFG = {
    TOPIC_SLUG:         "/t66-",
    TOPIC_ABSENCE_SLUG: "/t68-",   // [MAJ] ID du topic absences

    SEL: {
      ZONE_RECENSEMENT: ".zone-recensement",
      ZONE_ABSENCE:     ".zone-absence",
      TEXTAREA_REPONSE: "#quick_reply .sceditor-container textarea", // [MAJ]
    },

    // Types d'absence — clés utilisées dans rec.absences[].type
    TYPES_ABSENCE: {
      ABSENCE:    "absence",
      REDUITE:    "presence_reduite",
      SUPPRESSION:"suppression",
    },

    JOUR_RECENSEMENT:    25,
    SEUIL_ABSENCE_JOURS: 15,  // absence > 15j → liste "absents" (si pas de RP)
    SEUIL_ABSENCE_SNAPSHOT:10, // seuil snapshot 25: ≥ 10j → absent (exclu BBCode) ; < 10j → menacé (tagué)
    SEUIL_FICHE_TARD:    15,  // fiche validée ≥ 15 du mois → recensé sans RP requis
    ALERTE_FIN_JOURS:    1,   // carte rouge J+1 après la date de fin d'absence
    RAPPEL_AVANT_J:      1,   // [v1-1] rappel dès la veille de la fin (fin = aujourd'hui ou demain)

    STAFF_USERS: ["Mami Wata", "Jason Blackford", "Alyssa Desrosiers"], // repli — source unique : EcoCore.ADMIN_USERS
  };

  /* === TEXTES === */

  window.RC.T = {
    // Colonnes du recensement
    TITRE_RECENSES:    "Membres recensés",
    TITRE_MENACES:     "Membres menacés par le Doyen",   // Anciennement "en danger"
    TITRE_ABSENTS:     "Membres absents",
    TITRE_NOUVEAUX:    "Fiches validées après le 15",
    TITRE_SUPPRESSION: "Futurs repas du Doyen",

    // Actions staff — recensement
    BTN_GENERER:      "Générer la liste du recensement",
    BTN_FINALISER:    "Publier la liste finale (1er du mois)",
    BTN_VERS_RECENSE: "↑",
    BTN_VERS_MENACE:  "↓",

    // Types d'absence (libellés UI)
    TYPE_LABEL_ABSENCE:     "Absence totale",
    TYPE_LABEL_REDUITE:     "Présence réduite",
    TYPE_LABEL_SUPPRESSION: "Demande de suppression",

    TYPE_DESC_ABSENCE:     "Absence complète du forum. Date de retour estimée facultative.",
    TYPE_DESC_REDUITE:     "Rythme ralenti, présence moins fréquente. Dates de début et de fin.",
    TYPE_DESC_SUPPRESSION: "Souhait de quitter le forum. La suppression sera effective fin du mois.",

    // Actions admin — panneau absences
    BTN_CLOTURER:          "Absence terminée",
    BTN_PROLONGER:         "Prolonger",
    BTN_NOUVELLES:         "Prendre des nouvelles",
    BTN_SUPPRIMER_FICHE:   "Confirmer la suppression",
    CONFIRMER_PROLONGATION:"Confirmer",

    // [v1-1] Actions membre — sur SA propre carte d'absence
    BTN_MEMBRE_PROLONGER:  "Prolonger mon absence",
    BTN_MEMBRE_CLOTURER:   "Je suis de retour",

    // [v1-1] Fin d'absence imminente (fenêtre RAPPEL_AVANT_H)
    SE_TERMINE_DEMAIN:     "se termine demain",
    SE_TERMINE_AUJOURDHUI: "se termine aujourd'hui",

    // Labels formulaire
    LABEL_TYPE:   "Type de déclaration",
    LABEL_DEBUT:  "Date de début",
    LABEL_FIN:    "Date de fin estimée (facultatif)",
    LABEL_LIEN:   "Lien vers ton sujet d'absence (facultatif)",
    LABEL_COMPTES:"Comptes concernés par la suppression",
    BTN_SOUMETTRE:"Envoyer la déclaration",

    // Feedback
    ERR_DONNEES:  "Impossible de charger les données. Réessayez.",
    ERR_DATES:    "La date de fin estimée doit suivre la date de début.",
    ERR_DATE_PASSEE: "La nouvelle date de fin est déjà passée.",
    ERR_PROLONGATION: "Prolongation impossible, rien n'a été modifié.",
    ERR_CLOTURE:  "Clôture impossible, rien n'a été modifié.",
    OK_ABSENCE:   "Déclaration enregistrée. Le message est prêt dans la réponse rapide, publie-le pour l'annoncer.",
    DEJA_GENERE:  (d) => `Liste déjà générée le ${d}. Les overrides restent actifs.`,
    PAS_LE_25:    "Le snapshot est disponible uniquement le 25 du mois.",
  };

  /* === GARDE D'URL ===
     Source unique partagée par init, render et absence. Les trois testaient
     l'URL chacun à sa façon ; une divergence affichait « Module non chargé »
     sur une page où tout allait bien.
     On filtre sur le NUMÉRO du sujet, pas sur le slug : « /t66- » rate les
     pages paginées, qui s'écrivent « /t66p25-le-recensement ».
     Slug inexploitable → true : mieux vaut un script qui tourne pour rien
     qu'un panneau qui ne s'affiche jamais. */
  window.RC.surLeSujet = function (slug) {
    const m = /t(\d+)/.exec(String(slug || ""));
    if (!m) return true;
    return new RegExp("/t" + m[1] + "(p\\d+)?[-/]").test(location.pathname);
  };

})();
