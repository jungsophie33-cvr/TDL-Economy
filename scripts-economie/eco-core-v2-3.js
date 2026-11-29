// === SOS ECONOMIE – CORE (Firebase) v2-3 ===
// Auteur : THE DROWNED LANDS
//
// RÔLE : identité (pont Forumactif -> Firebase), transport REST authentifié
// (lecture dédupliquée, transactions atomiques, PATCH multi-chemins), cache
// session 60 s, mouvements d'argent stricts, extracteurs de session.
// La configuration (identifiants, barèmes, textes) vit dans eco-config-v1.js,
// chargé AVANT ce script. Les styles vivent dans CSS-economie-v1.css.
//
// HISTORIQUE CONDENSÉ :
//   v1-9  jeton() redemande le token avant chaque appel, rejoue sur 401 ;
//   v1-10 débit strict mutualisé (debiterDollars refuse FONDS, jamais de
//         création de monnaie par plafonnement à zéro) ;
//   v1-11 pont d'identité faBridge : signInWithCustomToken, plus d'anonyme,
//          claims rafraîchis après 55 min, bandeau lecture seule ;
//   v1-12 getPseudo rend null pour l'invité FA ("Anonymous", uid -1) ;
//   v2-x  lectures ciblées + PATCH racine + cache répercutant les écritures ;
//   v2-3  config externalisée (eco-config), readBin supprimé (aucun appelant :
//          seule sa présence servait de sonde à fiche-init et eco-dc-init, qui
//          sondent désormais firebaseGet), styles externalisés (CSS-economie),
//          préfixe de log [SOS], toasts et bandeaux sans style inline,
//          reliquats jsonbin (BIN_ID, API_KEY, JSONBIN_BASE) retirés.

(function(){

  const CFG = window.EcoConfig;
  if (!CFG) { console.error("[SOS] eco-config manquant : charger eco-config-v1.js avant eco-core."); return; }

  // ---------- CONFIG (source unique : eco-config) ----------
  const FIREBASE_CONFIG = {
    apiKey:       CFG.FIREBASE.API_KEY,
    databaseURL:  CFG.FIREBASE.DATABASE_URL
  };
  const PONT_URL            = CFG.FIREBASE.PONT_URL;
  const PONT_RAFRAICHIR_MS  = CFG.FIREBASE.PONT_RAFRAICHIR_MIN * 60 * 1000;
  const CLES                = CFG.CLES;
  const CACHE_TTL           = CFG.CACHE.TTL_MS;
  const BRANCHES_MAX         = CFG.CACHE.BRANCHES_MAX;

  // ---------- Logs ----------
  window.addEventListener("error", e => console.error("[SOS] onerror:", e.error || e.message, e));
  window.addEventListener("unhandledrejection", e => console.error("[SOS] unhandled:", e.reason));
  function log(...a)  { try { console.log("[SOS]", ...a); } catch(e){} }
  function warn(...a) { try { console.warn("[SOS]", ...a); } catch(e){} }
  function err(...a)  { try { console.error("[SOS]", ...a); } catch(e){} }

  console.log("[SOS] eco-core v2-3 chargé");

  // ---------- AUTH FIREBASE (pont d'identité fa-bridge) ----------
  let _authToken = null;
  let _authUser  = null;        // objet user : redemander un token à tout moment
  let _authReady = false;
  let _authResolve = null;
  const _authPromise = new Promise(r => { _authResolve = r; });

  function loadFirebaseSDK() {
    return new Promise((resolve) => {
      if (window._firebaseAuthLoaded) { resolve(); return; }
      const scripts = CFG.FIREBASE.SDK_URLS;
      let loaded = 0;
      scripts.forEach(src => {
        const s = document.createElement("script");
        s.src = src;
        s.onload = () => { if (++loaded === scripts.length) { window._firebaseAuthLoaded = true; resolve(); } };
        document.head.appendChild(s);
      });
    });
  }

  // Extrait UNIQUEMENT le cookie de session Forumactif — jamais
  // document.cookie entier, et jamais le cookie lui-même dans un log.
  function cookiePont() {
    const m = document.cookie.match(/fa_thedrownedlands_forumactif_com_data=[^;]+/);
    return m ? m[0] : null;
  }

  // Bandeau « Connexion automatique » : un membre du forum sans la coche est
  // traité en invité par l'outillage (lecture seule, pas de dollars).
  function bandeauAutologin() {
    if (bandeauAutologin._vu) return;
    bandeauAutologin._vu = true;
    const t = CFG.TEXTES;
    const b = document.createElement("div");
    b.className = "eco-banniere-autologin";
    b.textContent = t.bandeauAutologin;
    document.body.appendChild(b);
    setTimeout(() => b.remove(), t.bandeauDureeMs);
  }

  // Appelle le pont et ouvre la session Firebase avec le custom token reçu.
  // Rend true si la session est ouverte, false sinon (l'appelant continue en
  // lecture seule, sans erreur bloquante).
  async function authentifierViaPont(auth) {
    const cookie = cookiePont();
    if (!cookie) {
      // Membre du forum SANS « Connexion automatique » : bandeau + lecture seule
      if (getPseudo()) bandeauAutologin();
      return false;
    }
    try {
      const r = await fetch(PONT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cookie: cookie })
      });
      if (r.status === 403) { log("Pont : session refusée — lecture seule"); return false; }
      if (!r.ok) { warn("Pont : erreur", r.status, "— lecture seule"); return false; }
      const rep = await r.json();
      if (!rep || !rep.token) { warn("Pont : réponse sans token — lecture seule"); return false; }
      await auth.signInWithCustomToken(rep.token);
      // le sign-in déclenche onIdTokenChanged, qui prend le relais
      localStorage.setItem(CLES.PONT_LAST, Date.now().toString());
      return true;
    } catch (e) {
      err("Pont : échec", e);
      return false;
    }
  }

  async function initFirebase() {
    await loadFirebaseSDK();
    if (!firebase.apps.length) {
      firebase.initializeApp(FIREBASE_CONFIG);
    }
    const auth = firebase.auth();

    // onIdTokenChanged, et NON onAuthStateChanged : ce dernier ignore les
    // renouvellements et laissait le token périmer au bout d'1 h.
    // Le callback se déclenche aussi immédiatement à l'inscription, avec l'état
    // courant : c'est lui qui lance le pont si besoin.
    //   - session ANONYME de l'ancien dispositif (uid non préfixé fa_) : on la
    //     déconnecte ; le null qui suit relance le pont ;
    //   - session fa_* de plus de 55 min : les claims sont FIGÉS à la signature
    //     du token — on repasse par le pont pour les rafraîchir.
    auth.onIdTokenChanged(async user => {
      if (user) {
        const dernier = parseInt(localStorage.getItem(CLES.PONT_LAST) || "0");
        if (!user.uid.startsWith("fa_") || (dernier && Date.now() - dernier > PONT_RAFRAICHIR_MS)) {
          log("Pont : session à renouveler, déconnexion avant re-authentification");
          await auth.signOut();   // onIdTokenChanged repartira sur null -> pont
          return;
        }
        _authUser  = user;
        _authToken = await user.getIdToken();
        _authReady = true;
        _authResolve();
      } else {
        // Session absente ou expirée -> passer par le pont d'identité.
        // signInAnonymously est retiré : plus aucune session sans identité
        // vérifiée par le forum.
        await authentifierViaPont(auth);
        _authReady = true;   // pont refusé ou absent -> lecture seule, pas d'erreur bloquante
        _authResolve();
      }
    });
  }

  // Lance l'init Firebase dès le chargement, MAIS seulement si le visiteur
  // n'est pas un invité FA.
  async function maybeInitAuth() {
    try {
      const uid = parseInt(_userdata?.user_id) || 0;
      const pseudo = _userdata?.username?.trim();
      if (!pseudo || pseudo.toLowerCase() === "anonymous" || uid <= 0) {
        _authReady = true;   // invité -> lecture seule sans token
        _authResolve();
        return;
      }
      await initFirebase();
    } catch(e) {
      _authReady = true;
      _authResolve();
    }
  }
  maybeInitAuth();

  // Renvoie toujours un token utilisable. getIdToken() rend celui qui est en
  // cache dans le SDK et le renouvelle de lui-même s'il expire — appelable
  // avant chaque requête sans coût. force = true impose un renouvellement
  // (rattrapage d'un 401 en vol). Invité (pas d'_authUser) : null.
  async function jeton(force) {
    await _authPromise;
    if (_authUser) {
      try { _authToken = await _authUser.getIdToken(!!force); }
      catch(e) { err("getIdToken", e); }
    }
    return _authToken;
  }

  // ---------- HELPERS FIREBASE REST ----------
  const BASE_URL = FIREBASE_CONFIG.databaseURL;

  // Exécute une requête authentifiée et la rejoue UNE fois sur 401, avec un
  // token forcé : couvre le cas où le token expire pendant la requête.
  async function requeteAuth(construire, libelle) {
    let tk = await jeton();
    let r = await construire(tk);
    if (r.status === 401) {
      warn(`${libelle} : token expiré en vol, renouvellement et nouvel essai`);
      tk = await jeton(true);
      r = await construire(tk);
    }
    return r;
  }

  // ---------- LECTURE (déduplication des appels concurrents) ----------
  // Deux modules qui demandent le même chemin en même temps partagent un seul
  // aller-retour réseau. La promesse est retirée dès qu'elle est résolue.
  const _enVol = Object.create(null);

  function firebaseGet(path) {
    const cle = String(path);
    if (_enVol[cle]) return _enVol[cle];
    const p = (async () => {
      const r = await requeteAuth(
        tk => fetch(`${BASE_URL}/${cle}.json${tk ? `?auth=${tk}` : ""}`),
        `GET ${cle}`
      );
      if (!r.ok) throw new Error(`Firebase GET ${r.status}`);
      return await r.json();
    })().finally(() => { delete _enVol[cle]; });
    _enVol[cle] = p;
    return p;
  }

  async function firebasePut(path, data) {
    if (!(await jeton())) throw new Error("Pas de token Firebase — écriture refusée");
    const r = await requeteAuth(
      tk => fetch(`${BASE_URL}/${path}.json?auth=${tk}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      }),
      `PUT ${path}`
    );
    if (!r.ok) throw new Error(`Firebase PUT ${r.status}`);
    return await r.json();
  }

  // Transaction atomique sur un chemin numérique (évite les collisions)
  async function firebaseTransaction(path, updateFn) {
    if (!(await jeton())) throw new Error("Pas de token");
    const url = `${BASE_URL}/${path}.json`;
    for (let i = 0; i < 5; i++) {
      // token redemandé à chaque tour : une transaction peut s'étaler sur
      // plusieurs secondes, et les 5 tentatives servent aussi au 401.
      const tk = await jeton();
      const getR = await fetch(`${url}?auth=${tk}&_=${Date.now()}`, {
        headers: { "X-Firebase-ETag": "true" }
      });
      if (getR.status === 401) { warn(`Transaction ${path} : token expiré (lecture)`); await jeton(true); continue; }
      const etag = getR.headers.get("ETag");
      const current = await getR.json();
      const next = updateFn(current);
      const putR = await fetch(`${url}?auth=${tk}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "if-match": etag },
        body: JSON.stringify(next)
      });
      // La valeur écrite est connue : on la pose dans le cache plutôt que de
      // le jeter — sinon chaque transaction force la relecture de la racine.
      if (putR.ok) {
        appliquerAuCache({ [path]: next });
        return await putR.json();
      }
      if (putR.status === 401) {
        warn(`Transaction ${path} : token expiré (écriture)`);
        await jeton(true);
        continue;
      }
      if (putR.status === 412) {
        warn(`Transaction conflit sur ${path}, retry ${i+1}/5`);
        await new Promise(r => setTimeout(r, 200 + Math.random() * 300));
        continue;
      }
      throw new Error(`Transaction PUT ${putR.status}`);
    }
    throw new Error("Transaction échouée après 5 tentatives");
  }

  // POST : ajoute un enfant à clé unique générée par le serveur
  async function firebasePush(path, data) {
    if (!(await jeton())) throw new Error("Pas de token Firebase — push refusé");
    const r = await requeteAuth(
      tk => fetch(`${BASE_URL}/${path}.json?auth=${tk}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      }),
      `POST ${path}`
    );
    if (!r.ok) throw new Error(`Firebase POST ${r.status}`);
    const res = await r.json();                       // { name: "-N..." }
    if (res && res.name) appliquerAuCache({ [path + "/" + res.name]: data });
    return res;
  }

  // PATCH multi-chemins à la racine. null supprime le chemin.
  async function firebaseUpdate(updates) {
    if (!(await jeton())) throw new Error("Pas de token Firebase — update refusé");
    const r = await requeteAuth(
      tk => fetch(`${BASE_URL}/.json?auth=${tk}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates)
      }),
      "PATCH racine"
    );
    if (!r.ok) throw new Error(`Firebase PATCH ${r.status}`);
    appliquerAuCache(updates);                        // au lieu de jeter le cache
    return await r.json();
  }

  // ---------- CACHE SESSION ----------
  // Socle : empreinte par branche de premier niveau du dernier état LU.
  // Sert de base de comparaison à writeBin. Volatile — remis à zéro à chaque page.
  let _socle = null;

  function memoriserSocle(record) {
    try {
      _socle = {};
      Object.keys(record || {}).forEach(k => { _socle[k] = JSON.stringify(record[k]); });
    } catch(e) { _socle = null; }
  }

  function getCached() {
    try {
      const d = sessionStorage.getItem(CLES.CACHE_RECORD);
      const t = sessionStorage.getItem(CLES.CACHE_TIME);
      if (d && t && Date.now() - parseInt(t) < CACHE_TTL) return JSON.parse(d);
    } catch(e) {}
    return null;
  }

  function setCached(record) {
    try {
      sessionStorage.setItem(CLES.CACHE_RECORD, JSON.stringify(record));
      sessionStorage.setItem(CLES.CACHE_TIME, Date.now().toString());
    } catch(e) {}
  }

  function invalidateCache() {
    sessionStorage.removeItem(CLES.CACHE_RECORD);
    sessionStorage.removeItem(CLES.CACHE_TIME);
  }

  // Pose une valeur à un chemin "a/b/c" dans un objet. null supprime la feuille.
  // Les segments sont décodés : les chemins partent encodés (pseudo avec espace).
  function poserChemin(obj, chemin, valeur) {
    const seg = String(chemin).split("/").filter(Boolean).map(s => {
      try { return decodeURIComponent(s); } catch(e) { return s; }
    });
    if (!seg.length) return;
    let n = obj;
    for (let i = 0; i < seg.length - 1; i++) {
      if (n[seg[i]] == null || typeof n[seg[i]] !== "object") n[seg[i]] = {};
      n = n[seg[i]];
    }
    if (valeur === null) delete n[seg[seg.length - 1]];
    else n[seg[seg.length - 1]] = valeur;
  }

  // Répercute sur le cache les écritures qui viennent de partir, au lieu de le
  // jeter : sans ça, chaque écriture force la relecture de la racine.
  function appliquerAuCache(updates) {
    const rec = getCached();
    if (!rec) return;
    try {
      Object.keys(updates).forEach(c => poserChemin(rec, c, updates[c]));
      setCached(rec);
    } catch(e) { invalidateCache(); }   // au moindre doute, on jette
  }

  // ---------- API PUBLIQUE ----------
  // [v2-3] readBin n'existe plus : aucun appelant réel ne subsistait (les
  // lectures racine passent par safeReadBin ; les lectures ciblées par
  // firebaseGet). Le cache racine reste servi par safeReadBin.
  async function safeReadBin() {
    const cached = getCached();
    if (cached) { memoriserSocle(cached); return cached; }
    try {
      const brut = await firebaseGet("");
      // Copie : la déduplication fait partager une même promesse à plusieurs
      // appelants, qui ne doivent pas muter le même objet.
      const record = brut ? JSON.parse(JSON.stringify(brut)) : {};
      memoriserSocle(record);
      setCached(record);
      return record;
    } catch(e) {
      err("safeReadBin Firebase", e);
      return null;
    }
  }

  // writeBin -> n'écrit QUE les branches de premier niveau réellement
  // modifiées (jamais de PUT racine : il écraserait les écritures concurrentes
  // et supprimerait les branches absentes du record). La suppression d'un
  // nœud entier passe par firebaseUpdate({chemin: null}), explicitement.
  async function writeBin(record) {
    if (!record || typeof record !== "object" || Array.isArray(record)) {
      throw new Error("writeBin : record invalide");
    }
    const updates = {};
    Object.keys(record).forEach(k => {
      const apres = JSON.stringify(record[k]);
      if (!_socle || _socle[k] !== apres) updates[k] = record[k];
    });
    const branches = Object.keys(updates);

    if (!branches.length) return;
    // Les appels légitimes touchent 1 à 4 branches. Au-delà, c'est un record
    // reconstruit de travers : on refuse.
    if (branches.length > BRANCHES_MAX) {
      throw new Error(`writeBin refusé : ${branches.length} branches modifiées (max ${BRANCHES_MAX}) — ${branches.join(", ")}`);
    }

    await firebaseUpdate(updates);
    setCached(record);
    memoriserSocle(record);
  }

  // writeField -> écriture ciblée d'un seul champ
  async function writeField(path, data) {
    try {
      await firebasePut(path, data);
      appliquerAuCache({ [path]: data });
    } catch(e) {
      err(`writeField ${path}`, e);
      throw e;
    }
  }

  // Lecture ciblée, toujours fraîche : court-circuite le cache racine pour une
  // feuille dont l'exactitude compte à l'affichage (le solde).
  async function lireFrais(chemin) {
    const v = await firebaseGet(chemin);
    appliquerAuCache({ [chemin]: v });
    return v;
  }

  // ---------- MOUVEMENTS D'ARGENT ----------
  // RÈGLE : ne jamais débiter en créditant un montant négatif.
  //   debiterDollars  refuse et lève FONDS si le compte ne couvre pas ;
  //   crediterDollars n'accepte qu'un montant positif.
  async function debiterDollars(pseudo, montant) {
    montant = Math.round(+montant || 0);
    if (!pseudo || montant <= 0) return 0;
    return firebaseTransaction("membres/" + encodeURIComponent(pseudo) + "/dollars", function (cur) {
      var c = cur || 0;
      if (c < montant) throw new Error("FONDS");
      return c - montant;
    });
  }
  async function crediterDollars(pseudo, montant) {
    montant = Math.round(+montant || 0);
    if (!pseudo || montant <= 0) return 0;
    return firebaseTransaction("membres/" + encodeURIComponent(pseudo) + "/dollars", function (cur) {
      return (cur || 0) + montant;
    });
  }
  // Transfert d'un membre à un autre : débit STRICT d'abord, crédit ensuite.
  // Si le crédit échoue, le débit est annulé — sans quoi l'argent disparaîtrait.
  async function transfererDollars(de, vers, montant) {
    montant = Math.round(+montant || 0);
    if (montant <= 0) return 0;
    await debiterDollars(de, montant);
    try {
      await crediterDollars(vers, montant);
    } catch (e) {
      try { await crediterDollars(de, montant); } catch (e2) { err("transfert : recrédit impossible", de, montant, e2); }
      throw e;
    }
    return montant;
  }

  // ---------- Extractors ----------
  // Un invité Forumactif a _userdata.username = "Anonymous" : une chaîne non
  // vide. getPseudo rend null pour un invité (pseudo "anonymous" ou uid <= 0) :
  // c'est LE test « connecté » partagé par la boutique, le Courier, les
  // notifications et les fiches.
  function getPseudo(){
    try{
      var p = _userdata?.username?.trim();
      if (!p || p.toLowerCase() === "anonymous") return null;
      if ((parseInt(_userdata?.user_id) || 0) <= 0) return null;
      return p;
    }catch(e){ return null; }
  }
  function getUserId(){ try{ return parseInt(_userdata?.user_id)||0; }catch(e){ return 0; } }
  function getMessagesCount(){ try{ return parseInt(_userdata?.user_posts)||0; }catch(e){ return 0; } }

  // ---------- DOM helpers ----------
  function insertAfter(t,e){ if(!t||!t.parentNode) return false; t.parentNode.insertBefore(e,t.nextSibling); return true; }
  function createErrorBanner(m){ const b=document.createElement("div"); b.className="eco-banniere-erreur"; b.textContent=m; return b; }

  // ---------- EXPORT ----------
  // Compatibilité : les clés de config restent exposées sur EcoCore — de
  // nombreux scripts hors économie les lisent (COMMUNAUTES, ADMIN_USERS,
  // MONNAIE_NAME, RP_ZONES posé par eco-gain, etc.).
  const ADMIN_USERS = CFG.STAFF.ADMIN_USERS;
  const GROUPS      = Object.values(CFG.COMMUNAUTES).map(c => c.court);
  const GROUPES_FA  = Object.fromEntries(
    Object.entries(CFG.COMMUNAUTES).map(([id, c]) => [id, c.court])
  );

  window.EcoCore = {
    VERSION: "2-3",
    // Config exposée (compatibilité scripts existants)
    ADMIN_USERS, GROUPS, COMMUNAUTES: CFG.COMMUNAUTES, GROUPES_FA,
    DEFAULT_DOLLARS: CFG.ECONOMIE.DEFAULT_DOLLARS,
    MONNAIE_NAME: CFG.ECONOMIE.MONNAIE_NAME,
    MENU_SELECTOR: CFG.UI.MENU_SELECTOR,
    RETRY_INTERVAL_MS: CFG.UI.RETRY_INTERVAL_MS,
    RETRY_MAX: CFG.UI.RETRY_MAX,
    CLES,
    // Logs
    log, warn, err,
    // API données
    safeReadBin, writeBin,
    writeField, lireFrais, invalidateCache,
    firebaseGet, firebaseTransaction, firebasePush, firebaseUpdate,
    // Mouvements d'argent — ne jamais débiter en créditant un montant négatif
    debiterDollars, crediterDollars, transfererDollars,
    // Extractors & helpers
    getPseudo, getUserId, getMessagesCount,
    insertAfter, createErrorBanner
  };

})();
