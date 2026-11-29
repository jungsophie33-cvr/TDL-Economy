// === SOS ECONOMIE – UI v9 ===
// Auteur : THE DROWNED LANDS
//
// RÔLE : affichage (solde du menu, champs dollars des posts et profils,
// cagnottes), inscription et renommage des membres, maintien du groupe-
// communauté via la classe group-N de FA, dons vers la cagnotte, toast de
// gain (showEcoGain, déménagé d'eco-core). Le panneau admin vit dans
// eco-admin-modal.js. Textes et valeurs : eco-config-v1.js. Styles :
// CSS-economie-v1.css.
//
// HISTORIQUE CONDENSÉ :
//   2026-06 résolution du membre par UID (lien /u{id}) plutôt que par le
//          pseudo gratté (absent sans groupe attribué) ;
//          groupe posé à la validation de fiche puis maintenu par
//          detecterGroupeFA (classe group-N -> GROUPES_FA) ;
//   v2     six lectures ciblées au lieu de la racine (~190 ko par appel) ;
//   v9     config externalisée, showEcoGain déménagé d'eco-core et passé en
//          classes CSS, préfixe [SOS], logs de routine retirés, textes des
//          alertes/bandeaux centralisés.

(function(){

  const {
    log, warn, err,
    getPseudo, getUserId, getMessagesCount,
    insertAfter, createErrorBanner,   // insertAfter conservé pour l'API, plus utilisé ici
    MONNAIE_NAME, GROUPS, ADMIN_USERS, DEFAULT_DOLLARS
  } = window.EcoCore;

  const CFG = window.EcoConfig;
  const TXT = CFG.TEXTES.ui;
  const PSEUDO_FONDATEUR = CFG.MEMBRE.PSEUDO_FONDATEUR;
  const GROUPE_FONDATEUR = CFG.MEMBRE.GROUPE_FONDATEUR;

  const enc = s => encodeURIComponent(s);

  // Lit les seules branches demandées et rend un « record » partiel, de la
  // même forme que celui que renvoyait safeReadBin(). Les fonctions en aval
  // continuent d'écrire record.membres, record.uid_index, etc.
  async function lireEco(branches){
    const vals = await Promise.all(branches.map(b => window.EcoCore.firebaseGet(b)));
    const rec = {};
    branches.forEach((b, i) => { rec[b] = vals[i] || {}; });
    return rec;
  }

  // ---------- TOAST DE GAIN ----------
  // [v9.1] Rendu en innerHTML : TEXTES.toastGain accepte les balises HTML
  // (icônes fi- du CDN Flaticon déjà chargé par le forum).
  // [v9] Déménagé d'eco-core ; styles dans CSS-economie-v1.css (.eco-toast-gain).
  function showEcoGain(gain){
    if(!gain || gain <= 0) return;
    const t = CFG.TEXTES;
    const n = document.createElement("div");
    n.className = "eco-toast-gain";
    // Toast de gain : champ toastGain rendu en HTML (icônes fi- admises).
    n.innerHTML = t.toastGain
      .replace("{montant}", gain)
      .replace("{monnaie}", MONNAIE_NAME);
    document.body.appendChild(n);
    setTimeout(()=>{ n.classList.add("eco-on"); }, t.toastDurees.apparition);
    setTimeout(()=>{ n.classList.remove("eco-on"); setTimeout(()=>n.remove(), t.toastDurees.fondu); }, t.toastDurees.affichage);
  }

  // ---------- RÉSOLUTION MEMBRE PAR UID ----------
  // Le lien profil /u{id} existe dans le mini-profil avec OU SANS groupe ; le
  // <strong> du pseudo, lui, n'apparaît qu'une fois un groupe attribué. On
  // résout d'abord par UID (robuste), avec repli sur le nom gratté.
  // Retourne { pseudo, membre } ou null.
  function resoudreMembre(post, record){
    if(!post || !record) return null;
    const idx     = record.uid_index || {};
    const membres = record.membres   || {};
    // On restreint la recherche à la zone pseudo pour éviter d'attraper
    // d'éventuels autres liens /u (avatar, signature, citations).
    const zone = post.querySelector(".sj-post-pseudo, .postprofile-name") || post;

    // 1) UID depuis un lien profil /u{id}
    for(const a of zone.querySelectorAll('a[href*="/u"]')){
      const m = (a.getAttribute("href") || "").match(/\/u(\d+)/);
      if(m){
        const pseudo = idx[m[1]];
        if(pseudo && membres[pseudo]) return { pseudo, membre: membres[pseudo] };
      }
    }

    // 2) Repli : nom gratté (strong si groupe, sinon premier lien-nom != "@")
    let nom = null;
    const strongEl = zone.querySelector("strong");
    if(strongEl) nom = strongEl.textContent.trim();
    if(!nom){
      const noms = [...zone.querySelectorAll('a[href*="/u"]')]
        .map(a => a.textContent.trim())
        .filter(t => t && t !== "@" && t.length > 1);
      nom = noms[0] || null;
    }
    return (nom && membres[nom]) ? { pseudo: nom, membre: membres[nom] } : null;
  }

  // ---------- DÉTECTION DU GROUPE-COMMUNAUTÉ (classe group-N de FA) ----------
  // FA n'écrit pas le nom du groupe en texte : seul un <span class="group-N …">
  // enfant du lien profil /u{uid} le porte. On lit cette classe pour le MEMBRE
  // COURANT sur la page en cours, on la mappe via GROUPES_FA, et on met à jour
  // Firebase UNIQUEMENT si elle diffère du groupe stocké.
  // Garde-fous :
  //   1. aucune classe group-N trouvée -> on ne touche à RIEN (jamais
  //      d'écrasement vers null : une page sans mini-profil ne doit pas
  //      effacer un groupe valide) ;
  //   2. ID hors de GROUPES_FA (staff, etc.) -> ignoré (on n'invente pas).
  async function detecterGroupeFA(uid, pseudo, record){
    if(!uid || !pseudo) return;
    const idTable = window.EcoCore.GROUPES_FA || {};

    let idDetecte = null;
    for(const a of document.querySelectorAll('a[href*="/u"]')){
      const m = (a.getAttribute("href") || "").match(/\/u(\d+)/);
      if(!m || m[1] !== String(uid)) continue;           // seulement MON profil
      const grpEl = a.querySelector('[class*="group-"]')
                 || (a.matches('[class*="group-"]') ? a : null);
      if(!grpEl) continue;
      const g = (grpEl.className || "").match(/group-(\d+)/);
      if(g){ idDetecte = g[1]; break; }
    }

    if(idDetecte === null) return;                       // garde-fou 1
    const communaute = idTable[idDetecte];
    if(!communaute) return;                              // garde-fou 2

    const actuel = record.membres?.[pseudo]?.group;
    if(actuel === communaute) return;                    // déjà à jour

    try{
      await window.EcoCore.writeField(
        "membres/" + enc(pseudo) + "/group", communaute
      );
      if(record.membres?.[pseudo]) record.membres[pseudo].group = communaute;
      log(`[groupe] ${pseudo} : "${actuel ?? "(aucun)"}" -> "${communaute}" (group-${idDetecte})`);
    }catch(e){ warn("[groupe] écriture échouée", e); }
  }

  // ---------- EXPORT ----------
  // [v9] Posé AVANT le branchement invité : l'ancienne version sortait avant
  // l'export, et eco-gain (qui déstructure window.EcoUI) plantait en TypeError
  // sur chaque page vue par un invité.
  window.EcoUI = { coreInit, updatePostDollars, showEcoGain };

  // ---------- VISITEUR ----------
  if(typeof _userdata==="undefined"||!_userdata||_userdata.user_id==-1||_userdata.username==="anonymous"){
    (async()=>{
      try{
        // trois branches (~3 ko) au lieu de la racine
        const record = await lireEco(["membres","uid_index","cagnottes"]);
        document.querySelectorAll(".sj-post-proftop,.post,.postprofile").forEach(post=>{
          const res = resoudreMembre(post, record);
          if(!res) return;
          const val = post.querySelector(".field-dollars span:not(.label)");
          if(val) val.textContent = res.membre.dollars ?? 0;
        });
        Object.entries(record.cagnottes).forEach(([g,v])=>{
          const el = document.getElementById(`eco-cag-${g.replace(/\s/g,"_")}`);
          if(el) el.textContent = v;
        });
      }catch(e){ warn("affichage invité", e); }
    })();
    return;
  }

  // ---------- UPDATE DOLLARS DANS LES POSTS ----------
  // Deux branches (~2,9 ko). Appelée à chaque fin d'initialisation, après
  // chaque gain et après chaque opération admin.
  async function updatePostDollars(){
    try{
      const record = await lireEco(["membres","uid_index"]);
      if(!Object.keys(record.membres).length) return;
      document.querySelectorAll(".sj-post-proftop,.post,.postprofile").forEach(post=>{
        const res = resoudreMembre(post, record);
        if(!res) return;
        const val = post.querySelector(".field-dollars span:not(.label)");
        if(val) val.textContent = res.membre.dollars ?? 0;
      });
    }catch(e){ err("updatePostDollars", e); }
  }

  // ---------- CORE INIT (écritures ciblées, plus aucun PUT racine) ----------
  async function coreInit(){
    const menu = document.querySelector(window.EcoCore.MENU_SELECTOR);
    if(!menu){ warn("Menu non trouvé"); return; }

    const loading = document.createElement("div");
    loading.id = "eco-loading";
    loading.textContent = TXT.chargement;
    // [v9.1] Flottant en haut de page (même emplacement que le toast de gain),
    // plus dans le menu. Styles : #eco-loading dans CSS-economie-v1.css.
    document.body.appendChild(loading);

    // Quatre branches (~3 ko) au lieu de la racine. doubles_comptes n'est
    // utile qu'au renommage, mais il est minuscule et le lire ici évite une
    // seconde requête dans ce cas.
    let record;
    try{ record = await lireEco(["membres","uid_index","cagnottes","doubles_comptes"]); }
    catch(e){
      err("lecture Firebase", e);
      const b = createErrorBanner(TXT.erreurLecture);
      b.classList.add("eco-flottant");
      loading.replaceWith(b);
      return;
    }

    // --- Cagnottes manquantes : init ciblée, sans écraser une valeur existante ---
    const cagManquantes = [];
    GROUPS.forEach(g => {
      if(record.cagnottes[g] === undefined){ record.cagnottes[g] = 0; cagManquantes.push(g); }
    });
    if(cagManquantes.length){
      try{
        await Promise.all(cagManquantes.map(g =>
          window.EcoCore.firebaseTransaction(
            "cagnottes/" + enc(g),
            cur => (cur == null ? 0 : cur)   // ne crée que si absente
          )
        ));
      }catch(e){ warn("init cagnottes", e); }
    }

    const pseudo = getPseudo(), uid = getUserId();

    if(!pseudo || pseudo.toLowerCase() === "anonymous" || uid === -1){
      // [v9.1] Bannière flottante éphémère : même place que le toast de gain,
      // retirée après invitesRefusesDureeMs (config).
      const b = createErrorBanner(TXT.invitesRefuses);
      b.classList.add("eco-flottant");
      loading.replaceWith(b);
      setTimeout(() => b.remove(), TXT.invitesRefusesDureeMs);
      return;
    }

    // --- Sync changement de pseudo (PATCH multi-chemins atomique) ---
    const ancienPseudo = record.uid_index[uid];
    const pseudoChange = ancienPseudo && ancienPseudo !== pseudo && record.membres[ancienPseudo];

    if(pseudoChange){
      // mutations locales (pour l'affichage qui suit)
      record.membres[pseudo] = record.membres[ancienPseudo];
      delete record.membres[ancienPseudo];
      record.uid_index[uid] = pseudo;

      const updates = {};
      updates["membres/" + pseudo]        = record.membres[pseudo];
      updates["membres/" + ancienPseudo]  = null;            // suppression
      updates["uid_index/" + uid]         = pseudo;

      const cles = new Set();
      if(record.doubles_comptes[ancienPseudo]){
        record.doubles_comptes[pseudo] = record.doubles_comptes[ancienPseudo];
        delete record.doubles_comptes[ancienPseudo];
        cles.add(pseudo); cles.add(ancienPseudo);
      }
      Object.entries(record.doubles_comptes).forEach(([gkey, groupe]) => {
        const arr = Array.isArray(groupe.comptes) ? groupe.comptes : Object.values(groupe.comptes || {});
        const idx = arr.indexOf(ancienPseudo);
        if(idx !== -1){ arr[idx] = pseudo; groupe.comptes = arr; cles.add(gkey); }
      });
      cles.forEach(k => {
        updates["doubles_comptes/" + k] = (k === ancienPseudo) ? null : record.doubles_comptes[k];
      });

      try{
        await window.EcoCore.firebaseUpdate(updates);
        log(`[uid-sync] Pseudo renommé : ${ancienPseudo} -> ${pseudo}`);
      }catch(e){
        err("[uid-sync] échec PATCH renommage — coreInit interrompu, réessai au prochain chargement", e);
        loading.remove();
        return;   // on n'écrit RIEN d'autre tant que la migration n'a pas abouti
      }
    }

    // --- Création ou mise à jour du membre (ciblée) ---
    // À la création, group = null (un non-validé n'a pas de communauté). Le
    // groupe sera posé par fiche-staff à la validation, puis maintenu par
    // detecterGroupeFA.
    if(!record.membres[pseudo]){
      record.membres[pseudo] = {
        uid,
        dollars: DEFAULT_DOLLARS,
        messages: getMessagesCount(),
        group: null,
        lastMessageThresholdAwarded: 0,
      };
      record.uid_index[uid] = pseudo;
      const updates = {};
      updates["membres/" + pseudo]  = record.membres[pseudo];
      updates["uid_index/" + uid]   = pseudo;
      await window.EcoCore.firebaseUpdate(updates).catch(e => err("création membre", e));
    } else {
      const m = record.membres[pseudo];
      const nb = getMessagesCount();
      if (m.messages !== nb) {                         // n'écrire que si ça a changé
        m.messages = nb;
        await window.EcoCore.writeField("membres/" + enc(pseudo) + "/messages", nb).catch(()=>{});
      }
      if(!m.uid){
        m.uid = uid; record.uid_index[uid] = pseudo;
        await window.EcoCore.firebaseUpdate({
          ["membres/" + pseudo + "/uid"]: uid,
          ["uid_index/" + uid]: pseudo
        }).catch(()=>{});
      }
    }

    // --- Détection / maintien du groupe-communauté via la classe group-N ---
    // Skippée pour le compte fondateur : son groupe est fixé par la règle
    // métier ci-dessous, pas par FA.
    if(pseudo !== PSEUDO_FONDATEUR){
      await detecterGroupeFA(uid, pseudo, record);
    }

    // --- Assignation forcée du compte fondateur (ciblée) ---
    if(pseudo === PSEUDO_FONDATEUR && record.membres[pseudo].group !== GROUPE_FONDATEUR){
      record.membres[pseudo].group = GROUPE_FONDATEUR;
      await window.EcoCore.writeField("membres/" + enc(pseudo) + "/group", GROUPE_FONDATEUR).catch(()=>{});
    }

    // --- Affichage solde courant (lecture ciblée hors cache) ---
    try{
      const sj = document.querySelector("#sj-dollars");
      if(sj){
        let solde = record.membres[pseudo].dollars ?? 0;
        try{
          const frais = await window.EcoCore.lireFrais(
            "membres/" + enc(pseudo) + "/dollars"
          );
          if(frais != null){
            solde = frais;
            record.membres[pseudo].dollars = frais;   // aligne le record en mémoire
          }
        }catch(e){ warn("solde frais indisponible — valeur en cache", e); }
        sj.textContent = solde;
      }
    }catch(e){ err("sync sj-dollars", e); }

    // --- Affichage cagnottes ---
    try{
      GROUPS.forEach(g => {
        const el = document.getElementById(`eco-cag-${g.replace(/\s/g,"_")}`);
        if(el) el.textContent = record.cagnottes[g] || 0;
      });
    }catch(e){ err("update eco-solde-box", e); }

    // --- Admin bar & trigger modal ---
    const adminBar     = document.getElementById("eco-admin-bar");
    const adminSection = document.getElementById("eco-admin-section");
    if(adminBar) adminBar.style.display = "flex";
    if(adminSection){
      if(ADMIN_USERS.includes(pseudo)) adminSection.style.display = "flex";
      else adminSection.remove();
    }

    // --- Boutons barre membre (non-admin) ---
    try{
      document.getElementById("eco-btn-cag")?.addEventListener("click", async()=>{
        // une branche de 121 octets au lieu de la racine
        const cag = await window.EcoCore.firebaseGet("cagnottes");
        alert(TXT.alerteCagnottes + "\n" + JSON.stringify(cag || {}, null, 2));
      });
      document.getElementById("eco-btn-shop")?.addEventListener("click", ()=>{
        location.href = TXT.urlBoutique;
      });

      // --- DON vers la cagnotte du groupe (écritures ciblées, anti-collision) ---
      document.getElementById("eco-btn-don")?.addEventListener("click", async () => {
        const montant = parseInt(prompt(TXT.don.promptMontant, "0"));
        if (isNaN(montant) || montant <= 0) return alert(TXT.don.montantInvalide);

        // la seule feuille du membre, pas la racine
        const membre = await window.EcoCore.firebaseGet("membres/" + enc(pseudo));
        const grp = membre?.group;
        if (!grp) return alert(TXT.don.groupeInconnu);
        const soldeAvant = membre.dollars || 0;
        const cagAvant   = (await window.EcoCore.firebaseGet("cagnottes/" + enc(grp))) || 0;
        if (soldeAvant < montant) return alert(TXT.don.fondsInsuffisants);

        const P    = enc(pseudo);
        const Pgrp = enc(grp);

        // 1) Débit atomique — contrôle de fonds REFAIT contre la valeur serveur
        try {
          await window.EcoCore.firebaseTransaction(
            "membres/" + P + "/dollars",
            cur => { const s = cur || 0; if (s < montant) throw new Error("FONDS_INSUFFISANTS"); return s - montant; }
          );
        } catch (e) {
          if (e && e.message === "FONDS_INSUFFISANTS") return alert(TXT.don.fondsInsuffisants);
          err("[DON] échec débit", e);
          return alert(TXT.don.erreurDebit);
        }

        // 2) Crédit cagnotte + journal ; remboursement si échec
        try {
          await window.EcoCore.firebaseTransaction("cagnottes/" + Pgrp, cur => (cur || 0) + montant);
          await window.EcoCore.firebasePush("donations", { date: new Date().toISOString(), membre: pseudo, groupe: grp, montant });
        } catch (e) {
          err("[DON] crédit échoué — remboursement", e);
          await window.EcoCore.firebaseTransaction("membres/" + P + "/dollars", cur => (cur || 0) + montant).catch(()=>{});
          return alert(TXT.don.annule);
        }

        alert(TXT.don.effectue);

        const el = document.querySelector("#sj-dollars");
        if (el) el.textContent = soldeAvant - montant;
        const cag = document.getElementById(`eco-cag-${grp.replace(/\s/g,"_")}`);
        if (cag) cag.textContent = cagAvant + montant;
      });
    }catch(e){ err("barre membre", e); }

    // --- Affichage dollars page profil (résolution par UID depuis l'URL /u{id}) ---
    try{
      const mUid = location.pathname.match(/^\/u(\d+)/);
      if(mUid){
        const profilField = document.querySelector(".sj-profil .field-dollars > dd > .field_uneditable");
        if(profilField){
          // uid_index puis la seule feuille du membre visé
          const p = (await window.EcoCore.firebaseGet("uid_index/" + mUid[1])) || null;
          const membre = p ? await window.EcoCore.firebaseGet("membres/" + enc(p)) : null;
          profilField.textContent = membre ? (membre.dollars ?? 0) : "0";
        }
      }
    }catch(e){ warn("[Profil] erreur", e); }

    loading.remove();
    updatePostDollars();
  }

})();
