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

/* le categorie del portale seguono la pianta, non le pagine della copia commissione */
var PER_SERIE={'Confetti Garden':'Confetti','Confetti Carnelia':'Confetti','Begonie':'Begonie','Petticoat':'Impatiens','Magnum':'Impatiens',
  'Elegance':'Graziosa / Elegance','Graziosa':'Graziosa / Elegance','Graziosa Piccola':'Graziosa / Elegance','Profumata':'Graziosa / Elegance',
  'Margarita':'Osteospermum','Margarita Plus':'Osteospermum','Margarita Spoon':'Osteospermum','Margarita Double':'Osteospermum',
  'Bacopa':'Bacopa','Bidens':'Bidens','Lobelia':'Lobelia','Glechoma':'Glechoma','Lysimachia':'Lysimachia','Plectranthus':'Plectranthus','Portulaca':'Portulaca',
  'Scaevola':'Scaevola','Dipladenia Flordenia':'Dipladenia','Fuchsia Classic':'Fuchsia','Fuchsia Ballerina':'Fuchsia','Rock Crystal':'Delosperma','Solstice':'Delosperma',
  'Main Street':'Coleus','Stained Glassworks':'Coleus','Down Town':'Coleus','Tradescantia':'Tradescantia','Senecio Mandala':'Senecio','Cuphea':'Cuphea',
  'Chamaesyce':'Chamaesyce','Lobularia Yolo':'Lobularia','Crossandra':'Crossandra','Ipomea':'Ipomea','Sanvitalia':'Sanvitalia','Lantana':'Lantana','Nemesia':'Nemesia','Hibiscus':'Hibiscus'};
var PER_PAGINA={'Gerani (Pelargonium)':'Gerani','Petunie / Osteospermum':'Petunie','Dahlie / Impatiens':'Dahlie','Garofanini / Confetti':'Garofanini'};
/* Euphorbia in vaso 12: formato "8" (vasi per contenitore). Il listino la dà solo in certe settimane. */
window.nomeFormato=function(f){ return f===8?'vaso 12':f+' fori'; };
window.vasoStagione=function(sett){ var w=parseInt(sett,10); return w>=5&&w<=8?'mezza':w>=12&&w<=24?'fiorito':''; };
window.preparaCatalogo=function(){
  var C=window.CATALOGO, F=window.FORMATI||{}, M=window.MODIFICHE||{};
  var out=[], vasi={};
  C.articoli.forEach(function(a){
    var nomeCat=PER_SERIE[a.serie]||PER_PAGINA[a.categoria]||a.categoria.replace(/\s*\(\d+\)\s*$/,'').replace(' — solo vasetto','');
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
  /* categorie in ordine alfabetico; quelle con una o due piante vanno in "Altre piante", in fondo con i vasetti */
  cat.filter(function(c){ return c.n<=2 && c.nome!=='Vasetti'; }).forEach(function(c){ out.forEach(function(a){ if(a.categoria===c.nome) a.categoria='Altre piante'; }); });
  var conta={}; out.forEach(function(a){ conta[a.categoria]=(conta[a.categoria]||0)+1; });
  var posto=function(n){ return n==='Vasetti'?2:n==='Altre piante'?1:0; };
  var confronta=function(a,b){ return posto(a)-posto(b) || a.localeCompare(b,'it'); };
  cat=Object.keys(conta).sort(confronta).map(function(n){ return {nome:n, n:conta[n]}; });
  out.sort(function(a,b){ return confronta(a.categoria,b.categoria) || (a.categoria==='Altre piante'?a.serie.localeCompare(b.serie,'it'):0); });
  return {stagione:C.stagione, agente:C.agente, articoli:out, categorie:cat};
};
})();
