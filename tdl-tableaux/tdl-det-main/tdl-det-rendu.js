/* ==================================================================
   THE DROWNED LANDS — TABLEAU DES DETTES · FICHIER 3/4 : RENDU
   ------------------------------------------------------------------
   Coquille complète (le topic ne porte plus que
   <div id="tdl-det-main"></div>), filtres statut, maître-détail,
   ardoise, panneau dossier, actionbar, tiroirs, formulaire
   d'ouverture. Zéro texte en dur : TDLD_CFG.TEXTES. Zéro style
   inline : tout va dans la feuille CSS du forum.
   Ordre : config → data → ce fichier → actions.
   ================================================================== */
(function(){
"use strict";
var CFG=window.TDLD_CFG, T=CFG.TEXTES, D=window.TDLD_DATA;
var R={};

/* ===================== ÉTAT ===================== */
R.S={statut:"tous", sel:null, mob:"liste", drawer:null, inline:null, creation:false, prefill:null, phase:2};
var S=R.S;
R.tous=function(){return R.A;};
R.A=[];
function $(s,ctx){return (ctx||document).querySelector(s);}
R.$=$;
R.parId=function(id){for(var i=0;i<R.A.length;i++){if(R.A[i].id===id)return R.A[i];}return null;};

function av(n){
  var c=window.TDLBase.avatar(n);
  if(c&&c.image)return '<span class="tdlm-avatar"><img src="'+D.escAttr(c.image)+'" alt=""></span>';
  return '<span class="tdlm-avatar">'+D.esc(String(n||"?").replace(/[@.\s]/g,"").slice(0,2).toUpperCase())+'</span>';
}
R.av=av;

/* ===================== FILTRAGE ===================== */
R.aTraiter=function(m){return m.demandeValidation||m.statut==="accord_attendu";};
function filtre(){return R.A.filter(function(m){
  if(!D.visible(m))return false;
  if(S.statut==="demandes")return R.aTraiter(m);
  return S.statut==="tous"||m.statut===S.statut;
});}
R.filtre=filtre;
R.fixSel=function(){var d=filtre(),ok=false;d.forEach(function(m){if(m.id===S.sel)ok=true;});if(!ok)S.sel=d[0]?d[0].id:null;};

/* ===================== COQUILLE ===================== */
R.coquille=function(){
  return '<div class="tdlm-bg"><div class="tdlm-app">'
    +'<header class="tdlm-header">'
      +'<div class="tdlm-head-left">'
        +'<span class="tdlm-badge"><i class="fi '+CFG.ICONS.badge+'"></i></span>'
        +'<a class="tdlm-edit" id="tdld-edit" href="'+D.escAttr(CFG.EDIT_URL||"#")+'" title="'+D.escAttr(T.titreEditer)+'"><i class="fi '+CFG.ICONS.edit+'"></i></a>'
      +'</div>'
      +'<h1 class="tdlm-h1">'+D.esc(T.titre)+'</h1>'
    +'</header>'
    +'<div class="tdlm-tools"><div id="tdld-stf"></div><button class="tdlm-abtn prim" id="tdld-new" hidden>'+D.esc(T.ouvrirDossier)+'</button></div>'
    +'<div id="tdld-stage"></div>'
  +'</div></div>';
};

/* ===================== FILTRES STATUT ===================== */
R.renderStatutFilters=function(){
  var vis=R.A.filter(D.visible);
  var chips=[{id:"tous",label:T.filtreTous,c:"var(--cntr)"}];
  Object.keys(CFG.STATUTS).forEach(function(id){chips.push({id:id,label:CFG.STATUTS[id].label,c:CFG.STATUTS[id].c});});
  var html=chips.map(function(s){
    var n=s.id==="tous"?vis.length:vis.filter(function(m){return m.statut===s.id;}).length;
    return '<button class="tdlm-stf" data-st="'+s.id+'" aria-pressed="'+(s.id===S.statut)+'" style="--sc:'+s.c+'"><span class="tdlm-fdot"></span>'+D.esc(s.label)+' <b>'+n+'</b></button>';
  }).join("");
  if(D.isStaff()||D.estMain(D.myPseudo())){
    var nd=vis.filter(R.aTraiter).length;
    html+='<button class="tdlm-stf tdlm-req-chip" data-st="demandes" aria-pressed="'+(S.statut==="demandes")+'">⚑ '+D.esc(T.filtreATraiter)+' <b>'+nd+'</b></button>';
  }
  if(D.peutOuvrir()){
    var na=0;D.ardoise(R).forEach(function(g){g.lignes.forEach(function(l){if(!l.couvert)na++;});});
    html+='<button class="tdlm-stf tdlm-req-chip" data-st="ardoise" aria-pressed="'+(S.statut==="ardoise")+'">'+D.esc(T.filtreArdoise)+' <b>'+na+'</b></button>';
  }
  var el=$("#tdld-stf");
  if(el){el.innerHTML=html;el.querySelectorAll(".tdlm-stf").forEach(function(b){b.onclick=function(){S.statut=b.getAttribute("data-st");S.drawer=null;S.inline=null;R.fixSel();R.renderStage();R.renderStatutFilters();};});}
};

/* ===================== SCÈNE ===================== */
R.renderStage=function(){
  var el=$("#tdld-stage");if(!el)return;
  var pl=el.querySelector(".tdlm-dlist-rows"),scl=pl?pl.scrollTop:0;
  var pb=el.querySelector(".tdlm-dp-body"),scb=pb?pb.scrollTop:0;
  var same=(_lastSel===S.sel);
  el.innerHTML=(S.creation?formCreation():(S.statut==="ardoise"&&D.peutOuvrir()?viewArdoise():viewDossier()));
  var nl=el.querySelector(".tdlm-dlist-rows");if(nl)nl.scrollTop=scl;
  if(same){var nb=el.querySelector(".tdlm-dp-body");if(nb)nb.scrollTop=scb;}
  _lastSel=S.sel;
  if(window.TDLD_ACT)window.TDLD_ACT.brancher(el);
};
R.renderAll=function(){R.renderStatutFilters();R.renderStage();};
R.loading=function(msg){var el=$("#tdld-stage");if(el)el.innerHTML='<div class="tdlm-empty">'+D.esc(msg||T.chargement)+'</div>';};

function stamp(m){var v=CFG.STATUTS[m.statut];return '<span class="tdlm-stamp" style="--sc:'+v.c+'">'+v.label+'</span>';}
R.stamp=stamp;

/* ===================== ARDOISE ===================== */
function viewArdoise(){
  var g=D.ardoise(R);
  var corps=g.length?g.map(function(x){
    return '<div class="tdlm-cadre"><div class="tdlm-cadre-hd">'
      +'<span class="tdlm-hsec" style="margin:0">'+D.esc(x.pseudo)+'</span>'
      +'<span class="tdlm-todo">'+D.esc(T.ardoiseSolde)+' '+D.money(x.solde)+'</span></div>'
      +x.lignes.map(function(l){
        var b=l.couvert?'<span class="tdlm-r">'+D.esc(T.ardoiseCouvert)+'</span>'
          :'<button class="tdlm-abtn" data-ard="'+D.escAttr(x.pseudo)+"\u0001"+l.i+'">'+D.esc(T.ouvrirDossier)+'</button>';
        return '<div class="tdlm-person">'+av(x.pseudo)
          +'<span class="tdlm-pname">'+D.esc(l.c.libelle)
          +(l.c.date?' <span class="tdlm-todo">· '+D.esc(D.ilya(l.c.date))+'</span>':'')+'</span>'+b+'</div>';
      }).join("")
      +'</div>';
  }).join(""):'<div class="tdlm-empty">'+D.esc(T.ardoiseVide)+'</div>';
  return '<div class="tdlm-dpanel">'
    +'<div class="tdlm-dp-title"><span class="tdlm-type">'+D.esc(T.filtreArdoise)+'</span></div>'
    +'<div class="tdlm-dp-body"><div class="tdlm-sec"><p class="tdlm-hsec">'+D.esc(T.secArdoise)+'</p>'
    +'<div class="tdlm-prose">'+D.esc(T.ardoiseIntro)+'</div></div>'+corps+'</div></div>';
}

/* ===================== LISTE + PANNEAU ===================== */
function viewDossier(){
  var d=filtre();
  var rows=d.length?d.map(function(m){
    var tags="";
    if(m.statut==="accord_attendu")tags+='<span class="tdlm-req">⚑ accord</span>';
    if(m.defaut)tags+='<span class="tdlm-req" style="background:var(--gr6-color)">défaut</span>';
    if(m.montant)tags+='<span class="tdlm-req" style="background:var(--gr1-color)">'+D.money(m.montant)+'</span>';
    if(m.demandeValidation)tags+='<span class="tdlm-req">⚑ validation</span>';
    if(m.aArchive)tags+='<span class="tdlm-req">✓ archive</span>';
    var appui=(m.type==="protection")?(m.protege||m.demandeur||m.cible):(m.cible||m.demandeur);
    var sub=D.typeLabel(m.type)+(appui?' · '+D.esc(appui):'');
    return '<div class="tdlm-drow" data-sel="'+m.id+'" aria-current="'+(m.id===S.sel)+'">'
      +'<span class="tdlm-ddot" style="--sc:'+CFG.STATUTS[m.statut].c+'"></span>'
      +'<div style="min-width:0">'
        +'<div class="tdlm-drow-head"><span class="tdlm-type">'+D.esc(m.titre)+'</span></div>'
        +'<div class="tdlm-drow-sub">'+sub+'</div>'
        +(tags?'<div class="tdlm-drow-tags">'+tags+'</div>':'')
      +'</div>'
      +'<div class="tdlm-drow-right">'+(m.responsable?av(m.responsable):'')+'<div class="tdlm-posted">ouvert '+D.ilya(m.cree)+'</div></div>'
    +'</div>';
  }).join(""):'<div class="tdlm-empty">'+D.esc(T.videFiltre)+'</div>';
  var sel=R.parId(S.sel)||d[0];
  return '<div class="tdlm-dossier'+(S.mob==="detail"?" detail":"")+'">'
    +'<div class="tdlm-dlist"><div class="tdlm-dlist-rows">'+rows+'</div></div>'
    +'<div class="tdlm-dpanel">'+(sel?panel(sel):'<div class="tdlm-empty">—</div>')+'</div></div>';
}

function metaBloc(m){
  var h='<div class="tdlm-dp-meta">'
    +'<div class="tdlm-m"><span class="tdlm-k">'+D.esc(T.metaNature)+'</span><span class="tdlm-v"><i class="fi '+D.typeIcon(m.type)+'"></i>'+D.esc(D.typeLabel(m.type))+'</span></div>'
    +'<div class="tdlm-m"><span class="tdlm-k">'+D.esc(T.metaDoigt)+'</span><span class="tdlm-v">'+(m.doigt?D.esc(CFG.DOIGTS[m.doigt]||m.doigt):'<span class="tdlm-todo">'+D.esc(T.nonRattache)+'</span>')+'</span></div>'
    +'<div class="tdlm-m"><span class="tdlm-k">'+D.esc(T.metaResponsable)+'</span><span class="tdlm-v">'+(m.responsable?D.esc(m.responsable):'<span class="tdlm-todo">'+D.esc(T.aDesigner)+'</span>')+'</span></div>';
  if(m.protege)h+='<div class="tdlm-m"><span class="tdlm-k">'+D.esc(T.metaProtege)+'</span><span class="tdlm-v">'+D.esc(m.protege)+'</span></div>';
  if(m.cible_type!=="aucune")h+='<div class="tdlm-m"><span class="tdlm-k">'+D.esc(D.cibleLbl(m))+'</span><span class="tdlm-v">'+D.esc(m.cible||"—")+' <span class="tdlm-todo">('+D.esc(CFG.CIBLES[m.cible_type])+')</span></span></div>';
  if(m.demandeur)h+='<div class="tdlm-m"><span class="tdlm-k">'+D.esc(T.metaDemandeur)+'</span><span class="tdlm-v">'+D.esc(m.demandeur)+'</span></div>';
  if(m.montant)h+='<div class="tdlm-m"><span class="tdlm-k">'+D.esc(T.metaGel)+'</span><span class="tdlm-v"><b>'+D.money(m.montant)+'</b></span></div>';
  if(m.prixIndicatif)h+='<div class="tdlm-m"><span class="tdlm-k">'+D.esc(T.metaPrixIndicatif)+'</span><span class="tdlm-v">'+D.money(m.prixIndicatif)+(m.prixPropose?' <span class="tdlm-todo">· '+D.esc(T.propose)+' '+D.money(m.prixPropose)+'</span>':'')+'</span></div>';
  if(m.prixFinal!=null)h+='<div class="tdlm-m"><span class="tdlm-k">'+D.esc(T.metaPrixFinal)+'</span><span class="tdlm-v"><b>'+D.money(m.prixFinal)+'</b>'+(m.issue?' <span class="tdlm-todo">('+D.esc(CFG.ISSUES[m.issue].label)+')</span>':'')+'</span></div>';
  if(m.prime)h+='<div class="tdlm-m"><span class="tdlm-k">'+D.esc(T.metaRedistrib)+'</span><span class="tdlm-v">'+D.money(Math.floor(m.prime*(1-CFG.COMMISSION)))+' <span class="tdlm-todo">('+D.esc(T.sur)+' '+D.money(m.prime)+')</span></span></div>';
  if(m.certitude)h+='<div class="tdlm-m"><span class="tdlm-k">'+D.esc(T.metaCertitude)+'</span><span class="tdlm-v">'+D.esc(CFG.CERTITUDE[m.certitude])+'</span></div>';
  if(m.urgence)h+='<div class="tdlm-m"><span class="tdlm-k">'+D.esc(T.metaUrgence)+'</span><span class="tdlm-v">'+D.esc(m.urgence)+'</span></div>';
  if(m.sujet)h+='<div class="tdlm-m"><span class="tdlm-k">'+D.esc(T.metaSujetRP)+'</span><span class="tdlm-v"><a class="tdlm-lien" href="'+D.escAttr(m.sujet)+'" target="_blank" rel="noopener">'+D.esc(T.ouvrirSujet)+'</a></span></div>';
  return h+'</div>';
}

function bandeaux(m,staff,me){
  var b="";
  if(m.statut==="accord_attendu"){
    var mien=D.estCible(m);
    b+='<div class="tdlm-reqbanner"><p class="tdlm-hsec">'+D.esc(T.accordTitre)+'</p><div class="tdlm-reqrow"><span>'
      +(mien?D.esc(T.accordMien):D.esc(T.accordAutre)+' '+D.esc(m.cible)+'.'+D.esc(T.accordInvisible))
      +'</span>'
      +(mien?'<span class="tdlm-negoact"><button class="tdlm-abtn prim" data-act="accord-oui">'+D.esc(T.accepter)+'</button><button class="tdlm-abtn warn" data-act="accord-non">'+D.esc(T.refuser)+'</button></span>':'')
      +'</div></div>';
  }
  if(m.accord){
    b+='<div class="tdlm-negobox"><p class="tdlm-hsec">'+D.esc(T.accordConsigne)+'</p><div class="tdlm-negorow"><span>'
      +D.esc(m.accord.par)+' — <b>'+(m.accord.choix==="accepte"?"accepté":"refusé")+'</b> '+D.esc(T.le)+' '+D.esc(new Date(m.accord.date).toLocaleDateString("fr-FR"))
      +(m.accord.raison?' <span class="tdlm-todo">('+D.esc(m.accord.raison)+')</span>':'')+'</span></div></div>';
  }
  if(m.defaut){
    b+='<div class="tdlm-reqbanner"><p class="tdlm-hsec">'+D.esc(T.defautTitre)+'</p>'
      +'<div class="tdlm-reqrow"><span>'+D.esc(m.defaut.constat)+'</span></div>'
      +(m.defaut.motif?'<div class="tdlm-reqrow"><span>'+D.esc(m.defaut.motif)+'</span></div>':'')
      +'<div class="tdlm-reqrow"><span class="tdlm-todo">'+D.esc(T.consignePar)+' '+D.esc(m.defaut.par)+' '+D.esc(T.le)+' '+D.esc(new Date(m.defaut.date).toLocaleDateString("fr-FR"))+'.</span></div></div>';
  }
  if(m.demandeur&&(m.type==="silence"||m.origine==="contact")){
    var c=D.compteurs(m.demandeur,R);
    b+='<div class="tdlm-negobox"><p class="tdlm-hsec">'+D.esc(T.recoursTitre)+'</p><div class="tdlm-negorow"><span>'
      +'<b>'+c.appels+'</b> '+(c.appels>1?D.esc(T.recoursLignes):D.esc(T.recoursLigne))+' '+D.esc(T.aJour)+' · <b>'+c.sans+'</b> '+D.esc(T.recoursSans)+'.</span></div></div>';
  }
  if(m.type==="negociation"||m.phase==="nego"){
    b+='<div class="tdlm-negobox"><p class="tdlm-hsec">'+D.esc(T.attenteTitre)+'</p>'
      +'<div class="tdlm-negorow"><span>'+D.esc(m.demandeur||"—")+' '+D.esc(T.attenteNego)+' '+D.money(m.prixPropose)
      +' '+D.esc(T.pourUnService)+' '+D.money(m.prixIndicatif)+'. '+D.esc(T.jouerScene)+' '+D.esc(m.demandeur||"—")
      +D.esc(T.attenteNegoSuite)+'</span></div>'
      +'<div class="tdlm-negorow"><span class="tdlm-todo">'
      +Object.keys(CFG.ISSUES).map(function(k){return '<b>'+D.esc(CFG.ISSUES[k].label)+'</b> '+D.money(D.prixSelon(m,k));}).join(" · ")
      +'</span></div>'
      +'<div class="tdlm-negorow"><span class="tdlm-todo">'+D.esc(T.unSeulMembre)+'</span></div></div>';
  }
  else if(m.type==="service"||m.phase==="service"){
    b+='<div class="tdlm-negobox"><p class="tdlm-hsec">'+D.esc(T.attenteTitre)+'</p>'
      +'<div class="tdlm-negorow"><span>'+D.esc(T.attenteService)
      +(m.prixFinal!=null?' '+D.esc(T.etPaye)+' '+D.money(m.prixFinal):'')+D.esc(T.serviceJoue)
      +(m.cible?' '+D.esc(T.serviceVise)+' '+D.esc(m.cible):'')+D.esc(T.serviceOuvrez)+'</span></div>'
      +'<div class="tdlm-negorow"><span class="tdlm-todo">'
      +(m.prime?D.esc(T.aCloturePartages)+' '+D.money(Math.floor(m.prime*(1-CFG.COMMISSION)))+' '+D.esc(T.serontPartages)
             :D.esc(T.aCloturePartages)+' '+D.esc(T.partFixeChacun)+' '+D.money(CFG.PART_FIXE))
      +', + '+D.money(CFG.CHEF_BONUS)+' '+D.esc(T.plusBonusChef)+'</span></div></div>';
  }
  if(staff&&m.demandeValidation){
    b+='<div class="tdlm-reqbanner"><p class="tdlm-hsec">'+D.esc(T.validationTitre)+'</p><div class="tdlm-reqrow"><span>'
      +(m.montant?D.esc(T.cloturePrelevera)+' '+D.money(m.montant)+' '+D.esc(T.surSoldeDe)+' '+D.esc(m.dette?m.dette.pseudo:"?")+' '+D.esc(T.auProfitDe)+' « '+D.esc(CFG.CAGNOTTE)+' ».'
                 :D.esc(T.relisBilan))
      +'</span></div></div>';
  }
  return b;
}

function corpsBloc(m){
  var c='<div class="tdlm-sec"><p class="tdlm-hsec">'+D.esc((m.type==="silence"||m.type==="murmure")?T.secSavoir:T.secContexte)+'</p>'
    +'<div class="tdlm-prose">'+(m.contexte?D.esc(m.contexte):'<span class="tdlm-todo">—</span>')+'</div></div>';
  if(m.evoquees)c+='<div class="tdlm-sec"><p class="tdlm-hsec">'+D.esc(T.secEvoquees)+'</p><div class="tdlm-prose">'+D.esc(m.evoquees)+'</div>'
    +'<p class="tdlm-todo">'+D.esc(T.evoqueesNote)+'</p></div>';
  if(m.objectif)c+='<div class="tdlm-sec"><p class="tdlm-hsec">'+D.esc(T.secObjectif)+'</p><div class="tdlm-prose">'+D.esc(m.objectif)+'</div></div>';
  if(m.contraintes.length)c+='<div class="tdlm-sec"><p class="tdlm-hsec">'+D.esc(T.secContraintes)+'</p><ul class="tdlm-clean">'
    +m.contraintes.map(function(x){return '<li class="tdlm-puce">'+D.esc(x)+'</li>';}).join("")+'</ul></div>';
  return c;
}

function cadreBloc(m,staff,me){
  var editVal=(staff&&m.statut==="en_validation"&&(m.type==="service"||m.phase==="service"));
  var pList=m.participants.length?m.participants.map(function(p){
    var chk=editVal?'<label class="tdlm-chk"><input type="checkbox" data-val="'+D.escAttr(p)+'" '+(m.valides.indexOf(p)>=0?'checked':'')+'> validé</label>':'';
    return '<div class="tdlm-person'+(p===m.responsable?' chef':'')+'">'+av(p)+'<span class="tdlm-pname">'+D.esc(p)+'</span>'
      +(p===m.responsable?'<span class="tdlm-r">'+D.esc(T.responsableLbl)+'</span>':'')+chk+'</div>';
  }).join(""):'<p class="tdlm-todo" style="margin:0">'+D.esc(T.participantsVide)+'</p>';
  var joinBtn=(D.peutSaisir(m)&&me&&m.participants.indexOf(me)<0)?'<button class="tdlm-abtn prim" data-act="saisir">'+D.esc(T.btnSaisir)+'</button>':'';
  var solo=(m.type==="negociation"||m.phase==="nego");
  var rejoin=(!solo&&m.statut==="saisi"&&D.estMain(me)&&me&&m.participants.indexOf(me)<0)?'<button class="tdlm-abtn" data-act="join">'+D.esc(T.btnJoin)+'</button>':'';
  if(m.statut==="accord_attendu"||m.archive)return "";
  return '<div class="tdlm-cadre"><div class="tdlm-cadre-hd"><span class="tdlm-hsec" style="margin:0">'+D.esc(T.secDossier)+'</span>'+joinBtn+rejoin+'</div>'+pList+'</div>';
}

function bilanBloc(m){
  if(!(m.resume||m.consequences||m.statut==="en_validation"||m.statut==="close"))return "";
  return '<div class="tdlm-sec"><p class="tdlm-hsec">'+D.esc(T.secResume)+'</p><div class="tdlm-prose">'+(m.resume?D.esc(m.resume):'<span class="tdlm-todo">—</span>')+'</div></div>'
    +'<div class="tdlm-sec"><p class="tdlm-hsec">'+D.esc(T.secConsequences)+'</p><div class="tdlm-prose">'+(m.consequences?D.esc(m.consequences):'<span class="tdlm-todo">—</span>')+'</div></div>'
    +(m.conclusion?'<div class="tdlm-sec"><p class="tdlm-hsec">'+D.esc(T.secConclusion)+'</p><div class="tdlm-prose">'+D.esc(CFG.CONCLUSIONS[m.conclusion])+'</div></div>':'');
}

function phaseClose(p){
  var part=D.vt(p.participants);
  return '<div class="tdlm-sec"><p class="tdlm-hsec">'+D.esc(T.secQui)+'</p>'
    +'<div class="tdlm-cadre">'+(part.length?part.map(function(x){
      return '<div class="tdlm-person'+(x===p.responsable?' chef':'')+'">'+av(x)+'<span class="tdlm-pname">'+D.esc(x)+'</span>'
        +(x===p.responsable?'<span class="tdlm-r">'+D.esc(T.responsableLbl)+'</span>':'')+'</div>';}).join("")
      :'<p class="tdlm-todo" style="margin:0">—</p>')+'</div></div>'
    +(p.sujet?'<div class="tdlm-sec"><p class="tdlm-hsec">'+D.esc(T.metaSujetRP)+'</p><div class="tdlm-prose"><a class="tdlm-lien" href="'+D.escAttr(p.sujet)+'" target="_blank" rel="noopener">'+D.esc(T.ouvrirSujet)+'</a></div></div>':'')
    +'<div class="tdlm-sec"><p class="tdlm-hsec">'+D.esc(T.secResume)+'</p><div class="tdlm-prose">'+(p.resume?D.esc(p.resume):'<span class="tdlm-todo">—</span>')+'</div></div>'
    +'<div class="tdlm-sec"><p class="tdlm-hsec">'+D.esc(T.secConsequences)+'</p><div class="tdlm-prose">'+(p.consequences?D.esc(p.consequences):'<span class="tdlm-todo">—</span>')+'</div></div>'
    +(p.issue?'<div class="tdlm-sec"><p class="tdlm-hsec">'+D.esc(T.secIssue)+'</p><div class="tdlm-prose">'+D.esc(CFG.ISSUES[p.issue].label)+' — prix arrêté à <b>'+D.money(p.prixFinal||0)+'</b></div></div>':'');
}

function panel(m){
  var me=D.myPseudo(), staff=D.isStaff();
  var corps=corpsBloc(m)+cadreBloc(m,staff,me)+bilanBloc(m)+drawer(m), contenu=corps;
  var onglets="";
  if(m.phase1){
    onglets='<div class="tdlm-ptabs">'
      +'<button class="tdlm-ptab'+(S.phase===1?" on":"")+'" data-phase="1">'+D.esc(T.phase1)+'</button>'
      +'<button class="tdlm-ptab'+(S.phase===2?" on":"")+'" data-phase="2">'+D.esc(T.phase2)+'</button></div>';
    if(S.phase===1)contenu=phaseClose(m.phase1);
  }
  return '<button class="tdlm-dret" data-back="1">'+D.esc(T.retourListe)+'</button>'
    +'<div class="tdlm-dp-title"><span class="tdlm-type">'+D.esc(m.titre)+'</span>'+stamp(m)+'</div>'
    +'<div class="tdlm-dp-body"><div class="tdlm-dp-hd">'+metaBloc(m)+bandeaux(m,staff,me)+'</div>'
    +onglets+contenu+'</div>'
    +(S.phase===1&&m.phase1?'':actionbar(m));
}

/* ===================== ACTIONBAR ===================== */
function actionbar(m){
  var me=D.myPseudo(), staff=D.isStaff(), resp=(me&&me===m.responsable), roles=[], btns="";
  if(m.archive){
    roles.push(T.roles.visiteur);
    btns=staff?'<button class="tdlm-abtn warn" data-act="delete">'+D.esc(T.btnSupprimer)+'</button>':'';
    return '<div class="tdlm-actionbar"><span class="tdlm-ab-role">'+D.esc(T.roleVous+roles.join(" · "))+'</span>'+btns+'</div>';
  }
  if(resp&&(m.statut==="saisi"||m.statut==="en_validation")){
    roles.push(T.roles.resp);
    btns+='<button class="tdlm-abtn" data-act="sujet">'+D.esc(m.sujet?T.btnSujetMod:T.btnSujet)+'</button>';
    btns+='<button class="tdlm-abtn prim" data-act="bilan">'+D.esc(m.statut==="en_validation"?T.btnBilanMod:T.btnBilan)+'</button>';
  }
  if(staff){
    roles.push(T.roles.staff);
    if(m.statut==="en_validation")btns+='<button class="tdlm-abtn prim" data-act="clore">'+D.esc(T.btnClore)+'</button>';
    if(m.statut==="close"||m.statut==="classee"){
      btns+=m.aArchive?'<button class="tdlm-abtn" disabled>'+D.esc(T.btnDejaArchive)+'</button><button class="tdlm-abtn prim" data-act="finaliser">'+D.esc(T.btnFinaliser)+'</button>'
                      :'<button class="tdlm-abtn" data-act="archiver">'+D.esc(T.btnArchiver)+'</button>';
    }else{
      btns+='<button class="tdlm-abtn" data-act="edit">'+D.esc(T.btnEdit)+'</button>';
      if(m.origine!=="boutique")btns+='<button class="tdlm-abtn warn" data-act="classer">'+D.esc(T.btnClasser)+'</button>';
    }
    btns+='<button class="tdlm-abtn warn" data-act="delete">'+D.esc(T.btnSupprimer)+'</button>';
  }
  if(!btns){
    if(D.estCible(m)&&m.statut==="accord_attendu"){roles.push(T.roles.cible);btns='<span class="tdlm-idle">'+D.esc(T.idleCible)+'</span>';}
    else if(me&&me===m.demandeur){roles.push(T.roles.demandeur);btns='<span class="tdlm-idle">'+D.esc(T.idleDemandeur)+' '+CFG.STATUTS[m.statut].label.toLowerCase()+'.</span>';}
    else if(D.estMain(me)){roles.push(D.estJason(me)?T.roles.laMain:(D.estCavalier(me)?T.roles.cavalier:T.roles.membre));
      btns='<span class="tdlm-idle">'+D.esc(D.peutSaisir(m)?T.idleSaisir:T.idleRien)+'</span>';}
    else if(!D.estConnecte()){roles.push(T.roles.invite);btns='<span class="tdlm-idle">'+D.esc(T.idleConnexion)+'</span>';}
    else{roles.push(T.roles.visiteur);btns='<span class="tdlm-idle">'+D.esc(T.idleHors)+'</span>';}
  }
  if(!roles.length)roles.push(T.roles.visiteur);
  return '<div class="tdlm-actionbar"><span class="tdlm-ab-role">'+D.esc(T.roleVous+roles.join(" · "))+'</span>'+btns+'</div>';
}

/* ===================== TIROIRS ===================== */
function drawer(m){
  if(S.inline==="sujet"){
    return '<div class="tdlm-drawer on"><h4>'+D.esc(T.drawerSujetTitre)+'</h4>'
      +'<input type="text" id="tdld-sujet" value="'+D.escAttr(m.sujet)+'" placeholder="https://thedrownedlands.forumactif.com/t...">'
      +'<div class="tdlm-row"><button class="tdlm-abtn prim" data-do="sujetok">'+D.esc(T.enregistrer)+'</button><button class="tdlm-abtn" data-do="cancel">'+D.esc(T.annuler)+'</button></div></div>';
  }
  if(S.drawer==="bilan"){
    var co="";
    if(m.type==="silence"||m.type==="murmure"){
      co='<label class="tdlm-fl">'+D.esc(T.flConclusion)+'</label><select id="tdld-bconc">'
        +Object.keys(CFG.CONCLUSIONS).map(function(k){return '<option value="'+k+'"'+(k===m.conclusion?' selected':'')+'>'+D.esc(CFG.CONCLUSIONS[k])+'</option>';}).join("")+'</select>';
    }else if(m.type==="negociation"||m.phase==="nego"){
      co='<label class="tdlm-fl">'+D.esc(T.flIssue)+'</label><select id="tdld-bissue">'
        +Object.keys(CFG.ISSUES).map(function(k){return '<option value="'+k+'"'+(k===m.issue?' selected':'')+'>'+D.esc(CFG.ISSUES[k].label)+' — '+D.money(D.prixSelon(m,k))+'</option>';}).join("")
        +'</select><div class="tdlm-todo">'+D.esc(T.metaPrixIndicatif)+' '+D.money(m.prixIndicatif)+', '+D.esc(T.propose)+' '+D.money(m.prixPropose)+'.</div>';
    }
    return '<div class="tdlm-drawer on"><h4>'+D.esc(T.drawerBilanTitre)+'</h4>'
      +'<label class="tdlm-fl">'+D.esc(T.flResume)+'</label><textarea id="tdld-bresume">'+D.esc(m.resume)+'</textarea>'
      +'<label class="tdlm-fl">'+D.esc(T.flConsequences)+'</label><textarea id="tdld-bconseq" placeholder="'+D.escAttr(T.placeCible)+'">'+D.esc(m.consequences)+'</textarea>'
      +co
      +'<div class="tdlm-row"><button class="tdlm-abtn prim" data-do="bilanok">'+D.esc(m.statut==="en_validation"?T.enregistrer:T.envoyerValidation)+'</button>'
      +(m.statut!=="en_validation"?'<button class="tdlm-abtn" data-do="bilansave">'+D.esc(T.enregistrerSans)+'</button>':'')
      +'<button class="tdlm-abtn" data-do="cancel">'+D.esc(T.annuler)+'</button></div></div>';
  }
  if(S.drawer==="edit"){
    var dg='<option value="">'+D.esc(T.flNonRattache)+'</option>'+Object.keys(CFG.DOIGTS).map(function(k){return '<option value="'+k+'"'+(k===m.doigt?' selected':'')+'>'+D.esc(CFG.DOIGTS[k])+'</option>';}).join("");
    return '<div class="tdlm-drawer on"><h4>'+D.esc(T.drawerEditTitre)+'</h4>'
      +'<label class="tdlm-fl">'+D.esc(T.flTitre)+'</label><input type="text" id="tdld-etitre" value="'+D.escAttr(m.titre)+'">'
      +'<label class="tdlm-fl">'+D.esc(T.flDoigt)+'</label><select id="tdld-edoigt">'+dg+'</select>'
      +(m.type==="protection"?'<label class="tdlm-fl">'+D.esc(T.flProtege)+'</label><input type="text" id="tdld-eprot" value="'+D.escAttr(m.protege)+'">':'')
      +'<label class="tdlm-fl">'+D.esc(T.flObjectif)+'</label><textarea id="tdld-eobj">'+D.esc(m.objectif)+'</textarea>'
      +'<label class="tdlm-fl">'+D.esc(T.flContraintes)+'</label><textarea id="tdld-econtr">'+D.esc(m.contraintes.join("\n"))+'</textarea>'
      +'<label class="tdlm-fl">'+D.esc(T.flContexte)+'</label><textarea id="tdld-ectx">'+D.esc(m.contexte)+'</textarea>'
      +'<div class="tdlm-row"><button class="tdlm-abtn prim" data-do="editok">'+D.esc(T.enregistrer)+'</button><button class="tdlm-abtn" data-do="cancel">'+D.esc(T.annuler)+'</button></div></div>';
  }
  return "";
}

/* ===================== FORMULAIRE D'OUVERTURE ===================== */
function optMembres(){
  return '<option value="">'+D.esc(T.flChoisir)+'</option>'+Object.keys(D.membres()).sort(function(a,b){return a.localeCompare(b,"fr");})
    .map(function(p){return '<option value="'+D.escAttr(p)+'">'+D.esc(p)+'</option>';}).join("");
}
R.optCreances=function(p){
  var list=p?D.creances(p):[];
  if(!list.length)return '<option value="">'+D.esc(T.flAucuneCreance)+'</option>';
  return '<option value="">'+D.esc(T.flChoisir)+'</option>'+list.map(function(c,i){
    return '<option value="'+i+'">'+D.esc(c.libelle)+(c.date?" · "+D.ilya(c.date):"")+'</option>';
  }).join("");
}
function formCreation(){
  var main=D.peutOuvrir(), appel=!main&&D.peutAppeler();
  var types=main?Object.keys(CFG.TYPES).filter(function(k){return !CFG.NON_MANUELS[k];}):["protection"];
  var dg='<option value="">'+D.esc(T.flNonRattache)+'</option>'+Object.keys(CFG.DOIGTS).map(function(k){return '<option value="'+k+'">'+D.esc(CFG.DOIGTS[k])+'</option>';}).join("");
  var cb=Object.keys(CFG.CIBLES).map(function(k){return '<option value="'+k+'">'+D.esc(CFG.CIBLES[k])+'</option>';}).join("");
  var intro=main?T.introMain:T.introContact;
  function f(label,inner,full){return '<div class="fld'+(full?" full":"")+'"><label class="tdlm-fl">'+label+'</label>'+inner+'</div>';}
  var g="";
  g+=f(D.esc(T.flNature),'<select id="tdld-ntype">'+types.map(function(k){return '<option value="'+k+'">'+D.esc(CFG.TYPES[k].label)+'</option>';}).join("")+'</select>');
  g+=f(D.esc(T.flTitre),'<input type="text" id="tdld-ntitre" placeholder="'+D.escAttr(T.placeTitre)+'">');
  if(main){
    g+=f(D.esc(T.flDoigt),'<select id="tdld-ndoigt">'+dg+'</select>');
    g+='<div id="tdld-nrecouv" hidden>'
      +f(D.esc(T.flDebiteur),'<select id="tdld-ndeb">'+optMembres()+'</select>')
      +f(D.esc(T.flCreance),'<select id="tdld-ncre"><option value="">'+D.esc(T.flChoisirDebiteur)+'</option></select>')
      +f(D.esc(T.flMontant),'<input type="text" id="tdld-nmontant" value="0">')
      +'</div>';
    g+='<div id="tdld-nprot" hidden>'
      +f(D.esc(T.metaProtege),'<input type="text" id="tdld-nprotege" placeholder="'+D.escAttr(T.placeProtege)+'">')
      +'</div>';
    g+='<div id="tdld-ncible">'
      +f('<span id="tdld-lcible">'+D.esc(T.lblCible)+'</span>','<select id="tdld-nctype">'+cb+'</select>')
      +f('<span id="tdld-lciblenom">'+D.esc(T.lblNomCible)+'</span>',
          '<select id="tdld-ncible-pj" hidden>'+optMembres()+'</select>'
          +'<input type="text" id="tdld-ncible-nom" placeholder="'+D.escAttr(T.flNom)+'">')
      +(D.peutCibler()
        ?'<div class="fld full"><label class="tdlm-fl tdlm-chkline"><input type="checkbox" id="tdld-ndefaut"> '+D.esc(T.defautChk)+'</label>'
          +'<input type="text" id="tdld-ndmotif" placeholder="'+D.escAttr(T.placeMotif)+'"></div>':"")
      +'</div>';
  }
  if(appel){
    g+=f(D.esc(T.flUrgence),'<input type="text" id="tdld-nurg" placeholder="'+D.escAttr(T.placeUrgence)+'">');
    g+=f(D.esc(T.flMenace),'<input type="text" id="tdld-nmenace" placeholder="'+D.escAttr(T.placeMenace)+'">');
  }
  g+=f(D.esc(T.flContexte),'<textarea id="tdld-nctx" placeholder="'+D.escAttr(T.placeContexte)+'"></textarea>',true);
  g+=f(D.esc(T.flObjectif),'<textarea id="tdld-nobj" placeholder="'+D.escAttr(T.placeObjectif)+'"></textarea>',true);
  g+=f(D.esc(T.flContraintes),'<textarea id="tdld-ncontr"></textarea>',true);
  return '<div class="tdlm-dpanel"><div class="tdlm-dp-title"><span class="tdlm-type">'+D.esc(T.ouvrirDossier)+'</span></div>'
    +'<div class="tdlm-dp-body"><div class="tdlm-sec"><p class="tdlm-hsec">'+D.esc(T.secAvant)+'</p><div class="tdlm-prose">'+D.esc(intro)+'</div></div>'
    +'<div class="tdlm-drawer on" style="margin:0 24px 20px">'
    +'<div class="tdlm-fgrid">'+g+'</div>'
    +'<div class="tdlm-row"><button class="tdlm-abtn prim" data-do="newok">'+D.esc(T.ouvrirDossier)+'</button>'
    +'<button class="tdlm-abtn" data-do="newcancel">'+D.esc(T.annuler)+'</button></div></div></div></div>';
}

/* ===================== TOAST ===================== */
R.toast=function(m){
  var t=document.createElement("div");t.className="tdlm-toast";t.textContent=m;
  document.body.appendChild(t);
  setTimeout(function(){t.style.opacity="0";setTimeout(function(){t.remove();},400);},3600);
};

window.TDLD_R=R;
})();
