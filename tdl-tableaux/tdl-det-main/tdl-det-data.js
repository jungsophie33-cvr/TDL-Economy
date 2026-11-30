/* ==================================================================
   THE DROWNED LANDS — TABLEAU DES DETTES · FICHIER 2/4 : DATA
   ------------------------------------------------------------------
   Utilitaires, identité (pont FA), droits, créances, normalisation
   bi-schéma, gel, prix des négociations, verrou d'argent. Zéro
   texte utilisateur : tout vient de TDLD_CFG.
   Ordre : config → ce fichier → rendu → actions.
   ================================================================== */
(function(){
"use strict";
var CFG=window.TDLD_CFG;
var D={};

/* ===================== UTILS ===================== */
D.esc=function(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");};
D.escAttr=function(s){return D.esc(s).replace(/"/g,"&quot;").replace(/'/g,"&#39;");};
D.vt=function(v){return Array.isArray(v)?v:(v?Object.keys(v).map(function(k){return v[k];}):[]);};
D.newId=function(){return "d"+Date.now().toString(36)+Math.random().toString(36).slice(2,7);};
D.cp=function(p){return window.TDLBase.clePseudo(p);};
D.lstPseudos=function(v){
  if(v==null)return [];
  if(Array.isArray(v))return v.filter(Boolean).map(String);
  if(typeof v!=="object")return [];
  return Object.keys(v).map(function(k){return String(v[k]||k);});
};
D.nbJours=function(iso){var t=new Date(iso).getTime();if(isNaN(t))return null;return Math.floor((Date.now()-t)/86400000);};
D.ilya=function(iso){var d=D.nbJours(iso);if(d==null)return"—";return d<=0?"aujourd'hui":("il y a "+d+" j");};
D.money=function(n){return (+n||0)+" $";};
D.typeLabel=function(k){return (CFG.TYPES[k]&&CFG.TYPES[k].label)||k;};
D.typeIcon=function(k){return (CFG.TYPES[k]&&CFG.TYPES[k].ic)||"fi-tr-folder";};
D.cibleLbl=function(m){return m.type==="protection"?CFG.TEXTES.lblMenace:CFG.TEXTES.lblCible;};

/* prix final d'une négociation selon l'issue jouée */
D.prixSelon=function(m,issue){
  var pi=m.prixIndicatif|0, pp=m.prixPropose|0;
  if(!pi)return pp;
  if(issue==="cc")return pp;
  if(issue==="rs")return pi-Math.round((pi-pp)/2);
  if(issue==="ce")return Math.round(pi*1.1);
  return pi;
};

/* verrou de mouvement d'argent : la transaction fait passer le drapeau
   false → true, un seul client gagne. firebaseTransaction ne bumpe pas
   la sentinelle : le patch de statut qui suit s'en charge. */
D.verrou=function(m,champ){
  var path=CFG.NODE+"/"+encodeURIComponent(m.id)+"/"+champ;
  try{
    return Promise.resolve(window.EcoCore.firebaseTransaction(path,function(cur){
      if(cur===true)throw new Error("DEJA");
      return true;
    }));
  }catch(e){return Promise.reject(e);}
};
D.estDeja=function(e){return !!(e&&e.message==="DEJA");};

/* ===================== IDENTITÉ (convention du pont) =====================
   Un invité Forumactif porte username "Anonymous" et user_id -1 :
   tout résolveur filtre les deux. */
D.isStaff=function(){try{return typeof _userdata!=="undefined"&&(_userdata.user_level===1||_userdata.user_level===2);}catch(e){return false;}};
D.estConnecte=function(){try{return typeof _userdata!=="undefined"&&parseInt(_userdata.user_id,10)>0;}catch(e){return false;}};
D.myPseudo=function(){
  try{
    if(typeof _userdata==="undefined")return null;
    var u=String(_userdata.username||"").trim();
    if(!u||u==="Anonymous")return null;
    if(parseInt(_userdata.user_id,10)<=0)return null;
    return u;
  }catch(e){return null;}
};

/* ===================== SNAPSHOT MEMBRES ===================== */
var MEMBRES={};
D.setMembres=function(m){MEMBRES=m||{};};
D.membres=function(){return MEMBRES;};
D.hll=function(p){var m=MEMBRES[p];return (m&&m.hors_la_loi)||null;};
D.estMain=function(p){var h=D.hll(p);return !!(h&&h.bande===CFG.BANDE);};
D.estJason=function(p){var h=D.hll(p);return !!(h&&h.bande===CFG.BANDE&&h.type==="main");};
D.estCavalier=function(p){var h=D.hll(p);return !!(h&&h.bande===CFG.BANDE&&h.type==="cavalier");};
D.estPorteur=function(p){var h=D.hll(p);return !!(h&&h.bande===CFG.BANDE&&h.type==="doigt"&&h.chef);};
D.doigtDe=function(p){var h=D.hll(p);return (h&&h.doigt)||null;};
D.aucunPorteur=function(){var n=0;Object.keys(MEMBRES).forEach(function(p){if(D.estPorteur(p))n++;});return n===0;};
D.aLienMain=function(p){
  var m=MEMBRES[p];if(!m)return false;
  return window.TDLBase.liens(m).some(function(l){return l.type==="reseau_main";});
};
D.solde=function(p){var m=MEMBRES[p];return (m&&+m.dollars)||0;};

/* ===================== CRÉANCES ===================== */
D.creances=function(p){
  var m=MEMBRES[p]||{}, out=[];
  var dts=m.dettes;
  if(dts&&typeof dts==="object")Object.keys(dts).forEach(function(k){
    var e=dts[k];if(!e||typeof e!=="object")return;
    if(String(e.creancier||"").trim()!==CFG.CREANCIER)return;   /* liste blanche */
    out.push({source:"dette",key:k,libelle:(e.type||"dette")+(e.motif?" — "+e.motif:""),date:e.date,montant:0});
  });
  var prs=m.prets;
  if(prs&&typeof prs==="object")Object.keys(prs).forEach(function(k){
    var e=prs[k];if(!e||typeof e!=="object")return;
    out.push({source:"pret",key:k,libelle:"prêt de "+D.money(e.montant)+(e.nom?" — "+e.nom:""),date:e.date,montant:+e.montant||0});
  });
  /* créance réseau désignée par la CLÉ du lien, jamais sa position */
  window.TDLBase.liens(m).forEach(function(l){
    if(l.type==="reseau_main"&&l.statut)
      out.push({source:"lien",cle:l.k,libelle:"réseau — "+(l.role||l.categorie||"lien"),date:l.date,montant:0});
  });
  return out;
};
D.creanceDe=function(d){
  if(!d.dette||!d.dette.pseudo)return null;
  var list=D.creances(d.dette.pseudo);
  for(var i=0;i<list.length;i++){
    var c=list[i];
    if(c.source!==d.dette.source)continue;
    if(c.source==="lien"){if(c.cle===d.dette.cle)return c;}
    else if(c.key===d.dette.key)return c;
  }
  return null;
};
D.dossierSur=function(pseudo,c,R){
  return R.tous().some(function(m){
    if(!m.dette||m.dette.pseudo!==pseudo)return false;
    if(m.statut==="close"||m.statut==="classee")return false;
    if(c.source==="lien")return m.dette.source==="lien"&&m.dette.cle===c.cle;
    return m.dette.source===c.source&&m.dette.key===c.key;
  });
};
D.ardoise=function(R){
  var out=[];
  Object.keys(MEMBRES).sort(function(a,b){return a.localeCompare(b,"fr");}).forEach(function(p){
    var list=D.creances(p);if(!list.length)return;
    out.push({pseudo:p,solde:D.solde(p),lignes:list.map(function(c,i){return {i:i,c:c,couvert:D.dossierSur(p,c,R)};})});
  });
  return out;
};
D.gelDe=function(R){
  var t=0;
  R.tous().forEach(function(m){
    if(m.type!=="recouvrement"||!m.montant)return;
    if(!CFG.GEL_STATUTS[m.statut])return;
    if(m.dette&&m.dette.pseudo)t+=m.montant;
  });
  return t;
};

/* compteurs d'appels d'un demandeur */
D.compteurs=function(pseudo,R){
  var n=0,sans=0;
  R.tous().forEach(function(m){
    if(m.demandeur!==pseudo)return;
    n++;
    if(m.statut==="classee"||m.conclusion==="fausse")sans++;
  });
  return {appels:n,sans:sans};
};

/* ===================== DROITS ===================== */
D.peutOuvrir=function(){var me=D.myPseudo();return D.isStaff()||D.estJason(me)||D.estPorteur(me);};
D.peutCibler=function(){var me=D.myPseudo();return D.isStaff()||D.estJason(me);};
D.peutAppeler=function(){var me=D.myPseudo();return !!me&&D.aLienMain(me);};
D.peutSaisir=function(m){
  var me=D.myPseudo();
  if(!me||!D.estMain(me))return false;
  if(m.statut!=="ouvert")return false;
  if(m.ouvertTous)return true;
  if(D.estCavalier(me)||D.estJason(me))return true;
  if(D.aucunPorteur())return true;
  return !!m.doigt&&D.doigtDe(me)===m.doigt;
};
D.estCible=function(m){var me=D.myPseudo();return m.cible_type==="pj"&&!!me&&me===m.cible;};
D.visible=function(m){
  var me=D.myPseudo();
  if(m.statut==="accord_attendu")return D.isStaff()||D.estJason(me)||D.estCible(m);
  return D.isStaff()||D.estMain(me)||(!!me&&me===m.demandeur)||D.estCible(m);
};

/* ===================== NORMALISATION ===================== */
D.normaliser=function(o){
  o.schema=(o.schema===CFG.SCHEMA)?CFG.SCHEMA:1;
  o.archive=!!o.archive;
  o.titre=o.titre||"Dossier";
  o.type=CFG.TYPES[o.type]?o.type:"recouvrement";
  o.origine=o.origine||"main";
  o.doigt=o.doigt||null;
  o.demandeur=o.demandeur||null;
  o.cible_type=CFG.CIBLES[o.cible_type]?o.cible_type:"aucune";
  o.cible=o.cible||"";
  o.protege=o.protege||"";
  o.accord=(o.accord&&o.accord.choix)?o.accord:null;
  o.defaut=(o.defaut&&o.defaut.constat)?o.defaut:null;
  o.dette=(o.dette&&o.dette.pseudo)?o.dette:null;
  o.montant=+o.montant||0;
  o.contexte=o.contexte||"";o.objectif=o.objectif||"";
  o.contraintes=D.vt(o.contraintes);
  o.certitude=CFG.CERTITUDE[o.certitude]?o.certitude:null;
  o.evoquees=o.evoquees||"";o.urgence=o.urgence||"";
  o.statut=CFG.STATUTS[o.statut]?o.statut:"ouvert";
  o.responsable=o.responsable||null;
  o.participants=D.lstPseudos(o.participants);
  o.sujet=o.sujet||"";o.resume=o.resume||"";o.consequences=o.consequences||"";
  o.conclusion=CFG.CONCLUSIONS[o.conclusion]?o.conclusion:null;
  o.demandeValidation=!!o.demandeValidation;
  o.verse=!!o.verse;
  o.service=o.service||"";
  o.ouvertTous=!!o.ouvertTous;
  o.prixIndicatif=+o.prixIndicatif||0;
  o.prixPropose=+o.prixPropose||0;
  o.issue=CFG.ISSUES[o.issue]?o.issue:null;
  o.prixFinal=(o.prixFinal==null)?null:(+o.prixFinal||0);
  o.prime=+o.prime||0;
  o.primeVersee=!!o.primeVersee;
  o.phase=(o.phase==="service")?"service":(o.phase==="nego"?"nego":null);
  o.phaseService=!!o.phaseService;
  o.phase1=(o.phase1&&typeof o.phase1==="object")?o.phase1:null;
  o.valides=D.lstPseudos(o.valides);
  o.cree=o.cree||new Date().toISOString();
  o.ouverte=o.ouverte||o.cree;o.clos=o.clos||null;
  if(o.archive)o.statut=CFG.STATUTS[o.statut]?o.statut:"close";
  return o;
};
D.serialize=function(m){var o={};for(var k in m){if(m.hasOwnProperty(k)&&k!=="id"&&k!=="aArchive"&&k!=="archive")o[k]=m[k];}return o;};

window.TDLD_DATA=D;
})();
