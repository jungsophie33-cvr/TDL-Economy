/* ==================================================================
   THE DROWNED LANDS — TABLEAU DES DETTES · FICHIER 4/5 : ACTIONS
   ------------------------------------------------------------------
   Écritures (TDLBase), accord du PJ visé, clôtures à verrou
   idempotent, acquittement des créances. Les fonctions d'archivage,
   création et chargement vivent dans det-charge-v1.js, jointes par
   window.TDLD_CHG.
   Ordre : config → data → rendu → actions → charge.
   ================================================================== */
(function(){
"use strict";
var CFG=window.TDLD_CFG, T=CFG.TEXTES, D=window.TDLD_DATA, R=window.TDLD_R;
var S=R.S, A=R.A;
var ACT={};

/* ===================== ÉCRITURES ===================== */
function patch(m,champs){return window.TDLBase.ecrire(CFG.NODE,m.id,champs,"modification de "+m.titre);}
ACT.patch=patch;
var ecr=patch;
function exigeV2(m){
  if(m&&m.schema===CFG.SCHEMA)return true;
  R.toast(T.toast.ancienFormat);
  return false;
}
function notif(fn){try{if(window.EcoNotif)fn(window.EcoNotif);}catch(e){}}

/* ===================== BANDEAU D'ÉCHEC ===================== */
function majBandeau(n){
  var el=document.getElementById("tdlm-echec");
  if(!n){if(el)el.remove();return;}
  if(!el){el=document.createElement("div");el.id="tdlm-echec";el.className="tdlm-echec";document.body.appendChild(el);}
  var s=(n>1)?"s":"";
  el.innerHTML='<span>⛔ '+n+' modification'+s+' non enregistrée'+s+'. Ne rechargez pas la page.</span>'
    +'<button class="tdlm-abtn prim" data-rejouer>Réessayer</button>';
  var b=el.querySelector("[data-rejouer]");
  b.onclick=function(){
    b.disabled=true;b.textContent="Envoi…";
    window.TDLBase.reessayer().then(function(){
      var reste=window.TDLBase.enAttente();
      majBandeau(reste);
      R.toast(reste?"Il reste "+reste+" modification(s) en échec.":"Modifications enregistrées.");
    });
  };
}

/* ===================== CÂBLAGE ===================== */
ACT.brancher=function(stage){
  stage=stage||R.$("#tdld-stage");if(!stage)return;
  stage.querySelectorAll("[data-sel]").forEach(function(el){el.onclick=function(){S.sel=el.getAttribute("data-sel");S.drawer=null;S.inline=null;S.phase=2;S.mob="detail";R.renderStage();};});
  var back=stage.querySelector("[data-back]");if(back)back.onclick=function(){S.mob="liste";R.renderStage();};
  stage.querySelectorAll("[data-phase]").forEach(function(el){el.onclick=function(){S.phase=+el.getAttribute("data-phase");if(S.phase===1){S.drawer=null;S.inline=null;}R.renderStage();};});
  stage.querySelectorAll("[data-val]").forEach(function(el){el.onchange=function(){
    var m=R.parId(S.sel);if(!m)return;
    if(!exigeV2(m)){el.checked=!el.checked;return;}
    var p=el.getAttribute("data-val"),i=m.valides.indexOf(p);
    if(el.checked&&i<0)m.valides.push(p);else if(!el.checked&&i>=0)m.valides.splice(i,1);
    var ch={};ch["valides/"+D.cp(p)]=el.checked?p:null;ecr(m,ch);
  };});
  stage.querySelectorAll("[data-ard]").forEach(function(el){el.onclick=function(){
    var p=el.getAttribute("data-ard").split("\u0001");
    S.prefill={pseudo:p[0],rang:+p[1]};S.creation=true;S.drawer=null;S.inline=null;R.renderStage();
  };});
  stage.querySelectorAll("[data-act]").forEach(function(el){el.onclick=function(){act(el.getAttribute("data-act"));};});
  stage.querySelectorAll("[data-do]").forEach(function(el){el.onclick=function(){doo(el.getAttribute("data-do"));};});

  var ty=R.$("#tdld-ntype"),rec=R.$("#tdld-nrecouv"),cib=R.$("#tdld-ncible"),prot=R.$("#tdld-nprot");
  var lc=R.$("#tdld-lcible"),lcn=R.$("#tdld-lciblenom");
  if(ty){
    var maj=function(){
      var pro=(ty.value==="protection");
      if(rec)rec.hidden=ty.value!=="recouvrement";
      if(prot)prot.hidden=!pro;
      if(cib)cib.hidden=false;
      if(lc)lc.textContent=pro?T.lblMenace:T.lblCible;
      if(lcn)lcn.textContent=pro?T.lblNomMenace:T.lblNomCible;
    };
    ty.onchange=maj;maj();
  }
  var ct=R.$("#tdld-nctype"),cpj=R.$("#tdld-ncible-pj"),cnom=R.$("#tdld-ncible-nom");
  if(ct&&cpj&&cnom){
    var majCible=function(){
      var pj=(ct.value==="pj");
      cpj.hidden=!pj;
      cnom.hidden=!!pj;
    };
    ct.onchange=majCible;majCible();
  }
  var deb=R.$("#tdld-ndeb");
  if(deb)deb.onchange=function(){
    var cr=R.$("#tdld-ncre");if(cr)cr.innerHTML=R.optCreances(deb.value);
    var mt=R.$("#tdld-nmontant");if(mt)mt.value="0";
    var cn=R.$("#tdld-ncible-nom"),ct2=R.$("#tdld-nctype"),cpj2=R.$("#tdld-ncible-pj");
    if(cpj2&&deb.value)cpj2.value=deb.value;      /* le débiteur est la cible par défaut */
    if(cn)cn.value="";
    if(ct2&&deb.value){ct2.value="pj";if(ct2.onchange)ct2.onchange();}
  };
  var cre=R.$("#tdld-ncre");
  if(cre)cre.onchange=function(){
    var d=R.$("#tdld-ndeb"),mt=R.$("#tdld-nmontant");
    if(!d||!mt||cre.value==="")return;
    var c=D.creances(d.value)[+cre.value];
    if(c)mt.value=String(c.montant||0);
  };
  if(S.creation&&S.prefill){
    var pf=S.prefill;S.prefill=null;
    if(ty){ty.value="recouvrement";ty.onchange();}
    var db=R.$("#tdld-ndeb");
    if(db){db.value=pf.pseudo;db.onchange();}
    var cr2=R.$("#tdld-ncre");
    if(cr2){cr2.value=String(pf.rang);cr2.onchange();}
  }
};

/* ===================== ACT ===================== */
function act(k){
  
  var m=R.parId(S.sel);if(!m)return;
  var me=D.myPseudo();
  if(k==="accord-oui"||k==="accord-non"){repondre(m,k==="accord-oui");return;}
  if(k==="saisir"){
    if(!D.peutSaisir(m)){R.toast(T.toast.pasOuvert);return;}
    if(!exigeV2(m))return;
    m.responsable=me;m.statut="saisi";
    if(m.participants.indexOf(me)<0)m.participants.push(me);
    var ch={responsable:me,statut:"saisi"};ch["participants/"+D.cp(me)]=me;
    ecr(m,ch);
    notif(function(N){
      if(m.demandeur)N.a(m.demandeur,CFG.NOTIFS.prisEnCharge,{titre:m.titre},"sai"+m.id);
      if(m.type==="negociation"||m.phase==="nego")N.bande("main",CFG.NOTIFS.prixNegocie,{titre:m.titre,chef:me},"pre"+m.id);
    });
    R.toast(T.toast.saisi);R.renderAll();return;
  }
  if(k==="join"){
    if(m.type==="negociation"||m.phase==="nego"){R.toast(T.toast.negoSolo);return;}
    if(!D.estMain(me)){R.toast(T.toast.reserveMain);return;}
    if(m.participants.indexOf(me)>=0)return;
    if(!exigeV2(m))return;
    m.participants.push(me);
    var cj={};cj["participants/"+D.cp(me)]=me;ecr(m,cj);
    notif(function(N){if(m.responsable)N.a(m.responsable,CFG.NOTIFS.rejoint,{pseudo:me,titre:m.titre},"join"+m.id+"_"+me);});
    R.toast(T.toast.inscrit);R.renderAll();return;
  }
  if(k==="sujet"){S.inline=S.inline==="sujet"?null:"sujet";S.drawer=null;R.renderStage();return;}
  if(k==="bilan"){S.drawer=S.drawer==="bilan"?null:"bilan";S.inline=null;R.renderStage();return;}
  if(k==="edit"){S.drawer=S.drawer==="edit"?null:"edit";S.inline=null;R.renderStage();return;}
  if(k==="clore"){clore(m);return;}
  if(k==="classer"){classer(m);return;}
  if(k==="delete"){supprimer(m);return;}
  if(k==="archiver"){window.TDLD_CHG.archiver(m);return;}
  if(k==="finaliser"){window.TDLD_CHG.finaliserArchive(m);return;}
}

/* ===================== DOO ===================== */
function val(id){return ((R.$(id)||{}).value||"");}
function doo(k){
  if(k==="newcancel"){S.creation=false;R.renderStage();return;}
  if(k==="newok"){window.TDLD_CHG.creer();return;}
  var m=R.parId(S.sel);if(!m)return;
  if(k==="cancel"){S.drawer=null;S.inline=null;R.renderStage();return;}
  if(k==="sujetok"){
    var u=val("#tdld-sujet").trim();
    m.sujet=u;patch(m,{sujet:u});S.inline=null;
    R.toast(u?T.toast.sujetOk:T.toast.sujetRetire);R.renderStage();return;
  }
  if(k==="bilanok"||k==="bilansave"){
    m.resume=val("#tdld-bresume").trim();
    m.consequences=val("#tdld-bconseq").trim();
    var champs={resume:m.resume,consequences:m.consequences};
    var cc=R.$("#tdld-bconc");if(cc){m.conclusion=cc.value;champs.conclusion=cc.value;}
    var bi=R.$("#tdld-bissue");
    if(bi){m.issue=bi.value;m.prixFinal=D.prixSelon(m,bi.value);champs.issue=m.issue;champs.prixFinal=m.prixFinal;}
    if(k==="bilanok"&&m.statut!=="en_validation"){
      if(!m.resume){R.toast(T.toast.resumeManquant);return;}
      m.statut="en_validation";m.demandeValidation=true;
      champs.statut="en_validation";champs.demandeValidation=true;
    }
    patch(m,champs);
    notif(function(N){if(champs.statut==="en_validation")N.staff(CFG.NOTIFS.demandeValidation,{titre:m.titre},"val"+m.id);});
    S.drawer=null;
    R.toast(champs.statut==="en_validation"?T.toast.envoye:T.toast.bilanOk);R.renderAll();return;
  }
  if(k==="editok"){
    m.titre=val("#tdld-etitre").trim()||m.titre;
    var dd=R.$("#tdld-edoigt");if(dd)m.doigt=dd.value||null;
    var pe=R.$("#tdld-eprot");if(pe)m.protege=pe.value.trim();
    m.objectif=val("#tdld-eobj").trim();
    m.contraintes=val("#tdld-econtr").split("\n").map(function(x){return x.trim();}).filter(Boolean);
    m.contexte=val("#tdld-ectx").trim();
    patch(m,{titre:m.titre,doigt:m.doigt,protege:m.protege,objectif:m.objectif,contraintes:m.contraintes,contexte:m.contexte});
    S.drawer=null;R.toast(T.toast.termesOk);R.renderAll();return;
  }
}

/* ===================== ACCORD ===================== */
function repondre(m,oui){
  var me=D.myPseudo();
  if(!D.estCible(m)){R.toast(T.toast.pasCible);return;}
  var raison="";
  if(!oui){
    var saisie=window.prompt(T.confirmes.refuser,"");
    if(saisie===null)return;
    raison=saisie.trim();
    if(!window.confirm(T.confirmes.refuserConfirm))return;
  }
  else if(!window.confirm(T.confirmes.accepterConfirm))return;
  m.accord={choix:oui?"accepte":"refuse",par:me,date:new Date().toISOString(),raison:raison};
  m.statut=oui?"ouvert":"classee";
  if(oui)m.ouverte=new Date().toISOString();
  patch(m,{accord:m.accord,statut:m.statut,ouverte:m.ouverte});
  notif(function(N){
    N.staff(CFG.NOTIFS.accordRepStaff,{pseudo:me,ok:oui},"rep"+m.id);
    if(oui){
      N.bande("main",CFG.NOTIFS.dossierOuvert,{titre:m.titre},"dos"+m.id);
      if(m.montant&&m.dette&&m.dette.pseudo)N.a(m.dette.pseudo,CFG.NOTIFS.gelDebiteur,{montant:m.montant},"gel"+m.id);
    }
  });
  R.toast(oui?T.toast.accordOk:T.toast.accordKo);R.renderAll();
}

/* ===================== CLÔTURES (verrous idempotents) ===================== */
function clore(m){
  if(m.type==="negociation"||m.phase==="nego")return cloreNego(m);
  if(m.type==="service"||m.phase==="service")return cloreService(m);
  if(m.montant&&!m.verse){
    var p=m.dette&&m.dette.pseudo;
    if(!p){R.toast(T.toast.sansDebiteur);return;}
    if(D.solde(p)<m.montant){R.toast(T.toast.soldeInsuffisant+D.money(D.solde(p))+T.toast.resteOuvert);return;}
    if(!window.confirm(T.confirmes.clore+m.titre+T.confirmes.cloreSuite+" ?\n"+D.money(m.montant)
      +T.confirmes.serontPreleves+p+T.confirmes.versesCagnotte+CFG.CAGNOTTE+T.confirmes.irreversible))return;
    D.verrou(m,"verse").then(function(){
      m.verse=true;
      return window.EcoCore.firebaseTransaction(CFG.NODE_MEMBRES+"/"+encodeURIComponent(p)+"/dollars",function(cur){
        var c=cur||0;if(c<m.montant)throw new Error("FONDS");return c-m.montant;
      }).then(function(){
        return window.EcoCore.firebaseTransaction(CFG.NODE_CAGNOTTES+"/"+encodeURIComponent(CFG.CAGNOTTE),function(cur){return (cur||0)+m.montant;});
      }).then(function(){patch(m,{verse:true});return acquitter(m);}).then(function(){finaliser(m);});
    }).catch(function(e){
      if(D.estDeja(e)){m.verse=true;R.toast(T.toast.dejaPreleve);R.renderAll();return;}
      if(e&&e.message==="FONDS"){R.toast(T.toast.fondsLimites);R.renderAll();return;}
      R.toast(T.toast.prelevementIncomplet);R.renderAll();
    });
    return;
  }
  if(!window.confirm(T.confirmes.clore+m.titre+T.confirmes.cloreSuite+" ?"+(m.dette?T.confirmes.acquittera:"")))return;
  Promise.resolve(acquitter(m)).then(function(){finaliser(m);}).catch(function(){R.toast(T.toast.acquitEchoue);});
}
function cloreNego(m){
  if(!m.issue){R.toast(T.toast.issueManquante);return;}
  var px=m.prixFinal!=null?m.prixFinal:D.prixSelon(m,m.issue);
  var p=m.demandeur;
  if(!p){R.toast(T.toast.sansDemandeur);return;}
  if(px>0&&D.solde(p)<px){R.toast(T.toast.soldeInsuffisant+D.money(D.solde(p))+T.toast.resteOuvert);return;}
  if(!window.confirm(T.confirmes.cloreNego+"\n"+CFG.ISSUES[m.issue].label+" — "+D.money(px)
    +T.confirmes.serontPreleves+p+T.confirmes.versesCagnotte+CFG.CAGNOTTE+T.confirmes.irreversible
    +(m.phaseService?T.confirmes.phase2Ouverte:"")))return;
  D.verrou(m,"verse").then(function(){
    m.verse=true;
    return px>0
      ? window.EcoCore.firebaseTransaction(CFG.NODE_MEMBRES+"/"+encodeURIComponent(p)+"/dollars",function(cur){
          var c=cur||0;if(c<px)throw new Error("FONDS");return c-px;})
        .then(function(){return window.EcoCore.firebaseTransaction(CFG.NODE_CAGNOTTES+"/"+encodeURIComponent(CFG.CAGNOTTE),function(cur){return (cur||0)+px;});})
      : Promise.resolve();
  }).then(function(){
    var suite=m.phaseService,iss=m.issue;
    notif(function(N){
      if(p)N.a(p,CFG.NOTIFS.negoPrelevee,{titre:m.titre,montant:px,issue:CFG.ISSUES[iss]?CFG.ISSUES[iss].label:""},"neg"+m.id);
      if(suite)N.bande("main",CFG.NOTIFS.phase2Ouverte,{titre:m.titre},"ph2"+m.id);
    });
    var arch={responsable:m.responsable,participants:m.participants,sujet:m.sujet,
              resume:m.resume,consequences:m.consequences,issue:m.issue,prixFinal:px,
              clos:new Date().toISOString()};
    if(m.phaseService){
      var ch={phase1:arch,phase:"service",type:"service",prixFinal:px,verse:false,
              responsable:null,participants:null,valides:null,
              sujet:"",resume:"",consequences:"",
              statut:"ouvert",demandeValidation:false,ouverte:new Date().toISOString()};
      patch(m,ch);
      m.phase1=arch;m.phase="service";m.type="service";m.prixFinal=px;
      m.responsable=null;m.participants=[];m.valides=[];m.verse=false;
      m.sujet="";m.resume="";m.consequences="";
      m.statut="ouvert";m.demandeValidation=false;m.ouverte=ch.ouverte;
      S.phase=2;
      R.toast(T.toast.phase2);
    }else{
      m.prixFinal=px;m.statut="close";m.demandeValidation=false;m.clos=new Date().toISOString();
      patch(m,{prixFinal:px,statut:"close",demandeValidation:false,clos:m.clos});
      R.toast(T.toast.negoClose);
    }
    window.TDLD_CHG.rafraichir();
  }).catch(function(e){
    if(D.estDeja(e)){m.verse=true;R.toast(T.toast.negoDejaClose);R.renderAll();return;}
    if(e&&e.message==="FONDS"){R.toast(T.toast.fondsLimites);R.renderAll();return;}
    R.toast(T.toast.prelevementIncomplet);R.renderAll();
  });
}
function cloreService(m){
  if(m.primeVersee){R.toast(T.toast.dejaVerse);return;}
  var vals=m.valides.length?m.valides.slice():m.participants.slice();
  if(!vals.length){R.toast(T.toast.coche);return;}
  var n=vals.length,pot=m.prime?Math.floor(m.prime*(1-CFG.COMMISSION)):0;
  var part=pot?Math.floor(pot/n):CFG.PART_FIXE,reste=pot?pot-part*n:0;
  var total=part*n+reste+CFG.CHEF_BONUS;
  if(!window.confirm(T.confirmes.clore+m.titre+T.confirmes.cloreSuite+" ?\n"+n+" "+T.confirmes.cloreService
    +" "+D.money(part)+T.confirmes.chacun
    +(reste?T.confirmes.auChef+D.money(reste)+T.confirmes.auChef2:"")+" + "+D.money(CFG.CHEF_BONUS)+T.confirmes.bonusChef
    +(pot?T.confirmes.surCagnotte+CFG.CAGNOTTE+" ».":T.confirmes.sansPrelevement)
    +"\n"+T.confirmes.irreversible))return;
  D.verrou(m,"primeVersee").then(function(){
    m.primeVersee=true;
    var op=pot
      ? window.EcoCore.firebaseTransaction(CFG.NODE_CAGNOTTES+"/"+encodeURIComponent(CFG.CAGNOTTE),function(cur){
          var c=cur||0;if(c<pot)throw new Error("CAG");return c-pot;})
      : Promise.resolve();
    vals.forEach(function(x){
      op=op.then(function(){
        var g=part+((m.responsable&&x===m.responsable)?reste+CFG.CHEF_BONUS:0);
        return window.EcoCore.firebaseTransaction(CFG.NODE_MEMBRES+"/"+encodeURIComponent(x)+"/dollars",function(cur){return (cur||0)+g;});
      });
    });
    if(m.responsable&&vals.indexOf(m.responsable)<0){
      op=op.then(function(){return window.EcoCore.firebaseTransaction(CFG.NODE_MEMBRES+"/"+encodeURIComponent(m.responsable)+"/dollars",function(cur){return (cur||0)+reste+CFG.CHEF_BONUS;});});
    }
    return op;
  }).then(function(){
    m.statut="close";m.demandeValidation=false;m.clos=new Date().toISOString();
    patch(m,{statut:"close",primeVersee:true,demandeValidation:false,clos:m.clos});
    notif(function(N){
      vals.forEach(function(x){
        var g=part+((m.responsable&&x===m.responsable)?reste+CFG.CHEF_BONUS:0);
        N.a(x,CFG.NOTIFS.paiement,{titre:m.titre,montant:g},"pay"+m.id+"_"+x);
      });
      if(m.responsable&&vals.indexOf(m.responsable)<0)
        N.a(m.responsable,CFG.NOTIFS.paiement,{titre:m.titre,montant:reste+CFG.CHEF_BONUS},"pay"+m.id+"_"+m.responsable);
      if(m.demandeur)N.a(m.demandeur,CFG.NOTIFS.serviceFini,{titre:m.titre},"fin"+m.id);
    });
    R.toast(T.toast.serviceClos+" "+D.money(total)+T.toast.verses);
    window.TDLD_CHG.rafraichir();
  }).catch(function(e){
    if(D.estDeja(e)){m.primeVersee=true;R.toast(T.toast.primeDejaVerse);R.renderAll();return;}
    if(e&&e.message==="CAG"){R.toast(T.toast.cagnotteInsuffisante+D.money(pot)+T.toast.necessaires);R.renderAll();return;}
    R.toast(T.toast.versementIncomplet);R.renderAll();
  });
}

/* la créance disparaît du grand livre ; un LIEN réseau perd son statut
   de dette mais reste au bottin. Un seul champ écrit : {clé}/statut. */
function acquitter(m){
  if(!m.dette||!m.dette.pseudo)return Promise.resolve();
  var p=m.dette.pseudo;
  if(m.dette.source==="lien"){
    if(!m.dette.cle)return Promise.resolve();
    return window.TDLBase.ecrireChampLien(p,m.dette.cle,"statut",null);
  }
  var o={};o[CFG.NODE_MEMBRES+"/"+p+"/"+(m.dette.source==="pret"?"prets":"dettes")+"/"+m.dette.key]=null;
  return window.EcoCore.firebaseUpdate(o);
}
function finaliser(m){
  m.statut="close";m.demandeValidation=false;m.clos=new Date().toISOString();
  patch(m,{statut:"close",demandeValidation:false,clos:m.clos});
  notif(function(N){if(m.dette&&m.dette.pseudo)N.a(m.dette.pseudo,CFG.NOTIFS.dossierClos,{},"clos"+m.id);});
  R.toast(T.toast.dossierClos);window.TDLD_CHG.rafraichir();
}
function classer(m){
  if(m.origine==="boutique"){R.toast(T.toast.pasClassable);return;}
  if(!window.confirm(T.confirmes.classer+m.titre+T.confirmes.classerSuite+(m.montant?T.confirmes.libereGel:"")))return;
  m.statut="classee";m.demandeValidation=false;m.clos=new Date().toISOString();
  patch(m,{statut:"classee",demandeValidation:false,clos:m.clos});
  notif(function(N){if(m.montant&&m.dette&&m.dette.pseudo)N.a(m.dette.pseudo,CFG.NOTIFS.classeSansSuite,{},"clas"+m.id);});
  R.toast(T.toast.classe);R.renderAll();
}
function supprimer(m){
  if(!window.confirm(T.confirmes.supprimer+m.titre+T.confirmes.supprimerSuite))return;
  window.TDLBase.supprimerEntree(CFG.NODE,m.id,"suppression de "+m.titre);
  var i=A.indexOf(m);if(i>=0)A.splice(i,1);
  var d=R.filtre();S.sel=d[0]?d[0].id:null;S.drawer=null;S.inline=null;S.mob="liste";
  R.toast(T.toast.supprime);R.renderAll();
}
/* ---- passerelle vers le fichier charge (archives, migration, création) ---- */
ACT.val=val; ACT.notif=notif; ACT.majBandeau=majBandeau;
window.TDLD_ACT=ACT;
})();
