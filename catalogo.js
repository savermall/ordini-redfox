/* Preparazione del catalogo, condivisa da portale e pannello */
(function(){
'use strict';
/* settimane di consegna (ISO), pari e dispari (Dümmen spedisce tutte), dalla 48/26 in poi: solo quelle future */
function isoOggi(){
  var d=new Date(), u=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()));
  u.setUTCDate(u.getUTCDate()+4-(u.getUTCDay()||7));
  var y=u.getUTCFullYear();
  return {y:y%100, w:Math.ceil(((u-Date.UTC(y,0,1))/864e5+1)/7)};
}
function lunedi(w,y){ var d=new Date(Date.UTC(2000+y,0,4)); d.setUTCDate(d.getUTCDate()-(d.getUTCDay()||7)+1+(w-1)*7); return d; }
function futura(chiave){ var p=chiave.split('/').map(Number), o=isoOggi(); return p[1]>o.y || (p[1]===o.y && p[0]>o.w); }
window.SETTIMANE_RF={lunedi:lunedi, futura:futura,
  ordine:function(k){ var p=k.split('/').map(Number); return p[1]*100+p[0]; },
  elenco:function(){
    var out=[], y=26, w=48;
    for(var i=0;i<50;i++){
      var k=(w<10?'0':'')+w+'/'+y;
      out.push({key:k, w:w, y:y, consigliata:i<12, mese:lunedi(w,y).toLocaleDateString('it-IT',{day:'numeric',month:'short',timeZone:'UTC'})});
      w+=1; if(w>(y===26?53:52)){ w=1; y+=1; }   /* il 2026 ha 53 settimane */
    }
    return out.filter(function(s){ return futura(s.key); });
  }};

window.preparaCatalogo=function(){
  var C=window.CATALOGO, F=window.FORMATI||{}, M=window.MODIFICHE||{};
  var out=[], vasi={};
  C.articoli.forEach(function(a){
    var nomeCat=a.categoria.replace(/\s*\(\d+\)\s*$/,'').replace(' — solo vasetto','');
    if(a.accessorio){
      /* lo stesso vasetto compare in più serie: una sola scheda per codice */
      var v=vasi[a.codice];
      if(v){ if(a.serie && v.serieList.indexOf(a.serie)<0) v.serieList.push(a.serie); return; }
    }
    var x={codice:a.codice, nome:a.descrizione, categoria:nomeCat, serie:a.serie||'', novita:!!a.new, importato:!!a.import,
      foto:(M.foto&&M.foto[a.codice])||a.foto||'', fotoInd:!!a.fotoInd&&!(M.foto&&M.foto[a.codice]), accessorio:!!a.accessorio,
      costo:a.costo!=null?a.costo:null,
      formati:a.accessorio?[1]:(F[a.codice]||[104]),
      esaurito:!!(M.dispo&&M.dispo[a.codice]===false),
      prezzoListino:(M.prezzi&&M.prezzi[a.codice]!=null)?M.prezzi[a.codice]:null,
      serieList:a.serie?[a.serie]:[]};
    if(x.accessorio){
      x.nome=x.nome.replace(/\s*Costo\s*(€\s*)?[\d,]+\s*€?\s*$/i,'').replace(/\s+/g,' ');
      x.serie=''; x.categoria='Vasetti'; vasi[x.codice]=x;
    }
    out.push(x);
  });
  var cat=[];
  out.forEach(function(a){ var c=cat.find(function(k){return k.nome===a.categoria;}); if(c) c.n++; else cat.push({nome:a.categoria,n:1}); });
  cat.sort(function(a,b){ return (a.nome==='Vasetti')-(b.nome==='Vasetti'); });
  return {stagione:C.stagione, agente:C.agente, articoli:out, categorie:cat};
};
})();
