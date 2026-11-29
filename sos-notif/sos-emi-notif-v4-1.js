/* THE DROWNED LANDS — ÉMISSION DES NOTIFICATIONS · JS
   Écrit les notifications dans Firebase. La RÉCEPTION et l'affichage sont dans
   notiffi-fb.js. Dépend de window.EcoCore (safeReadBin, firebaseUpdate,
   firebaseTransaction).

   DEUX RÉGIMES DE DIFFUSION
   - fan-out  : une copie par destinataire dans  notifs/{uid}/{id}
                (1 seul firebaseUpdate multi-chemins, donc atomique).
                Pour 1 personne, une bande, le staff. Chemins BRUTS.
   - global   : une seule écriture dans  notifs_globales/{id}, lue par tous
                avec un curseur individuel. Pour « tous les membres ».

   CLÉ = UID, jamais le pseudo : un changement de pseudo ne perd rien.
   Un pseudo non résolu tombe dans  notifs_pseudo/{pseudo}  et sera récupéré
   par son propriétaire à sa prochaine connexion (voir notiffi-fb.js).

   AJOUTER UNE NOTIFICATION = une ligne dans le REGISTRE ci-dessous + un appel
   EcoNotif.a() / .bande() / .staff() / .tous() à l'endroit du clic.

   [MAJ v3-9] LE CANAL GLOBAL EST PLAFONNÉ À 50 ET S'AUTOPURGE.
     notifs_globales n'expirait jamais : chaque annonce y vivait à vie, alors
     que personne ne lit au-delà de la vingtième la plus récente. Après
     chaque émission, l'émetteur taille au-delà de GLOB_MAX (50) — et retire
     dans le même PATCH les entrées lues/masquees correspondantes de
     notifs_etat/{uid} : une annonce disparue n'a plus d'état utile, le
     garder gonflait chaque membre de deux octets-clés à jamais.
     Les 50 dernières restent consultables en mémo côté réception
     (sos-notiffi v2-2 lit le même plafond).

   [MAJ v4-1] NOUVELLE CATÉGORIE ABSENCES (types 240/241).
     240 : rappel au membre dont l'absence déclarée se termine aujourd'hui
           ou demain.
     241 : rappel au staff (l'émetteur staff ne le reçoit pas, résolu de
           toute façon comme les autres notifs staff).
     Émis par window.RC.rappelerExpirations (recensement-absence v2-5),
     déclenché au passage d'un staff sur le sujet du recensement ou le
     panneau des absences. Verrou uneFois par date de fin : une prolongation
     réarme le rappel pour la nouvelle échéance. Classe CSS tdl_absence —
     à styler dans CSS-notiffi-tdl.css si une couleur dédiée est voulue. */
(function () {
"use strict";

/* ===================== CONFIG ===================== */
var CFG = {
  NODE:        "notifs",           /* notifs/{uid}/{id} */
  NODE_PSEUDO: "notifs_pseudo",    /* repli si UID non résolu */
  NODE_GLOB:   "notifs_globales",  /* canal « tous les membres » */
  NODE_FAITS:  "notifs_faits",     /* verrous anti-double-émission */
  NODE_META:   "notifs_meta",      /* plancher (dernier_topic) */
  NODE_ETAT:   "notifs_etat",      /* lues/masquees par membre */
  GLOB_MAX:    50,                 /* plafond des annonces globales conservées */
  NODE_MEMBRES:"membres",
  NODE_UID:    "uid_index",        /* uid_index/{uid} = pseudo */
  /* Source primaire des nouveaux sujets : les sujets actifs, une requête pour
     tout le forum. [MAJ] si FA renomme ce paramètre de recherche. */
  SUJETS_URL:  "/search?search_id=activetopics",
  /* Repli si la recherche ne renvoie rien : balayage des zones RP, lues dans
     EcoCore.RP_ZONES (exposé par eco-gain). Laisser vide pour ne pas doubler. */
  FORUMS:      [],
  EV_THROTTLE: 15 * 60000,         /* relecture au plus tous les 1/4 h */
  EV_CLE:      "tdl_notif_topic_check"
};

/* [MAJ] sujets porteurs */
var U = {
  ENQUETES: "/t86-le-panneau-des-enquetes",
  DETTES:   "/t92-le-tableau-des-dettes",
  MISSIONS: "/t90-le-tableau-des-missions",
  TACHES:   "/t91-le-tableau-des-taches",
  STAFF:    "/t73-gestion-systeme-de-jeu#466",
  HANGAR:   "/t96-le-tableau-du-hangar",
  CARREFOUR: "/t107-le-tableau-du-carrefour",   
  SECRETS:  "/t108-le-tableau-des-secrets",         
  COURIER:  "/t102-the-houma-courier",
  EVENTS:   "/t116-les-evenements-de-tdl",
  ABSENCES: "/t68-"    /* [v5] topic des absences — l'ID suffit, FA redirige */
};

/* classes CSS de module (couleur) — voir CSS-notiffi-tdl.css */
var C = { BOUT:"tdl_boutique", MIS:"tdl_mission", MAIN:"tdl_main",
          FAV:"tdl_faveur", ENQ:"tdl_enquete", CAL:"tdl_calendrier",
          FLOT:"tdl_flottille", CARR: "tdl_carrefour", COUR:"tdl_courier",
          SORC:"tdl_sorcieres", EV:"tdl_event", ABS:"tdl_absence" };

/* ===================== REGISTRE =====================
   n  = classe CSS de module · ic = icône Flaticon (préfixe fi-sr- ajouté au
   rendu) · url = cible du clic · txt(d) = libellé composé à l'émission.
   [MAJ] noms d'icônes à confronter au catalogue Uicons avant mise en ligne. */
var NOTIFS = {
  /* --- Boutique « Les Quais du Bayou » --- */
  100:{n:C.BOUT, ic:"bags-shopping",  url:"",          txt:function(d){return "Votre achat &laquo;&nbsp;"+esc(d.nom)+"&nbsp;&raquo; a été validé.";}},
  101:{n:C.BOUT, ic:"cross-circle",   url:"",          txt:function(d){return "Votre demande &laquo;&nbsp;"+esc(d.nom)+"&nbsp;&raquo; a été annulée. "+(+d.montant||0)+" $ vous ont été recrédités.";}},
  102:{n:C.BOUT, ic:"file-signature", url:U.DETTES,    txt:function(d){return "Une dette a été inscrite à votre nom : "+esc(d.motif)+".";}},
  103:{n:C.BOUT, ic:"inbox-in",       url:U.STAFF,     txt:function(d){return "Nouvelle demande d'achat de "+esc(d.pseudo)+" : &laquo;&nbsp;"+esc(d.nom)+"&nbsp;&raquo;.";}},
  104:{n:C.BOUT, ic:"hand-holding-dollar", url:"", txt:function(d){return "Votre prêt de "+(+d.montant||0)+" $ a été accordé : la somme est sur votre compte.";}},
  105:{n:C.BOUT, ic:"receipt",             url:U.DETTES, txt:function(d){return "Un remboursement de "+(+d.montant||0)+" $ sera attendu de vous.";}},
  106:{n:C.BOUT, ic:"needle",         url:"",          txt:function(d){return "Un mauvais sort vous frappe : un objet est apparu dans votre inventaire. Il agit jusqu'au "+esc(d.jusqu)+", sur "+esc(d.portee)+".";}},
   
  /* --- Missions des Maringouins --- */
  110:{n:C.MIS,  ic:"mosquito",       url:U.MISSIONS,  txt:function(d){return "Nouvelle mission ouverte : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; ; prime "+(+d.prime||0)+" $.";}},
  111:{n:C.MIS,  ic:"user-check",     url:U.MISSIONS,  txt:function(d){return esc(d.chef)+" prend la tête de votre mission &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  112:{n:C.MIS,  ic:"comment-dollar", url:U.MISSIONS,  txt:function(d){return "Renégociation de la prime sur &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; : "+(+d.montant||0)+" $ demandés.";}},
  113:{n:C.MIS,  ic:"handshake",      url:U.MISSIONS,  txt:function(d){return "Votre renégociation sur &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; a été "+(d.ok?"acceptée":"refusée")+".";}},
  114:{n:C.MIS,  ic:"inbox-in",       url:U.MISSIONS,  txt:function(d){return "La mission &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; demande votre validation.";}},
  115:{n:C.MIS,  ic:"sack-dollar",    url:U.MISSIONS,  txt:function(d){return "Mission &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; validée : "+(+d.montant||0)+" $ vous ont été versés.";}},
  116:{n:C.MIS,  ic:"rotate-left",    url:U.MISSIONS,  txt:function(d){return "Faute de cellule volontaire, &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; est close. Votre prime vous est rendue.";}},
  /* --- Les coups montés par les Maringouins eux-mêmes ---
     Même règle qu'ailleurs : la notification annonce, elle ne raconte pas.
     Le 119 ne dit ni quoi ni pourquoi : il est lisible dans une liste,
     parfois par-dessus l'épaule de quelqu'un. */
  117:{n:C.MIS,  ic:"hand-fist",       url:U.MISSIONS,  txt:function(d){return "Un coup se monte : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; ("+esc(d.cellule)+").";}},
  118:{n:C.MIS,  ic:"user-add",        url:U.MISSIONS,  txt:function(d){return esc(d.pseudo)+" prend un rôle sur &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  119:{n:C.MIS,  ic:"eye-crossed",     url:U.MISSIONS,  txt:function(d){return "Sur &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;, quelque chose vous attend que personne d'autre ne doit savoir. Ouvrez le tableau.";}},
   
  /* --- Dossiers de la Main de la Providence ---
     Règle : la notification annonce, elle ne raconte pas. Aucun montant,
     aucun doigt, aucun motif — le tableau filtre déjà ce que chacun peut voir. */
  120:{n:C.MAIN, ic:"hands-usd",      url:U.DETTES,    txt:function(){return "La Main estime nécessaire de recouvrer la dette que vous avez contractée auprès d'elle. Veuillez consulter le tableau des dettes.";}},
  121:{n:C.MAIN, ic:"comment-check",  url:U.DETTES,    txt:function(d){return esc(d.pseudo)+" a "+(d.ok?"donné":"refusé")+" son accord sur un dossier.";}},
  122:{n:C.MAIN, ic:"folder-open",    url:U.DETTES,    txt:function(d){return "Nouveau dossier ouvert : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  123:{n:C.MAIN, ic:"user-shield",    url:U.DETTES,    txt:function(d){return "La Main s'est saisie du dossier &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  124:{n:C.MAIN, ic:"lock",           url:U.DETTES,    txt:function(d){return "Une somme de "+(+d.montant||0)+" $ est retenue sur votre solde.";}},
  125:{n:C.MAIN, ic:"badge-check",    url:U.DETTES,    txt:function(){return "Votre dette envers la Main est acquittée.";}},
  126:{n:C.MAIN, ic:"shield-check",   url:U.DETTES,    txt:function(d){return esc(d.pseudo)+" fait appel à la protection de la Main.";}},
  127:{n:C.MAIN, ic:"inbox-in",      url:U.DETTES, txt:function(d){return "Le dossier &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; demande votre validation.";}},
  128:{n:C.MAIN, ic:"unlock",        url:U.DETTES, txt:function(){return "La somme retenue sur votre solde a été libérée.";}},

  /* --- Faiseuses d'Anges --- */
  130:{n:C.FAV,  ic:"hand-holding-heart", url:U.TACHES, txt:function(d){return "Une faveur est soumise au vote : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  131:{n:C.FAV,  ic:"comment-check",  url:U.TACHES,    txt:function(d){return "Votre demande de faveur a été "+(d.ok?"acceptée":"refusée")+".";}},
  132:{n:C.FAV,  ic:"comment-slash",  url:U.TACHES,    txt:function(){return "Un silence a été rompu. Le canal d'urgence est ouvert.";}},
  133:{n:C.FAV,  ic:"hands-heart",   url:U.TACHES,    txt:function(d){return "Nouvelle tâche ouverte : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; — appel à volontaires.";}},
  134:{n:C.FAV,  ic:"inbox-in",      url:U.TACHES,    txt:function(d){return "La tâche &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; demande votre validation.";}},
  135:{n:C.FAV,  ic:"address-book",  url:U.TACHES,    txt:function(){return "Vous avez été inscrit·e au réseau des Faiseuses d'Anges.";}},

  /* --- Panneau des enquêtes --- */
  140:{n:C.ENQ,  ic:"badge-sheriff",  url:U.ENQUETES,  txt:function(d){return "Nouvelle enquête ouverte : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  141:{n:C.ENQ,  ic:"user-add",       url:U.ENQUETES,  txt:function(d){return esc(d.pseudo)+" rejoint votre enquête &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  142:{n:C.ENQ,  ic:"user-add",       url:U.ENQUETES,  txt:function(d){return esc(d.pseudo)+" s'inscrit à l'enquête &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  143:{n:C.ENQ,  ic:"file-add",       url:U.ENQUETES,  txt:function(d){return "Un nouvel élément a été versé à &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  144:{n:C.ENQ,  ic:"hourglass-end",  url:U.ENQUETES,  txt:function(d){return "L'enquête &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; passe en instance de validation.";}},
  145:{n:C.ENQ,  ic:"inbox-in",       url:U.ENQUETES,  txt:function(d){return "L'enquête &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; demande votre validation.";}},
  146:{n:C.ENQ,  ic:"sack-dollar",    url:U.ENQUETES,  txt:function(d){return "Enquête &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; close : "+(+d.montant||0)+" $ vous ont été versés.";}},
  147:{n:C.ENQ,  ic:"user-crown",     url:U.ENQUETES,  txt:function(d){return esc(d.pseudo)+" demande à devenir référent de &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},

  /* --- Calendrier ---
     url sert de repli : surSujet() passe l'URL réelle du sujet, qui prime. */
  150:{n:C.CAL,  ic:"theater-masks",  url:"/calendar", txt:function(d){return "Nouvelle intrigue : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  151:{n:C.CAL,  ic:"calendar-star",  url:"/calendar", txt:function(d){return "Nouvel événement membre : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},

     /* --- Services de la Main nés de la boutique --- */
  160:{n:C.MAIN, ic:"comments-dollar", url:U.DETTES, txt:function(d){return "Nouveau service à négocier : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;"+(d.prix?" — prix proposé "+(+d.prix||0)+" $.":".");}},
  161:{n:C.MAIN, ic:"user-check",      url:U.DETTES, txt:function(d){return "La négociation &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; a trouvé preneur : "+esc(d.chef)+" s'en charge.";}},
  162:{n:C.MAIN, ic:"megaphone",       url:U.DETTES, txt:function(d){return "Service à rendre ouvert : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; — appel à volontaires.";}},
  163:{n:C.MAIN, ic:"balance-scale-left", url:U.DETTES, txt:function(d){return "Négociation close sur &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;"+(d.issue?" ("+esc(d.issue)+")":"")+" : "+(+d.montant||0)+" $ prélevés.";}},
  164:{n:C.MAIN, ic:"badge-check",     url:U.DETTES, txt:function(d){return "Votre dossier &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; est clos.";}},
  165:{n:C.MAIN, ic:"sack-dollar",     url:U.DETTES, txt:function(d){return "Dossier &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; clos : "+(+d.montant||0)+" $ vous ont été versés.";}},
  166:{n:C.MAIN, ic:"user-add",        url:U.DETTES, txt:function(d){return esc(d.pseudo)+" rejoint le dossier &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},

     /* --- Le tableau du hangar (La Flottille) ---
     Même règle que la Main : la notification annonce, elle ne raconte pas.
     Rien de ce qui est scellé ne passe par là. */
  170:{n:C.FLOT, ic:"anchor",         url:U.HANGAR, txt:function(d){return "Nouvelle opération au hangar : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; ; prime "+(+d.prime||0)+" $.";}},
  171:{n:C.FLOT, ic:"user-check",     url:U.HANGAR, txt:function(d){return esc(d.chef)+" prend la tête de votre opération &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  172:{n:C.FLOT, ic:"comment-dollar", url:U.HANGAR, txt:function(d){return "On demande davantage sur &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; : "+(+d.montant||0)+" $.";}},
  173:{n:C.FLOT, ic:"handshake",      url:U.HANGAR, txt:function(d){return "Votre demande sur &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; a été "+(d.ok?"acceptée":"refusée")+".";}},
  174:{n:C.FLOT, ic:"inbox-in",       url:U.HANGAR, txt:function(d){return "Le hangar demande votre validation : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  175:{n:C.FLOT, ic:"sack-dollar",    url:U.HANGAR, txt:function(d){return "&laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; est close : "+(+d.montant||0)+" $ vous ont été versés.";}},
  176:{n:C.FLOT, ic:"rotate-left",    url:U.HANGAR, txt:function(d){return "Faute de preneur, &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; est close. Votre prime vous est rendue.";}},

  177:{n:C.FLOT, ic:"ship",           url:U.HANGAR, txt:function(){return "Un capitaine se charge de votre départ. Tenez-vous prêt·e.";}},
  178:{n:C.FLOT, ic:"scale-balanced", url:U.HANGAR, txt:function(){return "Le staff a tranché ce qu'il est advenu de vous pendant votre absence.";}},
  179:{n:C.FLOT, ic:"file-signature", url:U.DETTES, txt:function(d){return "La Main a reporté sur vous une dette qu'elle ne pouvait plus recouvrer ailleurs. Consultez le tableau des dettes.";}},
   
  180:{n:C.FLOT, ic:"water",          url:U.HANGAR, txt:function(d){return "Une marée se prépare : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;. Des postes sont ouverts à qui veut.";}},
  181:{n:C.FLOT, ic:"user-add",       url:U.HANGAR, txt:function(d){return esc(d.pseudo)+" prend un poste sur &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  182:{n:C.FLOT, ic:"comment-info",   url:U.HANGAR, txt:function(d){return esc(d.pseudo)+" a rendu compte sur &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  183:{n:C.FLOT, ic:"lightbulb-on",   url:U.HANGAR, txt:function(d){return "Vous avez trouvé quelque chose pendant &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;. C'est au registre.";}},
  184:{n:C.FLOT, ic:"envelope-dot",   url:U.HANGAR, txt:function(){return "On vous propose une information à vendre. Elle tombe dans trois jours.";}},
  185:{n:C.FLOT, ic:"coins",          url:U.HANGAR, txt:function(d){return "Votre information a trouvé preneur : "+(+d.montant||0)+" $.";}},
  186:{n:C.FLOT, ic:"user-slash",     url:U.HANGAR, txt:function(d){return "Votre poste sur &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; a été marqué abandonné.";}},

   /* --- The Houma Courier --- */
  190:{n:C.COUR, ic:"inbox-in",      url:U.COURIER, txt:function(d){return "Nouvelle soumission au Courier : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;, de "+esc(d.pseudo)+".";}},
  191:{n:C.COUR, ic:"envelope-dot",  url:U.COURIER, txt:function(d){return esc(d.pseudo)+" a repris &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; après retouche.";}},
  192:{n:C.COUR, ic:"comment-info",  url:U.COURIER, txt:function(d){return "La rédaction du Courier demande une retouche sur &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;. Vous avez quatorze jours.";}},
  193:{n:C.COUR, ic:"newspaper",     url:U.COURIER, txt:function(d){return "&laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; paraît dans The Houma Courier."+(+d.montant?" "+(+d.montant)+" $ vous ont été versés.":"");}},
  194:{n:C.COUR, ic:"cross-circle",  url:U.COURIER, txt:function(d){return "La rédaction du Courier n'a pas retenu &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;."+(+d.rendu?" "+(+d.rendu)+" $ vous ont été rendus.":"");}},
  195:{n:C.COUR, ic:"hourglass-end", url:U.COURIER, txt:function(d){return "&laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; est mis au marbre : il paraîtra plus tard.";}},
  196:{n:C.COUR, ic:"comment-check", url:U.COURIER, txt:function(d){return "Un texte à paraître dans le Courier cite votre personnage : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;. Votre accord est demandé.";}},
  197:{n:C.COUR, ic:"user-slash",    url:U.COURIER, txt:function(d){return esc(d.pseudo)+" refuse d'être cité·e dans &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  198:{n:C.COUR, ic:"newspaper",     url:U.COURIER, txt:function(d){return "Votre personnage est cité dans &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;, qui vient de paraître.";}},
  199:{n:C.COUR, ic:"megaphone",     url:U.COURIER, txt:function(d){return "À la une du Houma Courier : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  200:{n:C.COUR, ic:"hourglass-end", url:U.COURIER, txt:function(d){return "Votre "+esc(d.quoi||"annonce")+" &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; expire dans "+(+d.jours||0)+" jour"+((+d.jours||0)>1?"s":"")+".";}},

     /* --- Le tableau du Carrefour (Braconneurs / Ashlanders) ---
     Même règle qu'ailleurs : la notification annonce, elle ne raconte pas.
     Rien de ce qui est privé ne passe par là — ni l'information d'un intérêt,
     ni le contenu d'un indice fermé, ni, surtout, le rôle de qui que ce soit. */
  201:{n:C.CARR, ic:"target",         url:U.CARREFOUR, txt:function(d){return "Une chasse à prime est affichée au Carrefour : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; ; prime "+(+d.prime||0)+" $.";}},
  202:{n:C.CARR, ic:"user-add",       url:U.CARREFOUR, txt:function(d){return esc(d.pseudo)+" s'inscrit à votre chasse &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  203:{n:C.CARR, ic:"lock",           url:U.CARREFOUR, txt:function(d){return "Les inscriptions sont closes sur &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;. La chasse peut commencer.";}},
  204:{n:C.CARR, ic:"eye-crossed",    url:U.CARREFOUR, txt:function(d){return "Sur &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;, quelque chose vous attend que personne d'autre ne doit savoir. Ouvrez le tableau.";}},
  205:{n:C.CARR, ic:"magnifying-glass-eye", url:U.CARREFOUR, txt:function(d){return "Vous avez trouvé quelque chose sur &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;. C'est désormais public, à votre nom.";}},
  206:{n:C.CARR, ic:"scale-balanced", url:U.CARREFOUR, txt:function(d){return "La chasse &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; est réglée.";}},
  207:{n:C.CARR, ic:"users-alt",      url:U.CARREFOUR, txt:function(d){return "Mission au Carrefour : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  208:{n:C.CARR, ic:"user-check",     url:U.CARREFOUR, txt:function(d){return esc(d.pseudo)+" tient un intérêt dans &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  209:{n:C.CARR, ic:"sack-dollar",    url:U.CARREFOUR, txt:function(d){return "&laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; est close : "+(+d.montant||0)+" $ vous ont été versés.";}},

        /* --- Le tableau des secrets (Sorcières du Baron / Spectres) ---
     Même règle qu'ailleurs, et plus strictement encore : la notification
     annonce, elle ne raconte pas. Le 210 ne dit JAMAIS ce qui est réclamé — le
     PJ visé le lit dans la fiche, pas dans un bandeau qu'on peut lire par-dessus
     son épaule. Le 222 ne nomme ni le secret ni la dépositaire : l'avis de fuite
     est anonyme pour tout le monde, elle comprise. */
  210:{n:C.SORC, ic:"hand-holding-heart", url:U.SECRETS, txt:function(){return "Les Sorcières réclament quelque chose de votre personnage. Consultez le tableau des secrets.";}},
  211:{n:C.SORC, ic:"snake",          url:U.SECRETS, txt:function(d){return "Au tableau des secrets, "+esc(d.quoi||"une fiche")+" : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  212:{n:C.SORC, ic:"book-bookmark",  url:U.SECRETS, txt:function(){return "Un secret s'est ajouté au registre.";}},
  213:{n:C.SORC, ic:"user-check",     url:U.SECRETS, txt:function(d){return esc(d.pseudo)+(d.ok?" s'exécute sur ":" refuse ")+"&laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  214:{n:C.SORC, ic:"badge-check",    url:U.SECRETS, txt:function(){return "Votre créance envers les Sorcières est acquittée.";}},
  215:{n:C.SORC, ic:"inbox-in",       url:U.SECRETS, txt:function(d){return "Le tableau des secrets demande votre validation : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  216:{n:C.SORC, ic:"cross-circle",   url:U.SECRETS, txt:function(){return "Votre proposition à l'avant-poste n'a pas été retenue.";}},
  217:{n:C.SORC, ic:"ship",           url:U.SECRETS, txt:function(){return "Quelqu'un vous attend à la plateforme. Tenez-vous prêt·e.";}},
  218:{n:C.SORC, ic:"user-check",     url:U.SECRETS, txt:function(){return "Une Sorcière prend votre séance. La nuit peut commencer.";}},
  219:{n:C.SORC, ic:"dice-d6",        url:U.SECRETS, txt:function(d){return "Le dé est tombé sur &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; : un fait reste à écrire.";}},
  220:{n:C.SORC, ic:"lightbulb-on",   url:U.SECRETS, txt:function(){return "Un secret sur l'objet vous est révélé lors de votre séance.";}},
  221:{n:C.MAIN, ic:"comment-quote",  url:U.DETTES,  txt:function(){return "Un murmure est remonté du bayou. Il est au tableau des dettes.";}},
  222:{n:C.SORC, ic:"ear-deaf",       url:U.SECRETS, txt:function(){return "Un secret n'est pas tombé dans l'oreille d'un sourd.";}},

     /* --- Les événements ---
     Même règle qu'ailleurs : la notification annonce, elle ne raconte pas.
     Le 230 ne dit pas ce que contient la proposition — on va la lire. */
  230:{n:C.EV, ic:"thumbs-up",     url:U.EVENTS, txt:function(d){return esc(d.de)+" vous demande d'appuyer une proposition d'événement : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;. Vous avez sept jours.";}},
  231:{n:C.EV, ic:"comment-check", url:U.EVENTS, txt:function(d){return "Votre demande &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; a été "+esc(d.etat)+".";}},
  232:{n:C.EV, ic:"inbox-in",      url:U.EVENTS, txt:function(d){return "Une demande d'événement attend le staff : &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;, de "+esc(d.de)+".";}},
  233:{n:C.EV, ic:"stamp",         url:U.EVENTS, txt:function(d){return "Votre demande &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; a été "+esc(d.etat)+".";}},
  234:{n:C.EV, ic:"bell-ring",     url:U.EVENTS, txt:function(d){return "&laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; vient d'ouvrir. Vous aviez demandé à être prévenu·e.";}},
  235:{n:C.EV, ic:"flag-alt",      url:U.EVENTS, txt:function(d){return "&laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; est terminé. Votre participation a été confirmée.";}},
  236:{n:C.EV, ic:"link-alt",      url:U.EVENTS, txt:function(d){return esc(d.pseudo)+" joint un sujet à &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo;.";}},
  237:{n:C.EV, ic:"calendar-star", url:U.EVENTS, txt:function(d){return "Votre événement &laquo;&nbsp;"+esc(d.titre)+"&nbsp;&raquo; est créé. Complétez sa fiche, puis ouvrez-la quand votre sujet sera prêt.";}},

  /* --- Absences (rappel d'expiration, veille + jour J) — émis par RC.rappelerExpirations --- */
  240:{n:C.ABS, ic:"hourglass-end", url:U.ABSENCES, txt:function(d){return "Ton absence déclarée se termine le "+esc(d.fin)+". Prolonge-la ou déclare ton retour sur le panneau des absences.";}},
  241:{n:C.ABS, ic:"hourglass-end", url:U.ABSENCES, txt:function(d){return "L'absence de "+esc(d.pseudo)+" se termine le "+esc(d.fin)+".";}}
};

/* préfixes de titre → type de notification */
var TAGS = [["[INTRIGUE]", 150], ["[EV. MEMBRE]", 151]];

/* ===================== UTILS ===================== */
function E() { return window.EcoCore; }
function ok() { return !!(E() && E().firebaseUpdate && E().firebaseGet); }
function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
/* clé Firebase valide : ni . $ # [ ] / */
function cle(s) { return String(s == null ? "" : s).replace(/[.$#\[\]\/]/g, "_"); }
function newId(ts) { return "tdl_" + ts + "_" + Math.random().toString(36).slice(2, 7); }
function monUid() { try { var u = parseInt(_userdata.user_id, 10); return u > 0 ? String(u) : null; } catch (e) { return null; } }
function monPseudo() { try { return _userdata.username ? String(_userdata.username).trim() : null; } catch (e) { return null; } }
/* un échec d'émission ne doit jamais casser un panel — mais jamais se taire non plus */
function rate(e) { if (window.console) console.warn("[EcoNotif]", e); }

/* ===================== INDEX ===================== */
var INV = null;   /* pseudo → uid */
var MEM = null;   /* snapshot membres */

function charger() {
  if (INV && MEM) return Promise.resolve();
  if (!ok()) return Promise.reject(new Error("EcoCore absent"));
  /* [MAJ] deux branches ciblées au lieu de la racine : ~3 ko contre 126. */
  return Promise.all([
    E().firebaseGet(CFG.NODE_MEMBRES),
    E().firebaseGet(CFG.NODE_UID)
  ]).then(function (r) {
    MEM = r[0] || {};
    INV = {};
    var ix = r[1] || {};
    Object.keys(ix).forEach(function (uid) {
      var p = String(ix[uid] == null ? "" : ix[uid]).trim();
      if (p) INV[p] = String(uid);
    });
  });
}

/* pseudos → { uids, restes } ; l'émetteur ne se notifie jamais lui-même */
function resoudre(pseudos) {
  var moiU = monUid(), moiP = monPseudo(), uids = [], restes = [], vus = {};
  [].concat(pseudos || []).forEach(function (p) {
    p = String(p == null ? "" : p).trim();
    if (!p || p === moiP) return;
    var u = INV[p] || null;
    if (u) {
      if (u === moiU || vus["u" + u]) return;
      vus["u" + u] = 1; uids.push(u);
    } else {
      if (vus["p" + p]) return;
      vus["p" + p] = 1; restes.push(p);
    }
  });
  return { uids: uids, restes: restes };
}

function membresDe(bande) {
  return Object.keys(MEM || {}).filter(function (p) {
    var h = MEM[p] && MEM[p].hors_la_loi;
    return !!(h && h.bande === bande);
  });
}

/* ===================== ÉMISSION ===================== */
function paquet(type, d, ref) {
  var def = NOTIFS[type];
  d = d || {};
  return {
    t: type,
    txt: def.txt(d),
    url: d.url || def.url || "",
    ts: Date.now(),
    lu: false,
    ref: ref || ""
  };
}

/* fan-out : 1 PATCH multi-chemins, chemins BRUTS (jamais encodeURIComponent) */
function envoyer(pseudos, type, d, ref) {
  if (!NOTIFS[type] || !ok()) return Promise.resolve();
  return charger().then(function () {
    var cib = resoudre(pseudos);
    if (!cib.uids.length && !cib.restes.length) return;
    var n = paquet(type, d, ref), id = newId(n.ts), up = {};
    cib.uids.forEach(function (u) { up[CFG.NODE + "/" + u + "/" + id] = n; });
    cib.restes.forEach(function (p) { up[CFG.NODE_PSEUDO + "/" + cle(p) + "/" + id] = n; });
    return E().firebaseUpdate(up);
  }).catch(function (e) { if (window.console) console.error("[EcoNotif] envoi", e); });
}

/* [MAJ v3-9] plafond + autopurge du canal global.
   Les clés « tdl_{ts}_{rand} » se trient chronologiquement par ordre
   lexicographique (timestamp 13 chiffres jusqu'en 2286) : inutile de lire
   les timestamps des annonces, l'ordre des clés suffit.
   Quand une annonce sort du plafond, ses entrées lues/masquees chez
   chaque membre deviennent du ballast mort : le même PATCH les efface.
   null sur un chemin absent est un no-op Firebase — pas de lecture de
   notifs_etat nécessaire, ni de risque. */
function trimGlobales() {
  if (!ok()) return Promise.resolve();
  return Promise.all([
    E().firebaseGet(CFG.NODE_GLOB),
    E().firebaseGet(CFG.NODE_UID)
  ]).then(function (r) {
    var annonces = r[0] || {}, uids = [];
    Object.keys(r[1] || {}).forEach(function (u) { if (r[1][u]) uids.push(u); });
    var ids = Object.keys(annonces).sort();
    if (ids.length <= CFG.GLOB_MAX) return;
    var vieux = ids.slice(0, ids.length - CFG.GLOB_MAX), up = {};
    vieux.forEach(function (id) {
      up[CFG.NODE_GLOB + "/" + id] = null;
      uids.forEach(function (u) {
        up[CFG.NODE_ETAT + "/" + u + "/lues/" + id] = null;
        up[CFG.NODE_ETAT + "/" + u + "/masquees/" + id] = null;
      });
    });
    return E().firebaseUpdate(up);
  });
}

/* canal global : une écriture unique, lue par tous via curseur individuel.
   Laisse remonter l'échec — annoncer() en a besoin pour relâcher son verrou.
   La purge roule ensuite en tâche de fond : son échec ne doit jamais
   faire échouer l'annonce ni relâcher le verrou à tort. */
function global(type, d, ref) {
  if (!NOTIFS[type] || !ok()) return Promise.resolve();
  var n = paquet(type, d, ref), up = {};
  up[CFG.NODE_GLOB + "/" + newId(n.ts)] = n;
  var pr = Promise.resolve(E().firebaseUpdate(up));
  pr.then(function () { return trimGlobales().catch(rate); }, rate);
  return pr;
}

/* verrou : sur un événement CONSTATÉ (pas cliqué), un seul client agit.
   Même patron que le drapeau rembourse du tableau des missions. */
function uneFois(verrou, fn) {
  if (!ok() || !E().firebaseTransaction) return Promise.resolve();
  var path = CFG.NODE_FAITS + "/" + encodeURIComponent(cle(verrou));
  var pr;
  try {
    pr = E().firebaseTransaction(path, function (cur) {
      if (cur) throw new Error("DEJA");
      return Date.now();
    });
  } catch (e) { return Promise.resolve(); }
  return Promise.resolve(pr).then(fn).catch(function (e) {
    if (e && e.message === "DEJA") return;
    if (window.console) console.error("[EcoNotif] verrou", e);
  });
}

/* ===================== ANNONCE DE SUJET =====================
   Aucun webhook sur FA, et aucun lien entre les sujets et les événements
   natifs : les intrigues sont de simples TOPICS repérés par le préfixe de
   leur titre. Le filtre est donc le préfixe, pas l'emplacement.

   DEUX VOIES, une seule annonce :
   - surSujet()      : on EST sur la page du sujet. Zéro requête, zéro délai,
                       l'auteur y atterrit dès qu'il poste.
   - traiterTopics() : filet de sécurité, derrière un balayage bridé.

   dernier_topic est un PLANCHER figé à l'amorçage, jamais déplacé ensuite ;
   la mémoire du « déjà annoncé » vit dans notifs_faits, une clé par sujet. */
function typeDe(titre) {
  var t = String(titre || "").toUpperCase();
  for (var i = 0; i < TAGS.length; i++) if (t.indexOf(TAGS[i][0]) >= 0) return TAGS[i][1];
  return null;
}
/* retrait du préfixe sans RegExp construite à la volée (source d'un ancien bug) */
function nettoyer(titre) {
  var t = String(titre || "");
  TAGS.forEach(function (x) {
    var i = t.toUpperCase().indexOf(x[0]);
    while (i >= 0) {
      t = t.slice(0, i) + t.slice(i + x[0].length);
      i = t.toUpperCase().indexOf(x[0]);
    }
  });
  return t.replace(/\s+/g, " ").trim();
}
/* [MAJ] une feuille, pas la racine */
function lirePlancher() {
  return Promise.resolve(E().firebaseGet(CFG.NODE_META + "/dernier_topic"))
    .then(function (v) { return parseInt(v, 10); });
}
function amorcer(valeur) {
  var up = {}; up[CFG.NODE_META + "/dernier_topic"] = valeur;
  return E().firebaseUpdate(up);
}

/* Verrou posé AVANT l'émission (atomique : deux lecteurs simultanés ne
   produisent qu'une annonce), relâché si l'émission échoue — sans quoi un
   accroc réseau condamnerait le sujet définitivement. */
function annoncer(id, type, titre, url) {
  return uneFois("top" + id, function () {
    return global(type, { titre: nettoyer(titre), url: url }, "top" + id)
      .catch(function (e) {
        var up = {}; up[CFG.NODE_FAITS + "/top" + id] = null;
        try { E().firebaseUpdate(up); } catch (x) {}
        throw e;
      });
  });
}

function surSujet() {
  var m = String(location.pathname).match(/^\/t(\d+)-/);
  if (!m || !ok()) return Promise.resolve();
  var id = parseInt(m[1], 10);
  var el = document.querySelector("h1.page-title, .topic-title, h1");
  var titre = ((el && el.textContent) || document.title || "").trim();
  var t = typeDe(titre);
  if (!id || !t) return Promise.resolve();
    return lirePlancher().then(function (plancher) {
    if (isNaN(plancher)) return amorcer(id);   /* amorçage : on note et on se tait */
    if (id <= plancher) return;
    return annoncer(id, t, titre, location.pathname);
  }).catch(rate);
}

function traiterTopics(evs) {
  if (!evs.length || !ok()) return;
  lirePlancher().then(function (plancher) {
    if (isNaN(plancher)) {                     /* amorçage : on note le plus haut */
      var max = 0;
      evs.forEach(function (e) { if (e.id > max) max = e.id; });
      return amorcer(max);
    }
    evs.forEach(function (e) {
      if (e.id <= plancher) return;
      var t = typeDe(e.titre);
      if (t) annoncer(e.id, t, e.titre, e.href).catch(rate);
    });
  }).catch(rate);
}

/* ===================== BALAYAGE ===================== */
/* liens de sujets d'une page : a.topictitle en priorité, sinon tout lien
   /tNN- (FA change de gabarit selon la page et le thème). */
function scanner(html) {
  var tmp = document.createElement("div");
  tmp.innerHTML = html;
  var liens = tmp.querySelectorAll("a.topictitle");
  if (!liens.length) liens = tmp.querySelectorAll('a[href*="/t"]');
  var out = [], vus = {};
  Array.prototype.forEach.call(liens, function (a) {
    var href = a.getAttribute("href") || "";
    var m = href.match(/\/t(\d+)-/);
    if (!m) return;
    var id = parseInt(m[1], 10);
    if (!id || vus[id]) return;
    var t = (a.getAttribute("title") || a.textContent || "").trim();
    if (!t) return;
    vus[id] = 1;
    out.push({ id: id, titre: t, href: href.replace(/^https?:\/\/[^\/]+/, "") });
  });
  return out;
}

/* page HTML → sujets ; tableau vide si la page est inexploitable */
function lirePage(url) {
  return fetch(url, { credentials: "same-origin" })
    .then(function (r) { return r.ok ? r.text() : ""; })
    .then(function (h) { return h ? scanner(h) : []; })
    .catch(function () { return []; });
}

function calendrier() {
  if (!monUid()) return;
  surSujet();                                 /* gratuit, à chaque page de sujet */

  /* Filet de sécurité : si l'auteur avait JS coupé, ou si le sujet a été
     déplacé ou renommé après coup, le balayage rattrape au passage suivant.
     Bridé parce que lui, il coûte une requête. */
  var last = 0;
  try { last = parseInt(localStorage.getItem(CFG.EV_CLE), 10) || 0; } catch (e) {}
  if (Date.now() - last < CFG.EV_THROTTLE) return;
  try { localStorage.setItem(CFG.EV_CLE, String(Date.now())); } catch (e) {}

  lirePage(CFG.SUJETS_URL).then(function (evs) {
    if (evs.length) { traiterTopics(evs); return; }
    var zones = (CFG.FORUMS && CFG.FORUMS.length)
      ? CFG.FORUMS
      : ((E() && E().RP_ZONES) || []);
    if (!zones.length) return;
    return Promise.all(zones.map(lirePage)).then(function (lots) {
      var tout = [], vus = {};
      lots.forEach(function (l) {
        l.forEach(function (e) { if (!vus[e.id]) { vus[e.id] = 1; tout.push(e); } });
      });
      traiterTopics(tout);
    });
  }).catch(rate);
}

/* ===================== API ===================== */
window.EcoNotif = {
  CFG: CFG, URLS: U, REGISTRE: NOTIFS,

  /* un ou plusieurs pseudos */
  a: function (cible, type, d, ref) { return envoyer([].concat(cible), type, d, ref); },

  /* une bande hors-la-loi : main, maringouins, braconneurs, faiseuses, sorcieres, flottille */
  bande: function (b, type, d, ref) {
    return charger().then(function () { return envoyer(membresDe(b), type, d, ref); })
      .catch(rate);
  },

  staff: function (type, d, ref) {
    var l = (E() && E().ADMIN_USERS) || [];
    return envoyer(l, type, d, ref);
  },

  /* tous les membres — canal global, jamais de fan-out */
  tous: function (type, d, ref) { return global(type, d, ref).catch(rate); },

  uneFois: uneFois,
  calendrier: calendrier,
  surSujet: surSujet,
  rafraichir: function () { INV = null; MEM = null; }
};

})();
