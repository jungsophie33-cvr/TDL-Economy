// === SOS ECONOMIE – CONFIG ===
// Auteur : THE DROWNED LANDS
//
// RÔLE : ce fichier centralise TOUT ce qui est modifiable dans l'économie :
// identifiants Firebase, catalogue des communautés, barèmes de gain, zones RP,
// délais techniques, textes affichés (bandeaux, alertes, toasts). Aucun autre
// script de l'économie ne doit contenir de valeur en dur — tout se règle ici.
//
// ORDRE DE CHARGEMENT (pied de page Forumactif) :
//   1. CSS-economie-v1.css (dans le <head>)
//   2. eco-config-v1.js   ← ce fichier, TOUJOURS en premier
//   3. eco-core-v2-3.js
//   4. eco-ui-v9.js
//   5. eco-gain-v2-4.js
//   6. eco-boot-v2.js
//   7. eco-admin-modal-v5-2.js
//
// [v1] Création par extraction d'eco-core v2-2, eco-ui v8 et eco-gain v2-3.

(function () {
  "use strict";

  window.EcoConfig = {

    // ---------- FIREBASE ----------
    FIREBASE: {
      API_KEY: "AIzaSyBVCTA5amCjMoa0EzWZ6SC6jmoyTW8oNxA",
      DATABASE_URL: "https://thedrownedlands-b35b4-default-rtdb.europe-west1.firebasedatabase.app",
      // SDK compat chargé dynamiquement par eco-core (v9 compat = API v8).
      SDK_URLS: [
        "https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js",
        "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth-compat.js",
        "https://www.gstatic.com/firebasejs/9.23.0/firebase-database-compat.js"
      ],
      // Pont d'identité : cookie de session FA -> custom token Firebase.
      PONT_URL: "https://europe-west1-thedrownedlands-b35b4.cloudfunctions.net/faBridge",
      // Les claims sont figés à la signature du token : on repasse par le pont
      // après ce délai pour les rafraîchir.
      PONT_RAFRAICHIR_MIN: 55
    },

    // ---------- COMMUNAUTÉS (source unique) ----------
    // Clé = ID de groupe Forumactif (visible dans l'admin : /gN-nom).
    //   court  : libellé utilisé PARTOUT dans l'économie (membres[].group, clés
    //            de record.cagnottes). NE PAS modifier sans migration.
    //   long   : libellé affiché dans le formulaire de fiche.
    //   jouable : true = proposée à la validation de fiche ; false = groupe FA
    //             réservé (Main / compte fondateur), exclu du formulaire.
    COMMUNAUTES: {
      3: { court: "Les Goulipiats", long: "Les Goulipiats",              jouable: true  },
      4: { court: "Les Fardoches",  long: "Les Fardoches",               jouable: true  },
      5: { court: "Les Ashlanders", long: "Les Ashlanders",             jouable: true  },
      6: { court: "Les Spectres",   long: "Les Spectres de Baron Samdi", jouable: true  },
      7: { court: "Les Perles",     long: "Les Perles de Cocodrie",      jouable: true  },
      8: { court: "Providence",     long: "Main de la Providence",       jouable: false }
    },

    // ---------- STAFF & FONDATEUR ----------
    STAFF: {
      ADMIN_USERS: ["Mami Wata", "Jason Blackford", "Alyssa Desrosiers"]
    },
    MEMBRE: {
      // Groupe du compte fondateur, maintenu par eco-ui (pas par FA).
      PSEUDO_FONDATEUR: "Mami Wata",
      GROUPE_FONDATEUR: "Providence"
    },

    // ---------- ÉCONOMIE ----------
    ECONOMIE: {
      MONNAIE_NAME: "Dollars",
      DEFAULT_DOLLARS: 10
    },

    // ---------- UI & BOOT ----------
    UI: {
      MENU_SELECTOR: "body #sj-main .menu .sj-menu-top",
      RETRY_INTERVAL_MS: 500,
      RETRY_MAX: 20
    },

    // ---------- CACHE SESSION ----------
    CACHE: {
      TTL_MS: 60000,     // durée de vie du cache racine en sessionStorage
      BRANCHES_MAX: 6    // garde-fou writeBin (refuse les records reconstruits)
    },

    // ---------- CLÉS DE STOCKAGE ----------
    // localStorage / sessionStorage. Ne changer qu'à une migration volontaire.
    CLES: {
      PONT_LAST:    "eco_pont_last",     // horodatage du dernier passage pont
      CACHE_RECORD: "eco_cache_record",  // cache racine (safeReadBin)
      CACHE_TIME:   "eco_cache_time",
      JUST_POSTED:  "ecoJustPosted"     // marqueur "un post vient d'être envoyé"
    },

    // ---------- GAINS AUTOMATIQUES (eco-gain) ----------
    GAINS: {
      // Gain de base par zone (nouveau sujet / réponse).
      GAIN_RULES: {
        presentation_new: 20,
        presentation_reply: 10,
        preliens_or_gestion_new: 15,
        preliens_or_gestion_reply: 5,
        houma_terrebonne_new: 15,
        houma_terrebonne_reply: 10,
        vote_topic_reply: 5
      },

      // Bonus par hashtag détecté dans le post. Seuls les bonus >= JOURNAL_BONUS_MIN
      // laissent une trace dans le nœud tags_usage (audit des gros bonus).
      TAG_BONUS: {
        "#intrigue": 10,
        "#event": 5,
        "#enquete": 5,
        "#defi": 5,
        "#mintrigue": 5,
        "#sujet-terminé": 50
      },
      JOURNAL_BONUS_MIN: 25,

      // Chemins des forums spéciaux (détection par inclusion d'URL).
      FORUM_IDS: {
        presentations: "/f5-presentations",
        preliens: "/f4-en-construction",
        gestionPersos: "/f33-fiches-de-liens",
        journalPersos: "/f34-journaux-de-personnages",
        voteTopicName: "/t22-vote-aux-top-sites"
      },

      // Zones RP (gain RP + recensement mensuel + bonus réactivité/longueur).
      RP_ZONES: [
        "/f7-les-bayous-sauvages",
        "/f8-downtown-houma",
        "/f9-bayou-cane",
        "/f10-bayou-blue",
        "/f11-mandalay-national-wildlife-refuge",
        "/f12-terrebonne-bay",
        "/f46-cocodrie",
        "/f47-chauvin-lacs",
        "/f36-la-louisiane",
        "/f37-la-nouvelle-orleans",
        "/f45-baton-rouge",
        "/f29-bourg",
        "/f30-ashland",
        "/f31-montegut",
        "/f38-le-reste-du-monde"
      ],

      // Paliers de messages : première récompense dont le seuil est franchi.
      MESSAGE_REWARDS: [
        { threshold: 100,  reward: 5 },  { threshold: 500,  reward: 10 }, { threshold: 1000, reward: 15 },
        { threshold: 1500, reward: 20 }, { threshold: 2000, reward: 25 }, { threshold: 3000, reward: 30 },
        { threshold: 4000, reward: 40 }, { threshold: 5000, reward: 50 }, { threshold: 6000, reward: 60 },
        { threshold: 7000, reward: 70 }, { threshold: 8000, reward: 80 }, { threshold: 9000, reward: 90 },
        { threshold: 10000, reward: 100 }
      ],

      // Bonus de réactivité (RP) : réponse rapide au message précédent du fil.
      REACTIVITE: [
        { heures: 24, bonus: 15 },
        { heures: 48, bonus: 10 }
      ],

      // Bonus de longueur (RP) : paliers de mots du post.
      LONGUEUR: [
        { mots: 1000, bonus: 10 },
        { mots: 2000, bonus: 15 },
        { mots: 3000, bonus: 20 }
      ],

      // Délais techniques (ms) : interception des formulaires, vérification
      // après redirection, durée de vie du marqueur de post.
      DELAIS: {
        ATTACHE_MS: 1500,    // attente DOM avant d'attacher les écouteurs
        VERIF_MS: 3500,      // délai avant vérification du gain après redirection
        ANCRE_MAX_MS: 2000,  // attente max de la breadcrumb FA
        AGE_MAX_MS: 30000    // marqueur ecoJustStored plus vieux = ignoré
      }
    },

    // ---------- TEXTES AFFICHÉS ----------
    TEXTES: {
      // Toast de gain (showEcoGain). {montant} et {monnaie} sont remplacés.
      // Le champ est rendu en HTML : les balises y sont admises (icônes fi-
      // du CDN Flaticon déjà chargé par le forum, etc.).
      toastGain: '<i class="fi fi-sr-sack-dollar" aria-hidden="true"></i> +{montant} {monnaie}',
      toastDurees: { apparition: 50, affichage: 2500, fondu: 600 },

      // Bandeau « Connexion automatique » (membre sans la coche FA).
      bandeauAutologin: "Tes outils TDL sont en veille : coche « Connexion automatique » à ta prochaine connexion, puis recharge la page.",
      bandeauDureeMs: 15000,

      ui: {
        chargement: "Initialisation économie…",
        erreurLecture: "Erreur : lecture Firebase impossible.",
        invitesRefuses: "Les invités n'ont pas accès à l'économie.",
        invitesRefusesDureeMs: 3500,
        menuIntrouvable: "Initialisation économie : menu introuvable.",
        urlBoutique: "https://thedrownedlands.forumactif.com/t89-la-boutique",
        alerteCagnottes: "Cagnottes:",
        don: {
          promptMontant: "Montant du don :",
          montantInvalide: "Montant invalide.",
          groupeInconnu: "Ton groupe est inconnu.",
          fondsInsuffisants: "Fonds insuffisants !",
          erreurDebit: "Erreur lors du débit, don non effectué.",
          effectue: "Don effectué !",
          annule: "Erreur : don annulé, ton solde est inchangé."
        }
      }
    }

  };
})();
