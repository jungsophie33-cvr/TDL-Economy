/* ==================================================================
   THE DROWNED LANDS — TABLEAU DES DETTES · FICHIER 5/5 : CHARGE
   ------------------------------------------------------------------
   Archivage Sophie-OS (post → nœud allégé),
   création de dossier, chargement (base + posts d'archive), veille
   sentinelle, boot sur #tdl-det-main.
   Ordre : config → data → rendu → actions → charge.
   ================================================================== */
(function(){
"use strict";
var CFG=window.TDLD_CFG, T=CFG.TEXTES, D=window.TDLD_DATA, R=window.TDLD_R;
var S=R.S, A=R.A, ACT=window.TDLD_ACT;


/* ===================== ARCHIVAGE SOPHIE-OS =====================
   1. staff → « Archiver » : le markdown complet (moteur partagé
      TDLArchives) est POSTÉ dans le topic via la réponse rapide.
   2. au rechargement, le dossier vit ET en base ET en post : le bouton
      « Finaliser » allège le nœud (titre, protagonistes, argent) —
      jamais de perte de données si le post échoue. */
function archiver(m){
  if(m.statut!=="close"&&m.statut!=="classee"){R.toast(T.toast.archivRefuse);return;}
  if(!window.confirm(T.btnArchiver+" « "+m.titre+" » ?"))return;
  var md=window.TDLArchives.generer(D.serialize(m),CFG.ARCHIVE);
  if(!window.TDLArchives.poster(md)){R.toast(T.toast.archivErreur);return;}
}
function finaliserArchive(m){
  var stub={schema:CFG.SCHEMA,archive:true,titre:m.titre,demandeur:m.demandeur||null,
            responsable:m.responsable||null,clos:m.clos||null,
            verse:!!m.verse,primeVersee:!!m.primeVersee};
  window.TDLBase.ecrireEntree(CFG.NODE,m.id,stub,"archivage de "+m.titre)
    .then(function(){
      var i=A.indexOf(m);if(i>=0)A.splice(i,1);
      S.sel=null;
      R.toast(T.toast.finalise);
      loadData();
    })
    .catch(function(){R.toast(T.toast.finaliseErreur);});
}
function rafraichir(){
  return window.TDLBase.rafraichirMembres().then(function(m){D.setMembres(m||{});loadData();});
}

/* ===================== CRÉATION ===================== */
function creer(){
  var me=D.myPseudo(),main=D.peutOuvrir(),appel=!main&&D.peutAppeler();
  if(!main&&!appel){R.toast(T.toast.creationRefusee);return;}
  var titre=ACT.val("#tdld-ntitre").trim();
  if(!titre){R.toast(T.toast.titreManquant);return;}
  var type=main?(ACT.val("#tdld-ntype")||"recouvrement"):"protection";
  var o={schema:CFG.SCHEMA,
    type:type,origine:main?"main":"contact",titre:titre,
    doigt:main?(ACT.val("#tdld-ndoigt")||null):null,
    demandeur:main?null:me,cible_type:"aucune",cible:"",protege:"",
    accord:null,defaut:null,dette:null,montant:0,
    contexte:ACT.val("#tdld-nctx").trim(),
    objectif:ACT.val("#tdld-nobj").trim(),
    contraintes:ACT.val("#tdld-ncontr").split("\n").map(function(x){return x.trim();}).filter(Boolean),
    certitude:null,evoquees:"",urgence:ACT.val("#tdld-nurg").trim(),
    statut:"ouvert",responsable:null,
    sujet:"",resume:"",consequences:"",conclusion:null,
    demandeValidation:false,verse:false,
    cree:new Date().toISOString(),ouverte:new Date().toISOString(),clos:null};
  if(type==="recouvrement"){
    var deb=ACT.val("#tdld-ndeb"),ci=ACT.val("#tdld-ncre");
    if(!deb||ci===""){R.toast(T.toast.debiteurCreance);return;}
    var c=D.creances(deb)[+ci];
    if(!c){R.toast(T.toast.creanceIntrouvable);return;}
    o.dette=(c.source==="lien")?{pseudo:deb,source:"lien",cle:c.cle}:{pseudo:deb,source:c.source,key:c.key};
    o.montant=parseInt((ACT.val("#tdld-nmontant")||"0").replace(/[^\d]/g,""),10)||0;
    if(o.montant&&D.solde(deb)<o.montant){R.toast(T.toast.leSoldeDe+" "+deb+" ("+D.money(D.solde(deb))+")"+T.toast.soldeNeCouvrePas);return;}
  }
  if(type==="protection"){
    o.protege=main?ACT.val("#tdld-nprotege").trim():me;
    if(!o.protege){R.toast(T.toast.protegeManquant);return;}
  }
  if(main){
    o.cible_type=ACT.val("#tdld-nctype")||"aucune";
    o.cible=(o.cible_type==="pj"?ACT.val("#tdld-ncible-pj"):ACT.val("#tdld-ncible-nom")).trim();
    if(o.cible_type!=="aucune"&&!o.cible){R.toast(T.toast.cibleManquante);return;}
    if(o.cible_type==="pj"){
      var df=R.$("#tdld-ndefaut"),forcer=!!(df&&df.checked&&D.peutCibler());
      if(forcer){
        if(!o.dette){R.toast(T.toast.defautExigeCreance);return;}
        var cc=D.creanceDe(o),anc=cc&&cc.date?D.nbJours(cc.date):null;
        o.defaut={constat:(anc!=null?("créance ouverte depuis "+anc+" jours · "):"")
                   +"solde du débiteur : "+D.money(D.solde(o.dette.pseudo))
                   +(cc?" · "+cc.libelle:""),
                 motif:ACT.val("#tdld-ndmotif").trim(),par:me,date:new Date().toISOString()};
        if(!window.confirm(T.confirmes.defautConfirm+o.cible+T.confirmes.defautConfirm2))return;
      }else{o.statut="accord_attendu";}
    }
  }else{
    /* un appelant décrit ce qui lui arrive : la menace reste un PNJ
       tant que le staff ne requalifie pas le dossier */
    o.cible=ACT.val("#tdld-nmenace").trim();
    if(o.cible)o.cible_type="pnj";
  }
  var id=D.newId();
  window.TDLBase.ecrireEntree(CFG.NODE,id,o,"ouverture de "+titre).then(function(ok){
    if(!ok){R.toast(T.toast.ouvertureEchouee);return;}
    var copie={};for(var k in o)if(o.hasOwnProperty(k))copie[k]=o[k];
    copie.id=id;A.unshift(D.normaliser(copie));
    S.creation=false;S.sel=id;S.mob="detail";
    ACT.notif(function(N){
      if(o.statut==="accord_attendu"&&o.cible){
        N.a(o.cible,CFG.NOTIFS.accordCible,{},"acc"+id);      /* la cible seule : rien ne sort du cercle */
      }else{
        if(o.origine==="contact")N.bande("main",CFG.NOTIFS.appelContact,{pseudo:me},"appel"+id);
        else N.bande("main",CFG.NOTIFS.dossierOuvert,{titre:o.titre},"dos"+id);
        if(o.montant&&o.dette&&o.dette.pseudo)N.a(o.dette.pseudo,CFG.NOTIFS.gelDebiteur,{montant:o.montant},"gel"+id);
      }
    });
    R.toast(o.statut==="accord_attendu"?T.toast.dossierCreeAccord+" "+o.cible+T.toast.pointLog
      :(o.montant?T.toast.dossierOuvertGel+D.money(o.montant)+T.toast.gels:T.toast.dossierOuvert));
    R.renderAll();
  });
}

/* ===================== CHARGEMENT ===================== */
function loadData(){
  R.loading(T.chargement);
  var pd,pm;
  try{pd=window.EcoCore.firebaseGet(CFG.NODE);pm=window.TDLBase.membres();}
  catch(e){R.loading(T.ecoIndispo);return;}
  Promise.all([Promise.resolve(pd),Promise.resolve(pm)]).then(function(r){
    var raw=r[0]||{};
    D.setMembres(r[1]||{});
    A.length=0;
    var stubs={};
    Object.keys(raw).forEach(function(id){
      var o=raw[id]||{};o.id=id;
      if(o.archive){stubs[id]=o;return;}   /* nœud allégé : vit dans le topic */
      A.push(D.normaliser(o));
    });
    /* dossiers archivés du topic : moteur partagé, méthode Sophie-OS.
       Si le dossier vit encore en base (finalisation non faite), on ne
       crée PAS de doublon : le vivant est marqué aArchive (staff voit
       Déjà archivé / Finaliser). Le post porte REF: l'id du dossier,
       le rapprochement est exact. */
    if(window.TDLArchives){
      window.TDLArchives.lire(CFG.ARCHIVE).forEach(function(o){
        o.archive=true;
        var vivant=A.filter(function(x){return !x.archive&&x.id===o.id;})[0];
        if(vivant){vivant.aArchive=true;return;}
        A.push(D.normaliser(o));
      });
    }
    A.sort(function(a,b){return (b.cree||"").localeCompare(a.cree||"");});
    R.fixSel();R.renderAll();
    if(VEILLE&&VEILLE.caler)VEILLE.caler(raw);
    if(!A.length)R.loading(D.isStaff()?T.videDossiers:T.videFiltre);
  }).catch(function(){R.loading("Impossible de charger les dossiers.");});
}
function pret(){return !!(window.EcoCore&&window.EcoCore.firebaseGet&&window.TDLBase&&window.TDLBase.suivre);}
function whenEco(cb){
  if(pret()){cb();return;}
  R.loading(T.connexionBase);
  var n=0,iv2=setInterval(function(){
    if(pret()){clearInterval(iv2);cb();}
    else if(++n>80){clearInterval(iv2);R.loading(T.socleIntrouvable);}
  },125);
}

/* ---- veille sentinelle ---- */
var VEILLE=null;
function startAutoRefresh(){
  VEILLE=window.TDLBase.suivre({
    node:CFG.NODE,rev:true,ms:CFG.VEILLE_MS,
    occupe:function(){return !!(S.drawer||S.inline||S.creation);},
    onEntrees:absorber
  });
}
function absorber(majs,supprimes){
  var change=false,j;
  majs.forEach(function(x){
    var brut=x.brut||{};
    if(brut.archive){                        /* le nœud vient d'être allégé : le post prime */
      for(j=0;j<A.length;j++){if(A[j].id===x.id&&!A[j].archive)A.splice(j,1);}
      loadData();
      return;
    }
    brut.id=x.id;
    var n=D.normaliser(brut),i=-1;
    for(j=0;j<A.length;j++){if(A[j].id===x.id){i=j;break;}}
    if(i>=0)n.aArchive=A[i].aArchive;
    if(i<0)A.push(n);else A[i]=n;
    change=true;
  });
  if(supprimes&&supprimes.length){
    for(j=A.length-1;j>=0;j--){if(supprimes.indexOf(A[j].id)>=0)A.splice(j,1);}
    change=true;
  }
  if(!change)return;
  A.sort(function(a,b){return (b.cree||"").localeCompare(a.cree||"");});
  R.fixSel();R.renderAll();
}

/* ===================== INIT / BOOT ===================== */
function initApp(){
  var edit=R.$("#tdld-edit");
  if(edit){
    edit.onclick=function(ev){ev.preventDefault();window.open(CFG.EDIT_URL,"_blank","noopener");};
    if(D.isStaff())edit.classList.add("on");
  }
  var neuf=R.$("#tdld-new");
  if(neuf)neuf.onclick=function(){S.creation=true;S.drawer=null;S.inline=null;R.renderStage();};
  whenEco(function(){
    window.TDLBase.surEchec(ACT.majBandeau);
    window.TDLBase.avatars(function(){if(!S.drawer&&!S.inline&&!S.creation)R.renderAll();});
    startAutoRefresh();
    loadData();
    setTimeout(function(){if(neuf)neuf.hidden=!(D.peutOuvrir()||D.peutAppeler());},1200);
  });
}
var mounted=false;
function boot(){
  if(mounted)return true;
  var host=document.getElementById("tdl-det-main");
  if(!host)return false;
  mounted=true;
  host.insertAdjacentHTML("beforeend",R.coquille());
  var bg=host.querySelector(".tdlm-bg");
  if(bg&&bg.parentNode!==document.body)document.body.appendChild(bg);
  var st=document.createElement("style");
  st.textContent="html#min-width,body,#wrap,#sj-main{min-width:0!important} html,body{overflow-x:hidden!important}";
  document.head.appendChild(st);
  if(!document.querySelector("meta[name=viewport]")){var mv=document.createElement("meta");mv.name="viewport";mv.content="width=device-width, initial-scale=1";document.head.appendChild(mv);}
  initApp();
  return true;
}
var tries=0,iv=setInterval(function(){if(boot()||++tries>60)clearInterval(iv);},250);
window.addEventListener("load",boot);
if(document.readyState!=="loading")boot();

window.TDLD_CHG={archiver:archiver,finaliserArchive:finaliserArchive,creer:creer,rafraichir:rafraichir,loadData:loadData,absorber:absorber};
})();
