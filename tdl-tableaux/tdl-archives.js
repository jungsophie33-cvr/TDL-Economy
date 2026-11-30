/* ==================================================================
   THE DROWNED LANDS — ARCHIVES SOPHIE-OS · MOTEUR PARTAGÉ
   ------------------------------------------------------------------
   Un seul moteur de génération / lecture des posts d'archive pour
   tous les tableaux (enquêtes, dettes, missions…). Chaque tableau
   ne fournit qu'un descripteur (CFG.ARCHIVE) : préfixe du panneau,
   nom du bloc, clés scalaires, listes et leurs formats. Grammaire :

     === PANNEAU: PREFIX <titre> ===
     --- BLOC <bloc> ---
     CLE: valeur
     LISTE:
     - entrée
     === FIN ===

   Le parseur tolère les échappements Forumactif (\- , \===) et
   déroule les liens automatiques (<a href>). Ordre de chargement :
   après tdl-base, avant tout tableau qui archive.
   ================================================================== */
(function(){
"use strict";
var A={};

/* ---------- HTML brut → texte à lignes ---------- */
A.normaliserHTML=function(html){
  return String(html||"").replace(/\r\n?/g,"\n")
    /* FA transforme toute URL en <a href="…">…</a> : si le texte visible
       est l'URL (autolien), on garde le href propre ; sinon le texte. */
    .replace(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi,function(m,href,txt){
      return /^\s*https?:\/\//.test(txt)?href:txt;
    })
    .replace(/<\/?(?:a|b|strong|i|em|u|s|span)\b[^>]*>/gi,"")
    .replace(/<br[^>]*>/gi,"\n").replace(/<\/p>/gi,"\n")
    .replace(/<p[^>]*>/gi,"").replace(/<\/div>/gi,"\n");
};

/* ---------- GÉNÉRATION ---------- */
/* entree : objet sérialisable ; cfg :
   prefixPanneau, bloc, puce, champTitre,
   cles   : { champ: "CLE" }        — scalaires affichés dans l'ordre d'`ordre`
   ordre  : [champ, …]              — scalaires réellement écrits
   ref    : true                    — écrit REF: entree.id pour un rapprochement fiable
   listes : { champ: { cle:"CLE", fmt:function(e){return "…"}, parse:function(txt){return e}} } */
A.generer=function(entree, cfg){
  var L=[], i;
  L.push("=== PANNEAU: "+cfg.prefixPanneau+" "+String(entree[cfg.champTitre||"titre"]||"")+" ===");
  L.push("--- BLOC "+cfg.bloc+" ---");
  (cfg.ordre||[]).forEach(function(ch){
    var v=entree[ch];
    if(v==null||v==="") return;
    L.push(cfg.cles[ch]+": "+String(v));
  });
  if(cfg.ref!==false&&entree.id) L.push((cfg.cles.ref||"REF")+": "+entree.id);
  Object.keys(cfg.listes||{}).forEach(function(ch){
    var l=entree[ch]; if(!l||!l.length) return;
    L.push(cfg.listes[ch].cle+":");
    l.forEach(function(e){ L.push((cfg.puce||"- ")+cfg.listes[ch].fmt(e)); });
  });
  L.push("=== FIN ===");
  return L.join("\n");
};

/* ---------- LECTURE D'UN POST ---------- */
/* Rend l'objet brut {champ: valeur, listes: [entrées], id} ou null.
   Les valeurs scalaires sont trimées ; une ligne libre sous une clé
   scalaire continue sa valeur (multi-lignes). */
A.parser=function(html, cfg){
  var lignes=A.normaliserHTML(html).split("\n"), i, t;
  var reB=new RegExp("^\\s*---\\s*BLOC\\s+"+cfg.bloc+"\\s*---\\s*$","i");
  var reFin=/^\s*===\s*FIN\s*(===)?\s*$/i;
  var rePuce=/^\s*[-•]\s+(.*)$/;
  var reCle=/^\s*([A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ0-9_]*)\s*:\s?(.*)$/;
  var LISTE={}, inverse={}, cle;
  Object.keys(cfg.listes||{}).forEach(function(ch){ LISTE[ch]=1; });
  for(cle in cfg.cles){ inverse[cfg.cles[cle].toUpperCase()]=cle; }
  inverse[(cfg.cles.ref||"REF").toUpperCase()]="id";
  var dans=false, section=null, o={};
  function pousse(val){
    var fn=cfg.listes[section]&&cfg.listes[section].parse;
    (o[section]=o[section]||[]).push(fn?fn(val):val);
  }
  for(i=0;i<lignes.length;i++){
    t=lignes[i].replace(/^(\s*)\\+/,"$1");   /* échappements FA (\- , \===) */
    if(!dans){
      if(reB.test(t)) dans=true;
      continue;
    }
    if(reFin.test(t)||t.trim().indexOf("--- BLOC")===0) break;
    var p=t.match(rePuce);
    if(p){ if(section&&LISTE[section]) pousse(p[1]); continue; }
    var m=t.match(reCle);
    if(m){
      var c=inverse[m[1].toUpperCase()];
      if(c){
        section=c;
        if(LISTE[c]){ o[c]=[]; if(m[2].trim()) pousse(m[2]); }
        else o[c]=m[2].trim();
        continue;
      }
    }
    if(section&&!LISTE[section]&&t.trim()) o[section]=(o[section]?o[section]+"\n":"")+t.trim();
  }
  if(!dans) return null;
  return o;
};

/* ---------- BALAYAGE DU TOPIC ---------- */
/* Méthode Sophie-OS : un post = .sj-post-msg > div:first-child. */
A.lire=function(cfg){
  var out=[], marqueur="--- BLOC "+cfg.bloc+" ---";
  document.querySelectorAll(".sj-post-msg > div:first-child").forEach(function(el){
    if((el.textContent||"").indexOf(marqueur)<0) return;
    var o=A.parser(el.innerHTML,cfg);
    if(o) out.push(o);
  });
  return out;
};

/* ---------- ENVOI DANS LE TOPIC (quick reply) ---------- */
A.poster=function(md){
  var qr=document.getElementById("quick_reply"); if(!qr) return false;
  var ta=qr.querySelector("textarea")||qr.querySelector("[name=message]"); if(!ta) return false;
  ta.value=md;
  qr.submit();
  return true;
};

window.TDLArchives=A;
})();
