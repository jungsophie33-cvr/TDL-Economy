// === SOS ECONOMIE – GAIN SYSTEM v2-4 ===
// Auteur : THE DROWNED LANDS
//
// RÔLE : gains automatiques après publication d'un message (barème par zone,
// bonus hashtags / réactivité / longueur, paliers de messages), recensement
// RP mensuel, journaux d'audit. Barèmes, zones et délais : eco-config-v1.js
// (GAINS). Le toast affiché est EcoUI.showEcoGain (eco-ui v9).
//
// HISTORIQUE CONDENSÉ :
//   v2-3 ancre #<id> pour viser le message publié (jamais « le dernier de la
//          page »), accumulateurs puis écritures ciblées en parallèle,
//          journal des gros bonus uniquement ;
//   v2-4  config externalisée, préfixe [SOS], emotes retirées des logs, logs
//          de debug retirés, capture du post consolidée (le double écouteur
//          click+submit et la relance 3 s étaient redondants avec le fallback
//          global ; le bouton visé est input[name="post"] = Envoyer, jamais
//          Prévisualiser), toast unique (palier + gain cumulés), clamp
//          Math.max(0,…) retiré de la transaction de gain (un gain n'est
//          jamais négatif).

(function(){

  if (!window.EcoCore || !window.EcoUI) {
    console.error("[SOS] eco-gain : eco-core ou eco-ui manquant — vérifier l'ordre de chargement.");
    return;
  }

  const {
    log, warn, err,
    getPseudo, getMessagesCount
  } = window.EcoCore;

  const { updatePostDollars, showEcoGain } = window.EcoUI;

  const CFG  = window.EcoConfig;
  const G    = CFG.GAINS;
  const CLES = CFG.CLES;

  // ---------- GAINS AUTOMATIQUES (barèmes : eco-config) ----------
  const GAIN_RULES      = G.GAIN_RULES;
  const TAG_BONUS       = G.TAG_BONUS;
  const FORUM_IDS       = G.FORUM_IDS;
  const RP_ZONES        = G.RP_ZONES;
  const MESSAGE_REWARDS = G.MESSAGE_REWARDS;

  // Exposé pour les scripts externes (recensement, notifications RP).
  window.EcoCore.RP_ZONES = RP_ZONES;

  // Le décompte fait autorité est celui affiché dans le message.
  function motsDuPost(post) {
    if (!post) return 0;
    var attr = parseInt(post.getAttribute("data-mots"), 10);
    if (!isNaN(attr)) return attr;

    var cible = post.querySelector(":scope > div") || post;
    var clone = cible.cloneNode(true);
    clone.querySelectorAll("blockquote, cite, .quote, .codebox, .spoiler, .post-wordcount")
         .forEach(function (n) { n.remove(); });
    var texte = (clone.textContent || "").replace(/\s+/g, " ").trim();
    return (texte.match(/\p{L}[\p{L}\p{N}'’-]*/gu) || []).length;
  }

  function getWordCountBonus(words) {
    let bonus = 0;
    G.LONGUEUR.forEach(p => { if (words > p.mots) bonus = p.bonus; });
    return bonus;
  }

  // Après publication, FA redirige vers …/tNN-slug#<id_du_post> : l'ancre
  // désigne le message qu'on vient d'écrire. Repli sur le dernier message si
  // l'ancre manque. Renvoie l'INDICE, pour que le bonus de réactivité puisse
  // viser le message précédent du même fil.
  function corpsDesPosts() {
    return Array.prototype.slice.call(document.querySelectorAll(".sj-post-msg"));
  }

  function indexPostCourant(corps) {
    if (!corps.length) return -1;
    var h = (location.hash || "").slice(1);
    var ancre = h ? (document.getElementById(h) || document.querySelector('a[name="' + h + '"]')) : null;
    if (ancre) {
      for (var i = 0; i < corps.length; i++) {
        var pos = ancre.compareDocumentPosition(corps[i]);
        if ((pos & Node.DOCUMENT_POSITION_FOLLOWING) || (pos & Node.DOCUMENT_POSITION_CONTAINED_BY)) return i;
      }
    }
    return corps.length - 1;
  }

  // Le texte vit dans le premier div enfant quand il y en a un ; sinon
  // l'élément lui-même. Évite d'attraper la signature ou un bloc de tags.
  function corpsTexte(el) {
    if (!el) return null;
    return el.querySelector(":scope > div") || el;
  }

  // --- ENREGISTREMENT DU POST AVANT ENVOI ---
  // Trois filets, par ordre de fiabilité :
  //   1. écouteur submit sur chaque formulaire (fid précis) ;
  //   2. fallback GLOBAL : capture de tout submit vers /post sur le document ;
  //   3. cas newtopic : mousedown sur le bouton Envoyer (input[name="post"])
  //      + beforeunload, car la création directe peut quitter la page sans
  //      déclencher l'événement submit.
  // [v2-4] L'écouteur click sur le premier bouton submit a été retiré : il se
  // déclenchait en double du submit ET visait possiblement « Prévisualiser ».
  function enregistrerPost(data) {
    try { sessionStorage.setItem(CLES.JUST_POSTED, JSON.stringify(data)); } catch (e) {}
  }

  function ecoAttachPostListeners() {
    const forms = document.querySelectorAll(
      'form[name="post"], form#quick_reply, form[action*="post"], form[action*="posting"], form#qrform'
    );

    forms.forEach(f => {
      if (f.__eco_listening) return;
      f.__eco_listening = true;

      f.addEventListener("submit", () => {
        try {
          const urlObj = new URL(f.action || location.href, location.origin);
          const mode = (urlObj.searchParams.get("mode") || f.querySelector('input[name="mode"]')?.value || "").toLowerCase();

          // Rien à enregistrer pour édition/suppression
          if (mode === "editpost" || mode === "delete") {
            try { sessionStorage.removeItem(CLES.JUST_POSTED); } catch (e) {}
            return;
          }

          const isNewTopic = location.href.includes("mode=newtopic");
          // ForumId : breadcrumb > input hidden f > fallback
          let forumId = null;
          const bc = document.querySelector(".sub-header-path");
          if (bc) {
            const links = Array.from(bc.querySelectorAll('a[href*="/f"]'));
            const last = links.pop();
            if (last) forumId = last.getAttribute("href");
          }
          if (!forumId) {
            const fInput = f.querySelector('input[name="f"]');
            forumId = fInput ? fInput.value : null;
          }
          if (!forumId) forumId = location.pathname;

          enregistrerPost({ t: Date.now(), newTopic: isNewTopic, fid: forumId, mode });
        } catch (e) { err("attachPostListeners", e); }
      });

      // Création directe d'un nouveau sujet (sans prévisualisation) :
      // capture avant que la page quitte.
      if (location.href.includes("mode=newtopic")) {
        const sendBtn = f.querySelector('input[name="post"], button[name="post"]')
                    || f.querySelector('input[type="submit"], button[type="submit"]');
        if (sendBtn) {
          sendBtn.addEventListener("mousedown", () => {
            try {
              const fid = f.querySelector("input[name='f']")?.value || location.pathname;
              enregistrerPost({ t: Date.now(), newTopic: true, fid });
            } catch (e) { err("newtopic mousedown", e); }
          });
        }
      }
    });
  }

  // Installer les écouteurs AU CHARGEMENT, après un petit délai (FA injecte
  // parfois tard). Seconde passe à 5 s : idempotente (garde __eco_listening),
  // elle rattrape un formulaire injecté après le premier passage.
  window.addEventListener("load", () => {
    setTimeout(() => { ecoAttachPostListeners(); }, G.DELAIS.ATTACHE_MS);
    setTimeout(() => { ecoAttachPostListeners(); }, 5000);
  });

  // Fallback avant de quitter la page de création de sujet.
  if (location.href.includes("/post") && location.href.includes("mode=newtopic")) {
    window.addEventListener("beforeunload", () => {
      try {
        const fInput = document.querySelector('input[name="f"]');
        const fid = fInput ? fInput.value : location.pathname;
        enregistrerPost({ t: Date.now(), newTopic: true, fid });
      } catch (e) { err("beforeunload newtopic", e); }
    });
  }

  // --- VÉRIFICATION APRÈS REDIRECTION (écriture atomique par sous-chemins) ---
  async function ecoCheckPostGain(info) {
    try {
      const s = info || JSON.parse(sessionStorage.getItem(CLES.JUST_POSTED) || "null");
      if (!s) return;

      if (s.mode === "editpost" || s.mode === "delete") {
        try { sessionStorage.removeItem(CLES.JUST_POSTED); } catch (e) {}
        return;
      }

      const pseudo = getPseudo();
      if (!pseudo) return;

      const href = location.href.toLowerCase();
      const isPreview = href.includes("/post") && !href.includes("mode=newtopic") && !href.includes("mode=reply");
      const isEdit = href.includes("mode=editpost");
      const isDelete = href.includes("mode=delete");
      if (isPreview || isEdit || isDelete) {
        try { sessionStorage.removeItem(CLES.JUST_POSTED); } catch (e) {}
        return;
      }

      // attendre la breadcrumb (max ANCRE_MAX_MS)
      await new Promise(resolve => {
        if (document.querySelector(".sub-header-path")) return resolve();
        const obs = new MutationObserver(() => {
          if (document.querySelector(".sub-header-path")) { obs.disconnect(); resolve(); }
        });
        obs.observe(document.body, { childList: true, subtree: true });
        setTimeout(() => { obs.disconnect(); resolve(); }, G.DELAIS.ANCRE_MAX_MS);
      });

      // La SEULE feuille du membre (~300 o) au lieu de la racine. Elle porte
      // tout ce dont ce bloc a besoin : l'existence du membre, son dernier
      // palier, et son solde pour l'affichage optimiste.
      const P   = encodeURIComponent(pseudo);
      const moi = await window.EcoCore.firebaseGet("membres/" + P);
      if (!moi) return;

      // ====== ACCUMULATEURS (rien n'est écrit avant la fin) ======
      let   deltaDollars = 0;                          // somme appliquée en UNE transaction
      let   nouveauPalier = null;                       // seuil de message, si franchi
      const journaux   = [];                           // [ [noeud, entrée], … ] -> push (POST)

      // ---- Détermination du chemin forum ----
      let path = "";
      const bc = document.querySelector(".sub-header-path");
      if (bc) {
        const links = Array.from(bc.querySelectorAll('a[href*="/f"]'));
        const last = links.pop();
        if (last) path = last.getAttribute("href").toLowerCase();
      }
      if (!path && s.fid) {
        path = String(s.fid).toLowerCase();
        if (/^\d+$/.test(path)) path = `/f${path}`;
      }
      if (!path) path = location.pathname.toLowerCase();

      const dansRP = RP_ZONES.some(z => path.includes(z));

      // ---- isNew ----
      let isNew = false;
      if (s.mode === "newtopic" || s.newTopic) isNew = true;
      if (s.mode === "editpost" || s.mode === "delete") isNew = false;

      // ---- GAIN DE BASE PAR ZONE ----
      let gain = 0;
      if (path.includes(FORUM_IDS.presentations)) {
        gain = isNew ? GAIN_RULES.presentation_new : GAIN_RULES.presentation_reply;
      } else if (path.includes(FORUM_IDS.preliens) || path.includes(FORUM_IDS.gestionPersos) || path.includes(FORUM_IDS.journalPersos)) {
        gain = isNew ? GAIN_RULES.preliens_or_gestion_new : GAIN_RULES.preliens_or_gestion_reply;
      } else if (dansRP) {
        gain = isNew ? GAIN_RULES.houma_terrebonne_new : GAIN_RULES.houma_terrebonne_reply;
      } else if (location.pathname.includes(FORUM_IDS.voteTopicName)) {
        if (!isNew) gain = GAIN_RULES.vote_topic_reply;
      }

      // ---- BONUS TAGS ----
      try {
        const corps = corpsDesPosts();
        const i = indexPostCourant(corps);
        if (i >= 0) {
          const clone = corpsTexte(corps[i]).cloneNode(true);
          clone.querySelectorAll("blockquote, cite").forEach(el => el.remove());
          const text = clone.textContent.toLowerCase();
          let tagBonus = 0;
          for (const [tag, bonus] of Object.entries(TAG_BONUS)) {
            if (text.includes(tag)) {
              tagBonus += bonus;
              // Journal réservé aux gros bonus (seuil : eco-config). Les +5/+10
              // suivent le rythme des posts et n'ont aucune valeur d'audit.
              if (bonus >= G.JOURNAL_BONUS_MIN) {
                journaux.push(["tags_usage", { date: new Date().toISOString(), membre: pseudo, tag, montant: bonus, url: location.href }]);
              }
            }
          }
          gain += tagBonus;
        }
      } catch (e) { warn("erreur tags", e); }

      // ---- BONUS RÉACTIVITÉ (RP) ----
      try {
        if (dansRP) {
          await new Promise(resolve => {
            let tries = 0;
            const iv = setInterval(() => {
              const p = document.querySelectorAll(".post, .sj-postmsg");
              if (p.length >= 2 || tries++ > 20) { clearInterval(iv); resolve(); }
            }, 200);
          });
          const posts = Array.from(document.querySelectorAll(".post, .sj-postmsg"));
          if (posts.length >= 2) {
            const prevPost = posts[posts.length - 2];
            const dateEl = prevPost.querySelector(".sj-post-date span:last-child");
            if (dateEl) {
              const rawText = dateEl.textContent.trim();
              const now = new Date();
              let prevDate = null;
              const matchHour = rawText.match(/(\d{1,2}):(\d{2})/);
              if (/Aujourd/i.test(rawText)) {
                prevDate = new Date(now);
                if (matchHour) prevDate.setHours(parseInt(matchHour[1]), parseInt(matchHour[2]), 0, 0);
              } else if (/Hier/i.test(rawText)) {
                prevDate = new Date(now); prevDate.setDate(now.getDate() - 1);
                if (matchHour) prevDate.setHours(parseInt(matchHour[1]), parseInt(matchHour[2]), 0, 0);
              } else {
                const clean = rawText.replace(/à/g, "").replace(/[-–]/g, " ").replace(/\s{2,}/g, " ").trim();
                prevDate = new Date(clean);
              }
              if (prevDate && !isNaN(prevDate)) {
                const hoursDiff = (Date.now() - prevDate.getTime()) / 36e5;
                for (const palier of G.REACTIVITE) {
                  if (hoursDiff < palier.heures) { gain += palier.bonus; break; }
                }
              }
            }
          }
        }
      } catch (e) { warn("[BONUS RP] erreur", e); }

      // ---- BONUS LONGUEUR (RP) ----
      try {
        if (dansRP) {
          await new Promise(resolve => {
            let tries = 0;
            const iv = setInterval(() => {
              if (corpsDesPosts().length > 0 || tries++ > 20) { clearInterval(iv); resolve(); }
            }, 200);
          });
          const corps = corpsDesPosts();
          const i = indexPostCourant(corps);
          if (i >= 0) {
            const wordCount = motsDuPost(corps[i]);
            const lengthBonus = getWordCountBonus(wordCount);
            // Journal conditionné au gain : n'enregistre que les posts RP
            // primés, jamais les 0 $.
            if (lengthBonus > 0) {
              gain += lengthBonus;
              journaux.push(["rewards_wordcount", { date: new Date().toISOString(), membre: pseudo, mots: wordCount, montant: lengthBonus, url: location.href }]);
            }
          }
        }
      } catch (e) { warn("[BONUS LONGUEUR] erreur", e); }

      // ---- PALIERS DE MESSAGES ----
      try {
        const msgCount = getMessagesCount();
        const lastAward = moi.lastMessageThresholdAwarded || 0;
        const nextReward = MESSAGE_REWARDS.find(r => msgCount >= r.threshold && r.threshold > lastAward);
        if (nextReward) {
          deltaDollars += nextReward.reward;
          nouveauPalier = nextReward.threshold;
          log(`[PALIER] ${pseudo} -> ${nextReward.threshold} msg -> +${nextReward.reward}`);
        }
      } catch (e) { warn("erreur paliers", e); }

      // ---- Total du gain de post ----
      if (gain > 0) deltaDollars += gain;

      // [v2-4] Toast unique : palier et gain cumulés en un seul affichage.
      if (deltaDollars > 0) showEcoGain(deltaDollars);

      // ====== ÉCRITURES CIBLÉES (chemins disjoints entre membres) ======
      const ecritures = [];

      // dollars : transaction atomique (palier + gain combinés)
      if (deltaDollars !== 0) {
        ecritures.push(
          window.EcoCore.firebaseTransaction(
            "membres/" + P + "/dollars",
            cur => (cur || 0) + deltaDollars
          )
        );
        // affichage optimiste immédiat (le serveur calculera la même valeur)
        const soldeAffiche = (moi.dollars || 0) + deltaDollars;
        const el1 = document.getElementById("sj-dollars");           if (el1) el1.textContent = soldeAffiche;
        const el2 = document.querySelector(".field-dollars span:not(.label)"); if (el2) el2.textContent = soldeAffiche;
      }

      // compteur de messages FA
      ecritures.push(window.EcoCore.writeField("membres/" + P + "/messages", getMessagesCount()));

      // seuil de palier (si franchi)
      if (nouveauPalier !== null) {
        ecritures.push(window.EcoCore.writeField("membres/" + P + "/lastMessageThresholdAwarded", nouveauPalier));
      }

      // recensement RP mensuel
      if (dansRP) {
        const moisCle = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;
        ecritures.push(
          window.EcoCore.firebaseTransaction(
            "membres/" + P + "/rp_par_mois/" + moisCle,
            cur => (cur || 0) + 1
          )
        );
        ecritures.push(window.EcoCore.writeField("membres/" + P + "/dernier_rp", new Date().toISOString()));
      }

      // journaux (append concurrent-safe)
      journaux.forEach(([noeud, data]) => ecritures.push(window.EcoCore.firebasePush(noeud, data)));

      // tout en parallèle ; un échec isolé n'annule pas les autres
      try {
        await Promise.all(ecritures.map(p => p.catch(e => warn("écriture gain", e))));
      } catch (e) { err("écriture gains", e); }

      // cache local invalidé pour refléter les nouvelles valeurs
      window.EcoCore.invalidateCache();
      updatePostDollars();

      // mise à jour visuelle dès que le nouveau post apparaît
      try {
        const observer = new MutationObserver((m, obs) => {
          if (document.querySelectorAll(".sj-post-proftop, .post, .postprofile").length > 0) {
            obs.disconnect();
            updatePostDollars();
          }
        });
        observer.observe(document.body, { childList: true, subtree: true });
      } catch (e) { warn("échec observation DOM", e); }

    } catch (e) {
      err("ecoCheckPostGain", e);
    }
  }

  // --- POST-DELAY (après redirection Forumactif) ---
  window.addEventListener("load", () => {
    setTimeout(async () => {
      const s = sessionStorage.getItem(CLES.JUST_POSTED);
      if (!s) return;
      const data = JSON.parse(s);
      const age = Date.now() - data.t;
      if (age > G.DELAIS.AGE_MAX_MS) { try { sessionStorage.removeItem(CLES.JUST_POSTED); } catch (e) {} return; }
      await ecoCheckPostGain(data);
      try { sessionStorage.removeItem(CLES.JUST_POSTED); } catch (e) {}
    }, G.DELAIS.VERIF_MS);
  });

  // ---------- FALLBACK GLOBAL (intercepte tout submit vers /post) ----------
  document.addEventListener("submit", e => {
    try {
      const form = e.target;
      if (!form || !form.action) return;
      if (!form.action.includes("/post")) return;   // seulement les formulaires de post FA

      const urlObj = new URL(form.action, location.origin);
      const mode = (urlObj.searchParams.get("mode") || form.querySelector('input[name="mode"]')?.value || "").toLowerCase();

      // Ignorer édition / suppression
      if (mode === "editpost" || mode === "delete") {
        try { sessionStorage.removeItem(CLES.JUST_POSTED); } catch (e) {}
        return;
      }

      const isNewTopic = !!form.querySelector("input[name='subject']");
      let fid = form.querySelector("input[name='f']")?.value || location.pathname;

      enregistrerPost({ t: Date.now(), newTopic: isNewTopic, fid, mode });
    } catch (erreur) {
      err("interception submit", erreur);
    }
  }, true);

})();
