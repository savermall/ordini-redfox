/* Red Fox — Portale ordini (statico) */
(function(){
'use strict';
var EMAIL_ORDINI='robertomallamaci@gmail.com';
var AG=window.AGENTE; /* impostato da accesso.js */
var LS=window.LS_ORDINE, LS_VECCHIO=AG.id==='mallamaci'?'redfox_ordine_v1':'';
var CAT=window.preparaCatalogo(); CAT.agente=AG.nome.toUpperCase();
var PER_CODICE={}; CAT.articoli.forEach(function(a){ PER_CODICE[a.codice]=a; });
var riservato=window.CLIENTI_DATI||{clienti:[],prezzi:{}};
var precedenti=riservato.precedenti||{};   /* clienti e prezzi concordati */

/* ---------- utilità ---------- */
function $(s,r){ return (r||document).querySelector(s); }
function $$(s,r){ return Array.prototype.slice.call((r||document).querySelectorAll(s)); }
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function num(v){ var n=parseFloat(String(v).replace(',','.')); return isFinite(n)?n:0; }
function intero(n){ return n.toLocaleString('it-IT'); }
function euro(n){ return n.toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2})+' €'; }
function unit(n){ return n.toLocaleString('it-IT',{minimumFractionDigits:3,maximumFractionDigits:4})+' €'; }
function piano(s){ return String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,''); }
function toast(t){ var e=$('#toast'); e.textContent=t; e.classList.add('on'); clearTimeout(toast.t); toast.t=setTimeout(function(){ e.classList.remove('on'); },2600); }

/* ---------- settimane (ISO): definite in catalogo.js, condivise con la home ---------- */
var S=window.SETTIMANE_RF, lunedi=S.lunedi, futura=S.futura, ordSett=S.ordine, SETTIMANE=S.elenco();

/* ---------- stato ---------- */
var state={settimana:null, cat:'tutte', serie:'', q:'', fNovita:false, fOrdine:false, vista:'griglia',
  cliente:{codice:'',nome:'',destinatario:'',referente:'',telefono:''}, note:'', righe:{}, storico:[]};
(function carica(){
  try{
    var s=JSON.parse(localStorage.getItem(LS)||'null');
    if(s){ Object.assign(state,s); return; }
    var v=JSON.parse(localStorage.getItem(LS_VECCHIO)||'null');      /* recupera un ordine iniziato col vecchio portale */
    if(!v) return;
    if(v.cliente){ Object.assign(state.cliente,v.cliente); state.note=v.cliente.note||''; delete state.cliente.note; }
    Object.keys(v.cart||{}).forEach(function(k){
      var r=v.cart[k], a=PER_CODICE[r.codice]; if(!a) return;
      var f=r.cont==='A84'?84:104; if(a.formati.indexOf(f)<0) f=a.formati[0];
      state.righe[r.codice+'|'+r.sett]={codice:r.codice, sett:r.sett, qta:r.qta, formato:f};
    });
  }catch(e){ console.warn(e); }
})();
/* nessuna settimana preselezionata: resta quella scelta solo finché c'è un ordine aperto */
if(!Object.keys(state.righe).length || !SETTIMANE.some(function(s){ return s.key===state.settimana; })) state.settimana='';
state.q='';
if(state.cat!=='tutte' && !CAT.categorie.some(function(c){ return c.nome===state.cat; })){ state.cat='tutte'; state.serie=''; }
function salva(){ try{ localStorage.setItem(LS,JSON.stringify(state)); }catch(e){ toast('Memoria del browser piena: ordine non salvato'); } }

/* ---------- prezzi e totali ---------- */
/* Chi ha già ordinato la pianta mantiene il suo prezzo; altrimenti vale il listino 2026-27 (dipende dal formato). */
/* Il prezzo di partenza del cliente è quello della statistica 2025-26, senza ricarichi. */
var NOMI_FONTE={cliente:'', manuale:'modificato', listino:'listino', nd:'da definire'};
var FONTE_EXCEL={cliente:'anno precedente', manuale:'modificato', listino:'listino', nd:'da definire'};
function prezzoBase(a,formato,sett){
  var c=state.cliente.codice, f=formato||a.formati[0], chiave=a.codice, voce=f;
  if(f===8){   /* vaso 12: prezzo diverso dagli alveari; quello del cliente è della pianta fiorita */
    var s=sett||state.settimana, st=s?vasoStagione(s):'fiorito';
    if(!st) return {v:null, da:'nd'};
    chiave=st==='fiorito'?a.codice+'@8':''; voce=st==='fiorito'?'8':'8m';
  }
  if(riservato && c && riservato.prezzi[c] && riservato.prezzi[c][chiave]!=null) return {v:riservato.prezzi[c][chiave], da:'cliente'};
  if(a.prezzoListino!=null && f!==8) return {v:a.prezzoListino, da:'listino'};
  if(a.accessorio) return a.costo!=null?{v:a.costo, da:'listino'}:{v:null, da:'nd'};
  var l=(window.LISTINO||{})[a.codice];
  var v=l?(l[voce]):null;
  return v!=null?{v:v, da:'listino'}:{v:null, da:'nd'};
}
/* r.qta = contenitori a pagamento, r.omaggio = contenitori gratuiti dello stesso formato */
function calcola(r){
  var a=PER_CODICE[r.codice], b=prezzoBase(a,r.formato,r.sett);
  var p=r.prezzoManuale!=null?r.prezzoManuale:b.v;
  var om=r.omaggio||0, unita=a.accessorio?1:r.formato, tot=(r.qta+om)*unita, gratis=om*unita;
  return {a:a, prezzo:p, da:r.prezzoManuale!=null?'manuale':b.da, om:om, cont:r.qta+om,
    piante:a.accessorio?0:tot, pezzi:a.accessorio?tot:0, pianteOm:a.accessorio?0:gratis, pezziOm:a.accessorio?gratis:0,
    valore:r.qta*unita*(p||0), valoreOm:gratis*(p||0)};
}
function righe(){
  return Object.keys(state.righe).map(function(k){ return state.righe[k]; })
    .filter(function(r){ return PER_CODICE[r.codice]; })
    .sort(function(x,y){ return ordSett(x.sett)-ordSett(y.sett) || PER_CODICE[x.codice].categoria.localeCompare(PER_CODICE[y.codice].categoria) || x.codice.localeCompare(y.codice); });
}
function totali(lista){
  return (lista||righe()).reduce(function(t,r){ var c=calcola(r); t.n++; if(!c.a.accessorio){ t.cont+=c.cont; t.contOm+=c.om; } t.piante+=c.piante; t.pezzi+=c.pezzi; t.pianteOm+=c.pianteOm; t.pezziOm+=c.pezziOm; t.valore+=c.valore; t.valoreOm+=c.valoreOm; if(c.prezzo==null && r.qta) t.nd++; return t; },
    {n:0,cont:0,contOm:0,piante:0,pezzi:0,pianteOm:0,pezziOm:0,valore:0,valoreOm:0,nd:0});
}
function riassuntoOmaggi(t){
  var p=[];
  if(t.contOm) p.push(conta(t.contOm,'contenitore','contenitori')+' ('+intero(t.pianteOm)+' piante)');
  if(t.pezziOm) p.push(conta(t.pezziOm,'vasetto','vasetti'));
  return p.length?p.join(' + ')+(t.valoreOm?' · valore '+euro(t.valoreOm):''):'';
}
function conta(n,uno,tanti){ return intero(n)+' '+(n===1?uno:tanti); }
function etichettaFormato(a,f){ return a.accessorio?'pz':nomeFormato(f); }
function vasoFuori(f,sett){ return f===8 && !!sett && !vasoStagione(sett); }

function togli(k){ delete state.righe[k]; salva(); barra(); settimane(); }
/* sposta contenitori tra pagamento e omaggio; la riga sparisce solo se restano entrambi a zero */
function omaggio(k, azione){
  var r=state.righe[k]; if(!r) return;
  var om=r.omaggio||0;
  if(azione==='aggiungi') om=Math.min(9999,om+1);
  else if(azione==='converti' && r.qta>0){ r.qta--; om++; }
  else if(azione==='paga' && om>0){ om--; r.qta++; }
  else if(azione==='togli' && om>0) om--;
  r.omaggio=om;
  if(!r.qta && !om) delete state.righe[k];
  salva(); barra(); settimane();
}
function imposta(codice, sett, qta, formato){
  var a=PER_CODICE[codice], k=codice+'|'+sett, r=state.righe[k];
  qta=Math.min(9999,Math.max(0,Math.floor(num(qta))));
  if(!qta && !(r&&r.omaggio)) delete state.righe[k];
  else if(r){ r.qta=qta; if(formato) r.formato=formato; }
  else state.righe[k]={codice:codice, sett:sett, qta:qta, formato:formato||a.formati[0]};
  salva(); barra(); settimane();
}

/* ---------- testata, categorie, settimane ---------- */
function barra(){
  var t=totali();
  $('#bCont').textContent=intero(t.cont); $('#bPiante').textContent=intero(t.piante);
  $('#bVal').textContent=euro(t.valore); $('#bRighe').textContent=t.n;
}
function settimane(){
  var el=$('#settimane'), sx=el.scrollLeft, conta={};
  righe().forEach(function(r){ conta[r.sett]=(conta[r.sett]||0)+1; });
  el.innerHTML=SETTIMANE.map(function(s){
    return '<button class="sett'+(s.consigliata?' consigliata':'')+'" role="option" aria-selected="'+(s.key===state.settimana)+'" data-sett="'+s.key+'" title="Settimana '+s.key+(s.consigliata?' (consigliata)':'')+'"><b>'+s.key+'</b><small>'+esc(s.mese)+'</small>'+(conta[s.key]?'<i>'+conta[s.key]+'</i>':'')+'</button>';
  }).join('');
  el.scrollLeft=sx;
  var box=el.closest('.settimane-box'); box.classList.toggle('da-scegliere',!state.settimana);
  $('.etichetta',box).textContent=state.settimana?'Consegna':'Scegli la settimana';
}
function chiediSettimana(){
  var box=$('#settimane').closest('.settimane-box'); box.classList.remove('lampeggia'); void box.offsetWidth; box.classList.add('lampeggia');
  toast('Prima scegli la settimana di consegna, in alto');
}
function categorie(){
  var voci=[{nome:'tutte',label:'Tutto il catalogo',n:CAT.articoli.length}].concat(CAT.categorie.map(function(c){ return {nome:c.nome,label:c.nome,n:c.n}; }));
  $('#categorie').innerHTML=voci.map(function(v){ return '<button data-cat="'+esc(v.nome)+'" aria-current="'+(state.cat===v.nome)+'"><span>'+esc(v.label)+'</span><small>'+v.n+'</small></button>'; }).join('');
}
function testataCliente(){
  var c=state.cliente;
  $('#nomeCliente').textContent=c.nome||'Scegli…';
  $('#btnCliente').classList.toggle('scelto',!!c.nome);
  $('#btnOrdiniCliente').hidden=!c.nome;
}
function altezzaTestata(){ document.documentElement.style.setProperty('--testata',$('.testata').offsetHeight+'px'); }

/* ---------- prodotti ---------- */
var ICONA_VASO='<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 12h32v7H8zM11 19h26l-4 21H15z"/></svg>';
var ICONA_FIORE='<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="18" r="4"/><path d="M24 14c-3-9 8-9 4 0 8-5 11 5 2 5 8 4 0 12-5 3-1 10-12 6-4-2-10 1-8-10 1-6-6-8 5-11 2 0zM24 28v14M24 38c-8 0-10-6-10-6s9-2 10 6z"/></svg>';
var coda=[], ultimoGruppo=null;
function disegnaAltri(n){
  var el=$('#prodotti'), parte=coda.splice(0,n), i=0;
  while(i<parte.length){
    var k=parte[i].g, blocco=[];
    while(i<parte.length && parte[i].g===k) blocco.push(scheda(parte[i++].a));
    if(k!==ultimoGruppo){ el.insertAdjacentHTML('beforeend','<section class="serie"><h2>'+esc(k)+' <small>'+parte[i-1].tot+'</small></h2><div class="griglia"></div></section>'); ultimoGruppo=k; }
    el.lastElementChild.querySelector('.griglia').insertAdjacentHTML('beforeend',blocco.join(''));
  }
}
function riempi(){ var s=$('#fondo'); while(coda.length && s.getBoundingClientRect().top<window.innerHeight+1200) disegnaAltri(24); }
function filtrati(){
  var parole=piano(state.q).split(/\s+/).filter(Boolean);
  return CAT.articoli.filter(function(a){
    if(parole.length){ var t=piano(a.codice+' '+a.nome+' '+a.serieList.join(' ')+' '+a.categoria); if(!parole.every(function(p){ return t.indexOf(p)>=0; })) return false; }
    else { if(state.cat!=='tutte' && a.categoria!==state.cat) return false; if(state.serie && a.serie!==state.serie) return false; }
    if(state.fNovita && !a.novita) return false;
    if(state.fOrdine && !state.righe[a.codice+'|'+state.settimana]) return false;
    return true;
  });
}
function parziale(a){
  var r=state.righe[a.codice+'|'+state.settimana]; if(!r) return '';
  var c=calcola(r);
  return intero(c.piante||c.pezzi)+(a.accessorio?' pz':' piante')+(c.prezzo!=null?' · '+euro(c.valore):'')+(c.om?' · '+c.om+' in omaggio':'');
}
function prezzoHtml(a,formato){
  var r=state.righe[a.codice+'|'+state.settimana], c=r?calcola(r):null, b=prezzoBase(a,formato);
  var v=c?c.prezzo:b.v, da=c?c.da:b.da;
  if(v==null) return vasoFuori(r?r.formato:formato,state.settimana)?'Vaso 12: solo settimane 5–8 e 12–24':'Prezzo da definire';
  return '<b>'+unit(v)+'</b> / '+(a.accessorio?'pezzo':'pianta')+(da==='manuale'?'<span class="riservato">'+NOMI_FONTE[da]+'</span>':da==='listino'?'<span class="fonte">listino</span>':'');
}
function scheda(a){
  var r=state.righe[a.codice+'|'+state.settimana], f=r?r.formato:a.formati[0], no=a.esaurito;
  var formati=a.formati.length>1
    ? '<div class="formati" role="group" aria-label="Formato">'+a.formati.map(function(x){ return '<button data-formato="'+x+'" aria-pressed="'+(x===f)+'"'+(vasoFuori(x,state.settimana)?' disabled title="Solo settimane 5–8 e 12–24"':'')+'>'+etichettaFormato(a,x)+'</button>'; }).join('')+'</div>'
    : '<div class="formati"><span class="formato-solo">'+(a.accessorio?'a pezzo':etichettaFormato(a,f))+'</span></div>';
  return '<article class="prod'+(r?' dentro':'')+(no?' esaurito':'')+'" data-code="'+a.codice+'">'+
    '<button class="foto" data-zoom aria-label="Ingrandisci foto '+esc(a.nome)+'">'+
      (a.foto?'<img loading="lazy" decoding="async" width="480" height="360" src="'+esc(a.foto)+'" alt="">':'<span class="vuota">'+(a.accessorio?ICONA_VASO:ICONA_FIORE)+'<em>'+(a.accessorio?'Vaso':'Foto in arrivo')+'</em></span>')+
      (a.foto&&a.fotoInd?'<span class="ind">'+(a.accessorio?'Vaso di serie':'Foto indicativa')+'</span>':'')+
      (no?'<span class="tag no">Esaurito</span>':a.novita?'<span class="tag">Novità</span>':a.importato?'<span class="tag imp">Import</span>':'')+
      '<span class="cod">'+a.codice+'</span></button>'+
    '<div class="info"><div><div class="nome">'+esc(a.nome)+'</div><div class="meta"><span class="solo-elenco">'+a.codice+' · </span>'+esc(a.accessorio?a.serieList.join(', '):(a.serie||a.categoria))+(a.novita?'<span class="solo-elenco"> · Novità</span>':'')+'</div><div class="prezzo">'+prezzoHtml(a,f)+'</div></div>'+
    '<div class="comandi">'+formati+
      '<div class="passo"><button data-passo="-1" aria-label="Togli uno"'+(no?' disabled':'')+'>−</button><input type="number" min="0" inputmode="numeric" placeholder="0" value="'+(r?r.qta:'')+'" aria-label="Contenitori di '+esc(a.nome)+'"'+(no?' disabled':'')+'><button data-passo="1" aria-label="Aggiungi uno"'+(no?' disabled':'')+'>+</button></div>'+
      '<div class="parziale">'+parziale(a)+'</div></div></div></article>';
}
function aggiornaScheda(card){
  var a=PER_CODICE[card.dataset.code], r=state.righe[a.codice+'|'+state.settimana];
  card.classList.toggle('dentro',!!r);
  var q=$('.passo input',card); if(document.activeElement!==q) q.value=r?r.qta:'';
  $$('[data-formato]',card).forEach(function(b){ b.setAttribute('aria-pressed', String(+b.dataset.formato===(r?r.formato:+(card.dataset.formato||a.formati[0])))); });
  $('.parziale',card).textContent=parziale(a);
  $('.prezzo',card).innerHTML=prezzoHtml(a, r?r.formato:+(card.dataset.formato||a.formati[0]));
}
function prodotti(){
  var lista=filtrati(), el=$('#prodotti');
  $('#titolo').textContent=state.q.trim()?'Risultati per “'+state.q.trim()+'”':state.cat==='tutte'?'Tutto il catalogo':state.cat;
  $('#sottoconto').textContent=conta(lista.length,'articolo','articoli')+(state.settimana?' · consegna settimana '+state.settimana:' · scegli la settimana di consegna')+(state.q.trim()?' · ricerca in tutto il catalogo':'');
  var serie=[];
  if(state.cat!=='tutte' && !state.q.trim()) CAT.articoli.forEach(function(a){ if(a.categoria===state.cat && a.serie && serie.indexOf(a.serie)<0) serie.push(a.serie); });
  $('#serieChips').innerHTML=serie.length>1?['']. concat(serie).map(function(s){ return '<button class="chip" data-serie="'+esc(s)+'" aria-pressed="'+(state.serie===s)+'">'+esc(s||'Tutte le serie')+'</button>'; }).join(''):'';
  el.className=state.vista==='elenco'?'elenco':'';
  coda=[];
  if(!lista.length){ el.innerHTML='<div class="vuoto">'+(state.fOrdine?(state.settimana?'Nessun articolo ordinato per la settimana '+esc(state.settimana)+'.':'Scegli la settimana di consegna.'):'Nessun articolo trovato.')+'</div>'; return; }
  var gruppi=new Map();
  lista.forEach(function(a){ var k=state.cat==='tutte'||state.q.trim()?a.categoria+(a.serie&&a.serie!==a.categoria?' · '+a.serie:''):(a.serie||(a.accessorio?'Vasetti identificativi':'Altre varietà')); if(!gruppi.has(k)) gruppi.set(k,[]); gruppi.get(k).push(a); });
  el.innerHTML=''; ultimoGruppo=null; coda=[];
  gruppi.forEach(function(arr,k){ arr.forEach(function(a){ coda.push({g:k,a:a,tot:arr.length}); }); });
  disegnaAltri(24); riempi();
}
function vista(){
  $('#vGriglia').setAttribute('aria-pressed',String(state.vista!=='elenco'));
  $('#vElenco').setAttribute('aria-pressed',String(state.vista==='elenco'));
  $('#fNovita').setAttribute('aria-pressed',String(state.fNovita));
  $('#fOrdine').setAttribute('aria-pressed',String(state.fOrdine));
}

/* ---------- clienti e dati riservati ---------- */
function listaClienti(){
  var q=$('#cercaCliente').value.trim(), k=piano(q);
  var l=riservato.clienti.filter(function(c){ return !k || piano(c.nome+' '+c.codice).indexOf(k)>=0; })
    .sort(function(a,b){ return a.nome.localeCompare(b.nome,'it'); });
  var h=l.map(function(c){ return '<button data-codice="'+esc(c.codice)+'" data-nome="'+esc(c.nome)+'"><span class="c">'+esc(codiceVero(c.codice)||'nuovo')+'</span><span class="n">'+esc(c.nome)+'</span></button>'; }).join('');
  if(q) h+='<button data-codice="" data-nome="'+esc(q)+'"><span class="c">nuovo</span><span class="n">Usa “'+esc(q)+'”</span></button>';
  if(state.cliente.nome) h+='<button data-codice="" data-nome=""><span class="c">✕</span><span>Nessun cliente</span></button>';
  $('#listaClienti').innerHTML=h||'<div class="vuoto">Nessun cliente trovato: scrivi il nome qui sopra per usarlo comunque.</div>';
}
function scegliCliente(codice,nome){
  if(nome!==state.cliente.nome || codice!==state.cliente.codice){
    var n=0; righe().forEach(function(r){ if(r.prezzoManuale!=null){ delete r.prezzoManuale; n++; } });
    var prima=state.cliente.nome, om=righe().some(function(r){ return r.omaggio; });
    state.cliente={codice:codice,nome:nome,destinatario:'',referente:'',telefono:''}; state.mancanti=[];
    var avvisi=[]; if(n) avvisi.push('i prezzi modificati a mano sono stati azzerati'); if(prima&&om) avvisi.push('controlla gli omaggi');
    if(avvisi.length) toast('Cliente cambiato: '+avvisi.join(', '));
  }
  salva(); testataCliente(); barra(); prodotti();
}

/* ---------- ordine ---------- */
var tab='ordine', ripetiAperto=null;
function apriOrdine(t){ preparaDocumenti().catch(function(){}); ripetiAperto=null; tab=t||'ordine'; ordine(); var d=$('#dlgOrdine'); if(!d.open) d.showModal(); }
/* ---------- carrello a tutto schermo: settimana > categoria e serie > righe ---------- */
function gruppiSerie(arr){
  var m=new Map();
  arr.forEach(function(r){ var a=PER_CODICE[r.codice], k=a.categoria+'\u0001'+(a.accessorio?'':a.serie); if(!m.has(k)) m.set(k,{cat:a.categoria, serie:a.accessorio?'':a.serie, acc:a.accessorio, righe:[]}); m.get(k).righe.push(r); });
  return Array.from(m.values());
}
function quantiTesto(t){ var p=[]; if(t.cont) p.push(conta(t.cont,'contenitore','contenitori')); if(t.piante) p.push(intero(t.piante)+' piante'); if(t.pezzi) p.push(conta(t.pezzi,'vasetto','vasetti')); return p.join(' · '); }
function rigaCarrello(r){
  var x=calcola(r), a=x.a, k=r.codice+'|'+r.sett, uno=a.accessorio?'pezzo':'contenitore', aperto=ripetiAperto===k;
  return '<div class="riga" data-k="'+esc(k)+'">'+
    (a.foto?'<img src="'+esc(a.foto)+'" alt="">':'<span class="mini"></span>')+
    '<div class="r-art"><div class="nome">'+esc(a.nome)+'</div><div class="meta">'+a.codice+(a.accessorio?' · Vasetto':'')+'</div></div>'+
    '<div class="r-formato">'+(a.formati.length>1?'<select data-campo="formato" aria-label="Formato">'+a.formati.map(function(f){ return '<option value="'+f+'"'+(f===r.formato?' selected':'')+(vasoFuori(f,r.sett)&&f!==r.formato?' disabled':'')+'>'+nomeFormato(f)+'</option>'; }).join('')+'</select>':'<span>'+etichettaFormato(a,r.formato)+'</span>')+'</div>'+
    '<div class="r-qta"><div class="passo"><button data-d="-1" aria-label="Togli uno a pagamento">−</button><input data-campo="qta" type="number" min="0" inputmode="numeric" value="'+r.qta+'" aria-label="Quantità a pagamento"><button data-d="1" aria-label="Aggiungi uno a pagamento">+</button></div></div>'+
    '<div class="r-piante"><b>'+intero(x.piante||x.pezzi)+'</b> <small>'+(a.accessorio?'pz':'piante')+'</small></div>'+
    '<div class="r-prezzo"><label class="campo-prezzo'+(x.da==='manuale'?' modificato':'')+'">€<input class="pz" data-campo="prezzo" inputmode="decimal" value="'+(x.prezzo==null?'':String(x.prezzo).replace('.',','))+'" aria-label="Prezzo unitario di '+esc(a.nome)+'"></label><small>'+(x.prezzo==null&&vasoFuori(r.formato,r.sett)?'vaso solo sett. 5–8 e 12–24':NOMI_FONTE[x.da])+(x.da==='manuale'?' · <button class="link" data-ripristina>Ripristina</button>':'')+'</small></div>'+
    '<div class="val">'+(x.prezzo==null&&r.qta?'—':euro(x.valore))+'</div>'+
    '<button class="x" data-elimina aria-label="Rimuovi '+esc(a.nome)+'">✕</button>'+
    '<div class="r-azioni"><button class="mini-btn dono" data-om="aggiungi">+ 1 omaggio</button><button class="mini-btn" data-om="converti"'+(r.qta?'':' disabled')+'>Converti 1 in omaggio</button><button class="mini-btn" data-ripeti aria-expanded="'+aperto+'">⧉ Ripeti in altre settimane</button></div>'+
    (aperto?'<div class="r-sotto ripeti"><span class="meta">Tocca le settimane in cui copiare questa riga (quantità, omaggi, formato e prezzo):</span>'+SETTIMANE.filter(function(s){ return s.key!==r.sett; }).map(function(s){ var c=state.righe[r.codice+'|'+s.key]; return '<button class="sett-copia" data-copia="'+s.key+'"'+(c?' disabled title="Già nell’ordine"':'')+'>'+(c?'✓ ':'')+s.key+'<small>'+esc(s.mese)+'</small></button>'; }).join('')+'</div>':'')+
    (x.om?'<div class="r-sotto omaggio"><b>Omaggio: '+conta(x.om,uno,a.accessorio?'pezzi':'contenitori')+(a.accessorio?'':' · '+intero(x.pianteOm)+' piante')+'</b><button class="mini-btn" data-om="paga">Riporta 1 a pagamento</button><button class="mini-btn" data-om="togli">Togli 1</button></div>':'')+
    '</div>';
}
function settimanaCarrello(arr,sett){
  var t=totali(arr), passata=!futura(sett), p=sett.split('/').map(Number);
  var altre=SETTIMANE.filter(function(s){ return s.key!==sett; });
  var h='<section class="gruppo'+(passata?' passata':'')+'" data-settimana="'+esc(sett)+'" id="sett-'+sett.replace('/','-')+'">'+
    '<header class="g-testa"><div><h3>Settimana '+esc(sett)+'</h3><span>consegna dal '+lunedi(p[0],p[1]).toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})+(passata?' — già passata':'')+'</span></div>'+
    '<div class="g-tot"><b>'+euro(t.valore)+'</b><span>'+quantiTesto(t)+'</span></div></header>'+
    '<div class="g-azioni"><label>Tutta la settimana in <select data-dest aria-label="Settimana di destinazione">'+altre.map(function(s){ return '<option value="'+s.key+'"'+(passata&&s.key===state.settimana?' selected':'')+'>'+s.key+' · '+esc(s.mese)+'</option>'; }).join('')+'</select></label>'+
    '<button class="mini-btn" data-w="copia">Copia</button><button class="mini-btn" data-w="sposta">Sposta</button>'+
    '<button class="mini-btn piu" data-w="aggiungi"'+(passata?' hidden':'')+'>+ Aggiungi piante</button></div>'+
    '<div class="g-colonne" aria-hidden="true"><span></span><span>Articolo</span><span>Formato</span><span>Quantità</span><span>Totale</span><span>Prezzo unitario</span><span>Importo</span><span></span></div>';
  gruppiSerie(arr).forEach(function(g){
    var s=totali(g.righe), prezzi=g.righe.map(function(r){ return calcola(r).prezzo; }), uguale=prezzi.every(function(v){ return v===prezzi[0]; });
    h+='<div class="g-serie" data-cat="'+esc(g.cat)+'" data-serie="'+esc(g.serie)+'"><div class="g-nome"><b>'+esc(g.serie||g.cat)+'</b>'+(g.serie?'<small>'+esc(g.cat)+'</small>':'')+'</div>'+
      '<span class="g-sub">'+quantiTesto(s)+' · <b>'+euro(s.valore)+'</b></span>'+
      (g.acc?'':'<span class="g-prezzo"><label>Prezzo per serie € <input data-prezzo-serie inputmode="decimal" placeholder="'+(uguale&&prezzos(prezzi[0])||'vari')+'" aria-label="Prezzo unico per la serie '+esc(g.serie||g.cat)+'"></label><button class="mini-btn" data-w="serie">Applica</button></span>')+
      '</div>'+g.righe.map(rigaCarrello).join('');
  });
  return h+mancantiHtml(sett)+'</section>';
}
function prezzos(v){ return v==null?'':String(v).replace('.',','); }
function ordine(){
  $('#tabOrdine').setAttribute('aria-pressed',String(tab==='ordine'));
  $('#tabStorico').setAttribute('aria-pressed',String(tab==='storico'));
  var corpo=$('#ordineCorpo'), piede=$('#ordinePiede'), sx=corpo.scrollTop;
  if(tab==='storico'){
    piede.innerHTML='';
    corpo.innerHTML='<div class="carrello-in">'+(state.storico.length?state.storico.map(function(o,i){ return '<div class="storico"><div><b>'+esc(o.cliente.nome)+'</b><small>'+new Date(o.data).toLocaleString('it-IT',{dateStyle:'medium',timeStyle:'short'})+' · '+conta(o.tot.n,'riga','righe')+' · '+euro(o.tot.valore)+'</small>'+OrdiniRedFox.etichetta(o)+'</div><span class="st-azioni"><button class="btn chiaro" data-riapri="'+i+'">Riapri</button><button class="btn rosso" data-elimina-inviato="'+i+'">Elimina</button></span></div>'; }).join(''):'<div class="vuoto">Qui trovi gli ordini conclusi (salvati su questo dispositivo).</div>')+'</div>';
    return;
  }
  var l=righe(), c=state.cliente;
  var h='<div class="carrello-in"><div class="cliente-ordine"><div><span class="etichetta">Cliente</span><b>'+esc(c.nome||'Non ancora scelto')+'</b>'+(codiceVero(c.codice)?'<small>Cod. '+esc(c.codice)+'</small>':'')+'</div><button class="btn chiaro" data-az="cliente">'+(c.nome?'Cambia':'Scegli')+'</button></div><div id="stato"></div>';
  if(!l.length && !(state.mancanti||[]).length){ corpo.innerHTML=h+'<div class="vuoto">L’ordine è vuoto.<br>Scegli la settimana e aggiungi i contenitori dal catalogo.<br><br><button class="btn primario" data-chiudi>Vai al catalogo</button>'+(c.nome?' <button class="btn chiaro" data-az="vecchi">Duplica un ordine vecchio</button>':'')+'</div></div>'; piede.innerHTML=''; return; }
  var per={}; l.forEach(function(r){ (per[r.sett]=per[r.sett]||[]).push(r); }); (state.mancanti||[]).forEach(function(m){ per[m.sett]=per[m.sett]||[]; });
  var gruppi=new Map(); Object.keys(per).sort(function(a,b){ return ordSett(a)-ordSett(b); }).forEach(function(k){ gruppi.set(k,per[k]); });
  h+='<nav class="salti" aria-label="Settimane dell’ordine">';
  gruppi.forEach(function(arr,sett){ var t=totali(arr); h+='<button data-vai="sett-'+sett.replace('/','-')+'"'+(futura(sett)?'':' class="passata"')+'><b>'+esc(sett)+'</b><span>'+(t.piante?intero(t.piante)+' piante':conta(t.pezzi,'vasetto','vasetti'))+'</span><em>'+euro(t.valore)+'</em></button>'; });
  h+='</nav>';
  gruppi.forEach(function(arr,sett){ h+=settimanaCarrello(arr,sett); });
  h+='<h4 class="c-titolo">Dati per la consegna</h4><div class="campi">'+
    '<label class="tutto">Destinatario (se diverso)<input data-c="destinatario" value="'+esc(c.destinatario||'')+'"></label>'+
    '<label>Persona di riferimento<input data-c="referente" value="'+esc(c.referente||'')+'"></label>'+
    '<label>Cellulare per la consegna<input data-c="telefono" type="tel" value="'+esc(c.telefono||'')+'"></label>'+
    '<label class="tutto">Note<textarea id="note" rows="2" placeholder="Consegna, omaggi, richieste…">'+esc(state.note)+'</textarea></label>'+
    '</div></div>';
  corpo.innerHTML=h; corpo.scrollTop=sx;
  var t=totali(l);
  piede.innerHTML='<div class="carrello-piede"><div class="p-tot"><span class="grande">'+euro(t.valore)+'</span><span>'+conta(gruppi.size,'settimana','settimane')+' · '+quantiTesto(t)+'</span>'+(riassuntoOmaggi(t)?'<span class="dono-tot">Di cui in omaggio: '+riassuntoOmaggi(t)+'</span>':'')+'<small>Esclusi brevetti, supplementi, trasporto e IVA.'+(t.nd?' Alcuni articoli non hanno ancora un prezzo.':'')+'</small></div>'+
    '<div class="p-bottoni"><button class="btn chiaro" data-chiudi>‹ Torna al catalogo</button><button class="btn rosso" data-az="svuota">Svuota ordine</button><button class="btn primario" data-az="riepilogo">Procedi con l’ordine →</button></div></div>';
}
/* ---------- piante dell'anno scorso che non ci sono più ---------- */
function mancantiHtml(sett){
  var l=(state.mancanti||[]).filter(function(m){ return m.sett===sett; });
  if(!l.length) return '';
  var n=l.reduce(function(t,m){ return t+m.qta; },0);
  return '<div class="mancanti"><p><b>Mancano '+conta(n,'contenitore','contenitori')+'</b> rispetto all’anno scorso</p>'+l.map(function(m){
    return '<div class="manca" data-id="'+esc(m.id)+'"><div><s>'+esc(m.nome)+'</s><small>'+m.qta+(m.formato>1?' × '+nomeFormato(m.formato):' pz')+' · non c’è più</small></div>'+
      '<button class="btn primario" data-sostituisci>Sostituisci</button><button class="btn chiaro" data-ignora>Ignora</button></div>';
  }).join('')+'</div>';
}
var daSostituire=null;
/* prima le piante che somigliano per serie e colore */
function parole(s){ var ab={eleg:'elegance',sweet:'sweetunie',gaill:'gaillardia'}; return piano(s).split(/[^a-z0-9]+/).filter(function(w){ return w.length>2; }).map(function(w){ return ab[w]||w; }); }
function listaSostituti(){
  var q=parole($('#cercaSost').value), simili=parole(daSostituire.nome);
  var l=CAT.articoli.filter(function(a){ if(a.accessorio||a.esaurito) return false; var t=piano(a.codice+' '+a.nome+' '+a.serie+' '+a.categoria); return piano($('#cercaSost').value).split(/\s+/).every(function(p){ return t.indexOf(p)>=0; }); })
    .map(function(a){ var se=parole(a.serie+' '+a.categoria), no=parole(a.nome); return {a:a, p:simili.reduce(function(t,w){ return t+(se.indexOf(w)>=0?3:no.indexOf(w)>=0?1:0); },0)}; })
    .sort(function(x,y){ return y.p-x.p || x.a.nome.localeCompare(y.a.nome); }).slice(0,40);
  $('#listaSost').innerHTML=l.map(function(x){ var a=x.a; return '<button data-scelta="'+a.codice+'">'+(a.foto?'<img loading="lazy" src="'+esc(a.foto)+'" alt="">':'<span class="mini"></span>')+'<span><b>'+esc(a.nome)+'</b><small>'+esc(a.serie||a.categoria)+' · '+a.codice+'</small></span></button>'; }).join('')||'<div class="vuoto">Nessuna pianta trovata.</div>';
}
function apriSostituto(id){
  daSostituire=(state.mancanti||[]).filter(function(x){ return x.id===id; })[0]; if(!daSostituire) return;
  $('#sostTitolo').textContent='Al posto di '+daSostituire.nome; $('#cercaSost').value=''; listaSostituti(); $('#dlgSost').showModal(); $('#listaSost').scrollTop=0;
}
function sostituisci(codice){
  var m=daSostituire, a=PER_CODICE[codice]; if(!m||!a) return;
  var k=codice+'|'+m.sett, r=state.righe[k], f=r?r.formato:(a.formati.indexOf(m.formato)>=0?m.formato:a.formati.slice().sort(function(x,y){ return Math.abs(x-m.formato)-Math.abs(y-m.formato); })[0]);
  var q=Math.max(1,Math.round(m.qta*m.formato/f));
  state.mancanti=state.mancanti.filter(function(x){ return x.id!==m.id; });
  imposta(codice,m.sett,(r?r.qta:0)+q,f); $('#dlgSost').close(); ordine(); toast('Aggiunta '+a.nome+': '+q+' × '+f+' nella settimana '+m.sett);
}

/* azioni su un'intera settimana o su una serie */
function settimanaIntera(da,a,sposta){
  var fatte=0, saltate=0;
  righe().filter(function(r){ return r.sett===da; }).forEach(function(r){
    var k=r.codice+'|'+a, gia=state.righe[k];
    if(gia && (!sposta || gia.formato!==r.formato)){ saltate++; return; }   /* mai sovrascrivere né sommare formati diversi */
    if(!sposta) state.righe[k]=Object.assign({},r,{sett:a});
    else { delete state.righe[r.codice+'|'+da]; if(gia){ gia.qta+=r.qta; gia.omaggio=(gia.omaggio||0)+(r.omaggio||0); } else { r.sett=a; state.righe[k]=r; } }
    fatte++;
  });
  if(sposta) (state.mancanti||[]).forEach(function(m){ if(m.sett===da) m.sett=a; });
  salva(); barra(); settimane(); ordine();
  toast(conta(fatte,'riga','righe')+(sposta?(fatte===1?' spostata':' spostate'):(fatte===1?' copiata':' copiate'))+' nella '+a+(saltate?' · '+saltate+' già presenti, lasciate come sono':''));
}
function prezzoSerie(blocco){
  var sett=blocco.closest('[data-settimana]').dataset.settimana, v=$('[data-prezzo-serie]',blocco).value.replace(/[€\s]/g,'');
  if(!/^(\d+([.,]\d*)?|[.,]\d+)$/.test(v)){ toast('Scrivi il prezzo, per esempio 0,25'); return; }
  var n=0; righe().forEach(function(r){ var a=PER_CODICE[r.codice]; if(r.sett===sett && !a.accessorio && a.categoria===blocco.dataset.cat && a.serie===blocco.dataset.serie){ r.prezzoManuale=num(v); n++; } });
  salva(); barra(); ordine(); toast('Prezzo applicato a '+conta(n,'riga','righe')+' della settimana '+sett);
}
function copiaRiga(k, sett){
  var r=state.righe[k]; if(!r || state.righe[r.codice+'|'+sett]) return;
  state.righe[r.codice+'|'+sett]=Object.assign({},r,{sett:sett});
  salva(); barra(); settimane();
}

/* ---------- riepilogo (copia commissione) ---------- */
function info(){
  var c=state.cliente;
  return {stagione:CAT.stagione, agente:CAT.agente, data:new Date().toLocaleDateString('it-IT'), cliente:c.nome||'', codice:codiceVero(c.codice),
    destinatario:c.destinatario||'', referente:c.referente||'', telefono:c.telefono||'', note:(state.note||'').trim(),
    giorno:function(k){ var p=k.split('/').map(Number); return lunedi(p[0],p[1]).toLocaleDateString('it-IT',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}); }};
}
function modelloOrdine(){ return Commissione.modello(righe().map(function(r){ return {r:r, x:calcola(r)}; }), CAT.categorie.map(function(c){ return c.nome; })); }
function problemi(){
  var p=[];
  if(!state.cliente.nome) p.push('Scegli il cliente.');
  if(righe().some(function(r){ return !futura(r.sett); })) p.push('Ci sono righe su settimane già passate: spostale o rimuovile.');
  return p;
}
function apriRiepilogo(){
  if(!righe().length) return;
  var p=problemi();
  $('#riepilogoCorpo').innerHTML='<div id="stato">'+(p.length?'<div class="avviso err">'+p.map(esc).join('<br>')+'</div>':'')+'</div>'+Commissione.html(modelloOrdine(),info());
  var d=$('#dlgRiepilogo'); if(!d.open) d.showModal(); $('#riepilogoCorpo').scrollTop=0;
  preparaDocumenti().catch(function(){});
  compilaModulo().catch(function(){});
}
function stato(html,errore){ var s=$($('#dlgRiepilogo').open?'#riepilogoCorpo #stato':'#ordineCorpo #stato'); if(!s) return; s.innerHTML='<div class="avviso'+(errore?' err':'')+'">'+html+'</div>'; s.scrollIntoView({block:'nearest'}); }

/* ---------- esportazioni ---------- */
var CDN='https://cdn.jsdelivr.net/npm/', scripts={}, logoPdf=null, preparato=null;
function carica(url){
  if(!scripts[url]) scripts[url]=new Promise(function(ok,no){
    var s=document.createElement('script'); s.src=CDN+url;
    s.onload=ok; s.onerror=function(){ delete scripts[url]; s.remove(); no(new Error(url)); }; document.head.appendChild(s);
  });
  return scripts[url];
}
function caricaLogo(){
  return new Promise(function(ok){
    if(logoPdf) return ok();
    var i=new Image();
    i.onload=function(){ try{ var c=document.createElement('canvas'); c.width=753; c.height=132; var g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,753,132); g.drawImage(i,0,0,753,132); logoPdf=c.toDataURL('image/png'); }catch(e){ console.warn(e); } ok(); };
    i.onerror=function(){ ok(); }; i.src='img/logo-dummenorange.svg';
  });
}
function caricaXLSX(){ return carica('xlsx@0.18.5/dist/xlsx.full.min.js'); }
function caricaPDF(){ return carica('jspdf@2.5.1/dist/jspdf.umd.min.js').then(function(){ return carica('jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js'); }).then(caricaLogo); }
/* carica in anticipo ciò che serve per gli allegati; "preparato" resta true anche se qualcosa fallisce */
var tentativoFatto=false;
function preparaDocumenti(){
  if(!preparato) preparato=Promise.all([caricaXLSX(),caricaPDF()]).then(function(){ tentativoFatto=true; },function(e){ tentativoFatto=true; preparato=null; throw e; });
  return preparato;
}
function pronti(){ return !!(window.XLSX && window.jspdf && window.jspdf.jsPDF && window.jspdf.jsPDF.API.autoTable); }
/* regola di Saverio per tutti i file d'ordine: "BRG Agricoltura 10-12-2026" (nome breve del cliente e data) */
function nomeBreve(nome){
  var n=String(nome||'')
    .replace(/\b(Az\.?\s?Agr|Soc\.?\s?(Semp\.?\s?)?Agr(icola)?|S\.?r\.?l|s\.a\.s|s\.s|Unipersonale)(\.|(?![A-Za-zÀ-ÿ]))/gi,' ')
    .replace(/\s+/g,' ').trim();
  var taglio=n.match(/^(.*?) di (.+)$/);   /* "… di Cognome Nome": si toglie, se prima resta un nome che si riconosce */
  if(taglio && !/^(vivaio|vivai|azienda|piante|ist\b|ist\.)/i.test(taglio[1].indexOf(' ')<0?taglio[1]:'')) n=taglio[1];
  return n.replace(/[\\\/:*?"<>|]+/g,' ').replace(/\s+/g,' ').trim()||'Cliente';
}
function nomeFile(){ return nomeBreve(state.cliente.nome)+' '+new Date().toLocaleDateString('it-IT',{day:'2-digit',month:'2-digit',year:'numeric'}).replace(/\//g,'-'); }
function tabella(lista){
  var rows=[['SETT','CODICE','VARIETÀ','SERIE','CATEGORIA','FORMATO','Q.TÀ A PAGAMENTO','Q.TÀ OMAGGIO','PIANTE/PEZZI TOTALI','DI CUI OMAGGIO','€ UNITARIO','VALORE €','FONTE PREZZO']];
  lista.forEach(function(r){ var x=calcola(r); rows.push([r.sett,r.codice,x.a.nome,x.a.serie,x.a.categoria,x.a.accessorio?'pz':r.formato===8?'vaso 12':r.formato,r.qta,x.om,x.piante||x.pezzi,x.pianteOm||x.pezziOm,x.prezzo==null?'da definire':x.prezzo,Number(x.valore.toFixed(2)),FONTE_EXCEL[x.da]]); });
  return rows;
}
function intestazione(){
  var c=state.cliente;
  return [['ORDINE RED FOX — stagione '+CAT.stagione],['Agente',CAT.agente],['Data',new Date().toLocaleDateString('it-IT')],['Cliente',(codiceVero(c.codice)+' '+(c.nome||'')).trim()],['Destinatario',c.destinatario||''],['Riferimento',c.referente||''],['Telefono',c.telefono||''],['Note',state.note||'']];
}
function cartella(){
  var wb=XLSX.utils.book_new(), l=righe(), t=totali(l);
  var com=Commissione.excel(modelloOrdine(),info()), wc=XLSX.utils.aoa_to_sheet(com.righe);
  wc['!cols']=com.larghezze.map(function(w){ return {wch:w}; });
  XLSX.utils.book_append_sheet(wb,wc,'Commissione');
  var righeX=intestazione().concat([[]],tabella(l),[[],['','','','','','TOTALE CONTENITORI',t.cont-t.contOm,t.contOm,t.piante+t.pezzi,t.pianteOm+t.pezziOm,'',Number(t.valore.toFixed(2))],['Esclusi brevetti, supplementi, trasporto e IVA']]);
  var ws=XLSX.utils.aoa_to_sheet(righeX);
  ws['!cols']=[13,9,30,20,26,19,18,14,20,15,11,11,22].map(function(w){ return {wch:w}; });
  XLSX.utils.book_append_sheet(wb,ws,'Dettaglio');
  var per={}; l.forEach(function(r){ (per[r.sett]=per[r.sett]||[]).push(r); });
  Object.keys(per).sort(function(a,b){ return ordSett(a)-ordSett(b); }).forEach(function(s){
    var a=[['CODICE','VARIETÀ','SERIE','FORMATO','QUANTITÀ TOTALE','DI CUI OMAGGIO','PIANTE/PEZZI']];
    per[s].forEach(function(r){ var x=calcola(r); a.push([r.codice,x.a.nome,x.a.serie,x.a.accessorio?'pz':r.formato===8?'vaso 12':r.formato,x.cont,x.om,x.piante||x.pezzi]); });
    var w=XLSX.utils.aoa_to_sheet(a); w['!cols']=[9,30,20,9,17,15,13].map(function(n){ return {wch:n}; });
    XLSX.utils.book_append_sheet(wb,w,'Sett '+s.replace('/','-'));
  });
  return wb;
}
function testo(){
  var l=righe(), t=totali(l), c=state.cliente, s='NUOVO ORDINE RED FOX — stagione '+CAT.stagione+'\n\n';
  s+='Cliente: '+(codiceVero(c.codice)?c.codice+' — ':'')+(c.nome||'-')+'\n';
  if(c.destinatario) s+='Destinatario: '+c.destinatario+'\n';
  if(c.referente) s+='Riferimento: '+c.referente+'\n';
  if(c.telefono) s+='Telefono: '+c.telefono+'\n';
  var M=modelloOrdine();
  M.settimane.forEach(function(w){
    s+='\nSETTIMANA '+w.sett+' (dal '+info().giorno(w.sett)+')\n';
    w.righe.forEach(function(m){
      var q=function(n){ return m.acc?n+' pz':n+' x '+(m.formato===8?'8 vasi 12':m.formato)+' = '+(n*m.formato)+' piante'; };
      s+='• '+m.codice+' '+m.nome+(m.serie?' ('+m.serie+')':'')+' — ';
      if(m.q) s+=q(m.q)+(m.prezzo!=null?' @ '+unit(m.prezzo):'');
      if(m.om) s+=(m.q?' + ':'')+q(m.om)+' IN OMAGGIO';
      s+='\n';
    });
    s+='  Totale settimana: '+Commissione.quantita(w.tot)+' · '+euro(w.tot.valore)+'\n';
  });
  s+='\nTOTALE: '+t.n+' righe · '+t.cont+' contenitori · '+intero(t.piante)+' piante'+(t.pezzi?' · '+intero(t.pezzi)+' vasetti':'')+' · '+euro(t.valore)+' (esclusi brevetti, supplementi, trasporto e IVA)\n';
  if(riassuntoOmaggi(t)) s+='Di cui in omaggio: '+riassuntoOmaggi(t)+'\n';
  if(state.note) s+='\nNote: '+state.note+'\n';
  return s;
}
/* l'Excel è la copia commissione di Red Fox compilata; il file semplice resta solo come riserva */
var modelloBase=null, compilato=null;
function caricaModello(){
  if(!modelloBase) modelloBase=Promise.all([
    carica('jszip@3.10.1/dist/jszip.min.js'),
    fetch('modello-commissione.xlsx?v=64').then(function(r){ if(!r.ok) throw new Error('modello '+r.status); return r.arrayBuffer(); })
  ]).then(function(x){ return x[1]; }).catch(function(e){ modelloBase=null; throw e; });
  return modelloBase;
}
function anagraficaCliente(){ return (state.cliente.codice && riservato.clienti.filter(function(x){ return x.codice===state.cliente.codice; })[0])||{}; }
function datiModello(){
  var c=state.cliente, a=anagraficaCliente();
  var i=String(a.indirizzo||'').match(/^(.*?)(?:\s+(\d+\w?))?,\s*(\d{5})\s+(.*?)(?:\s*\((\w{2})\))?$/)||[];
  return {
    intestazione:{codice:/^NUOVO/.test(c.codice)?'':c.codice, nome:c.nome, destinatario:c.destinatario||'', referente:c.referente||a.referente||'', telefono:c.telefono||a.telefono||'',
      via:i[1]||a.indirizzo||'', numero:i[2]||'', cap:i[3]||'', citta:i[4]||'', prov:i[5]||'', piva:a.piva||'', cf:a.cf||'', sdi:a.sdi||'', email:a.email||'',
      note:(state.note||'').trim(), data:new Date().toLocaleDateString('it-IT'), agente:CAT.agente},
    righe:righe().map(function(r){ var x=calcola(r); return {codice:r.codice, sett:r.sett, qta:r.qta, om:x.om, formato:r.formato, prezzo:x.prezzo, accessorio:x.a.accessorio,
      scelta:x.a.formati.length>1, nome:x.a.nome, serie:x.a.serie, categoria:x.a.categoria, piante:x.piante||x.pezzi, valore:x.valore}; })
  };
}
function compilaModulo(){
  var dati=datiModello(), chiave=JSON.stringify(dati);
  if(compilato && compilato.chiave===chiave) return compilato.attesa;
  var voce={chiave:chiave, file:null, errore:false};
  voce.attesa=caricaModello().then(function(base){ return ModelloRedFox.compila(window.JSZip,base,dati); })
    .then(function(f){ voce.file=f; return f; },function(e){ voce.errore=true; if(compilato===voce) compilato=null; console.warn(e); throw e; });
  compilato=voce;
  return voce.attesa;
}
var TIPO_XLSX='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
function scarica(contenuto,nome,tipo){
  var a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([contenuto],{type:tipo})); a.download=nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(a.href); },10000);
}
function excel(){
  toast('Compilo la copia commissione…');
  compilaModulo().then(function(f){ scarica(f,nomeFile()+'.xlsx',TIPO_XLSX); },excelSemplice);
}
function excelSemplice(){
  toast('Modulo Red Fox non disponibile: scarico l’Excel semplice');
  if(!window.XLSX){ caricaXLSX().then(excelSemplice,scaricaCSV); return; }
  XLSX.writeFile(cartella(),nomeFile()+'.xlsx');
}
function scaricaCSV(){
  var csv=Commissione.excel(modelloOrdine(),info()).righe.map(function(r){ return r.map(function(c){ return '"'+String(c==null?'':c).replace(/"/g,'""')+'"'; }).join(';'); }).join('\r\n');
  var a=document.createElement('a'); a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv'})); a.download=nomeFile()+'.csv'; a.click();
  toast('Libreria Excel non raggiungibile: scaricato un file CSV');
}
function documentoPDF(){ return Commissione.pdf(modelloOrdine(),info(),logoPdf); }
function scaricaPDF(){
  if(!pronti()){ toast('Preparo il PDF…'); preparaDocumenti().then(scaricaPDF,function(){ stato('Non riesco a preparare il PDF: controlla la connessione, oppure usa “Stampa” e salva come PDF.',true); }); return; }
  documentoPDF().save(nomeFile()+'.pdf');
}
function stampa(){ $('#stampa').innerHTML=Commissione.html(modelloOrdine(),info()); window.print(); }
function controlla(){
  var p=problemi();
  if(p.length){ stato(p.map(esc).join('<br>'),true); return false; }
  return true;
}
function allega(form,nome,contenuto,file,tipo){
  var i=document.createElement('input'), dt=new DataTransfer();
  i.type='file'; i.name=nome; dt.items.add(new File([contenuto],file,{type:tipo})); i.files=dt.files; form.appendChild(i);
}
function invia(){
  if(!controlla()) return;
  if(!pronti() && !tentativoFatto){ stato('Sto preparando PDF ed Excel: tocca di nuovo “Invia” tra un istante.'); preparaDocumenti().catch(function(){}); return; }
  compilaModulo().catch(function(){});
  var modulo=compilato&&compilato.file;
  if(!modulo && compilato && !compilato.errore){ stato('Sto compilando la copia commissione: tocca di nuovo “Invia” tra un istante.'); return; }
  var t=totali(), c=state.cliente;
  var f=document.createElement('form');
  f.method='POST'; f.action='https://formsubmit.co/'+EMAIL_ORDINI; f.enctype='multipart/form-data'; f.target='_blank'; f.hidden=true;
  var campi={_subject:'Ordine Red Fox — '+c.nome+' — '+new Date().toLocaleDateString('it-IT'), _captcha:'false', _template:'table',
    Cliente:(codiceVero(c.codice)+' '+c.nome).trim(), Riepilogo:testo(), Righe:t.n, Contenitori:t.cont, Piante:t.piante, Omaggi:riassuntoOmaggi(t)||'nessuno', Valore:euro(t.valore)};
  Object.keys(campi).forEach(function(n){ var i=document.createElement('textarea'); i.name=n; i.value=campi[n]; f.appendChild(i); });
  var mancanti=[];
  try{ allega(f,'attachment',documentoPDF().output('arraybuffer'),nomeFile()+'.pdf','application/pdf'); }catch(e){ console.warn(e); mancanti.push('PDF'); }
  try{ allega(f,'attachment2',modulo||XLSX.write(cartella(),{bookType:'xlsx',type:'array'}),nomeFile()+'.xlsx',TIPO_XLSX); }catch(e){ console.warn(e); mancanti.push('Excel'); }
  document.body.appendChild(f); f.submit(); f.remove();
  stato('<b>Controlla la scheda di FormSubmit che si è aperta.</b> Il portale non può sapere da solo se l’email è partita.'+(mancanti.length?' <b>Attenzione: non allegato '+mancanti.join(' e ')+'</b>: scaricalo e mandalo a parte.':'')+'<br><button class="btn scuro" data-az="confermato">Sì, inviato: concludi l’ordine</button><button class="btn chiaro" data-az="mailto">Non è partito: usa la mia email</button>');
}
function eliminaInviato(i){
  var o=state.storico[i]; if(!o) return;
  if(!confirm('Eliminare da “Inviati” l’ordine di '+(o.cliente.nome||'cliente non scelto')+' del '+new Date(o.data).toLocaleString('it-IT',{dateStyle:'medium',timeStyle:'short'})+'?')) return;
  togliOrdine(o); ordine();
}
function togliOrdine(o){
  OrdiniRedFox.elimina(AG.id, o.id||impronta(o));
  state.storico.splice(state.storico.indexOf(o),1); salva(); sincronizza();
}
/* lo stesso ordine concluso di nuovo nello stesso giorno (riaperto per riscaricare un file) non crea una copia */
var impronta=OrdiniRedFox.impronta;
function sincronizza(){
  return OrdiniRedFox.sincronizza(AG.id, function(){ return state.storico; }, function(l){ state.storico=l; salva(); });
}
function aggiornaInviati(){ sincronizza().then(function(){ if($('#dlgOrdine').open && tab==='storico') ordine(); }); }
/* tutti gli ordini del cliente scelto */
var clienteOrdini=null, esitoSync='';
function disegnaOrdiniCliente(){
  var l=state.storico.filter(function(o){ return OrdiniRedFox.stessoCliente(o,clienteOrdini); });
  $('#cliOrdiniTitolo').textContent='Ordini di '+clienteOrdini.nome;
  var nome=function(c){ return PER_CODICE[c]?PER_CODICE[c].nome:c; };
  var h=OrdiniRedFox.elenco(l,nome)+OrdiniRedFox.stagione(precedenti[clienteOrdini.codice],nome);
  $('#cliOrdiniCorpo').innerHTML=OrdiniRedFox.nota(esitoSync)+(h||'<div class="vuoto">Nessun ordine per questo cliente.</div>');
}
/* ---------- duplica un ordine vecchio nell'ordine in corso ---------- */
/* stessa settimana della stagione nuova; solo se non è ancora passata */
function settimanaNuova(k){
  var p=k.split('/').map(Number), w=p[0], y=p[1], oggi=new Date();
  var libera=function(w,y){ var key=(w<10?'0':'')+w+'/'+y; return SETTIMANE.some(function(s){ return s.key===key; })?key:null; };
  /* il primo anno in cui quella settimana deve ancora arrivare */
  while(!futura((w<10?'0':'')+w+'/'+y)){
    if(oggi-lunedi(w,y)<35*864e5) return SETTIMANE[0].key;   /* è questa o appena passata: la prima disponibile */
    y+=1;
  }
  return libera(w,y)||SETTIMANE[0].key;
}
function aggiornaSettimane(){ settimane(); }
function duplica(cliente,vecchie){
  if(!SETTIMANE.length) return;
  var cambia=state.cliente.nome && (state.cliente.codice!==cliente.codice || state.cliente.nome!==cliente.nome);
  if(righe().length && cambia && !confirm('C’è un ordine in corso per '+state.cliente.nome+'. Sostituirlo con quello di '+cliente.nome+'?')) return;
  if(cambia || !state.cliente.nome){
    if(cambia){ state.righe={}; state.mancanti=[]; }
    state.cliente={codice:cliente.codice,nome:cliente.nome,destinatario:'',referente:'',telefono:''};
  }
  var prima=Object.assign({},state.righe), nuove={}, via={}, formati=[], spostate={}, gia=[];
  vecchie.forEach(function(v){
    var a=PER_CODICE[v.codice];
    if(!a || a.esaurito){
      /* una riga per pianta, anche se era in più settimane */
      var chi=v.nome||(a&&a.nome)||v.codice, m=via[chi]=via[chi]||{n:0, sett:[]}; m.n+=v.qta+(v.omaggio||0); if(m.sett.indexOf(v.sett)<0) m.sett.push(v.sett);
      var s=settimanaNuova(v.sett), id=chi+'|'+s+'|'+v.formato;
      state.mancanti=(state.mancanti||[]).filter(function(x){ return x.id!==id; });
      state.mancanti.push({id:id, nome:chi, sett:s, formato:v.formato, qta:v.qta+(v.omaggio||0)});
      return;
    }
    var sett=settimanaNuova(v.sett), formato=v.formato, qta=v.qta, omaggio=v.omaggio||0;
    if(a.accessorio) formato=1;
    else if(a.formati.indexOf(formato)<0){
      var nuovo=a.formati.slice().sort(function(x,y){ return Math.abs(x-v.formato)-Math.abs(y-v.formato); })[0];
      qta=v.qta?Math.max(1,Math.round(v.qta*v.formato/nuovo)):0; if(omaggio) omaggio=Math.max(1,Math.round(omaggio*v.formato/nuovo));
      formati.push(a.nome+': era '+v.qta+' x '+nomeFormato(v.formato)+', ora '+qta+' x '+nuovo); formato=nuovo;
    }
    var da=v.sett.split('/')[0], verso=sett.split('/')[0];
    if(+da!==+verso) spostate[v.sett+' → '+sett]=true;
    var k=a.codice+'|'+sett;
    if(prima[k]){ gia.push(a.nome+' (settimana '+sett+')'); return; }
    if(nuove[k]){ var n=nuove[k]; var piante=qta*formato; n.qta+=n.formato===formato?qta:Math.round(piante/n.formato); n.omaggio=(n.omaggio||0)+omaggio; return; }
    nuove[k]={codice:a.codice, sett:sett, qta:qta, formato:formato};
    if(omaggio) nuove[k].omaggio=omaggio;
    if(v.prezzoManuale!=null) nuove[k].prezzoManuale=v.prezzoManuale;
  });
  var mancano=Object.keys(via).sort().map(function(chi){ var m=via[chi]; return chi+' — '+conta(m.n,'contenitore','contenitori')+' (settiman'+(m.sett.length>1?'e ':'a ')+m.sett.sort(function(a,b){ return ordSett(a)-ordSett(b); }).join(', ')+')'; });
  Object.assign(state.righe,nuove);
  salva(); testataCliente(); barra(); aggiornaSettimane(); prodotti(); $('#dlgCliOrdini').close();
  esitoDuplica(Object.keys(nuove).length, mancano, formati, Object.keys(spostate), gia);
}
function esitoDuplica(quante, mancano, formati, spostate, gia){
  function blocco(titolo,l,classe){ return l.length?'<div class="avviso'+(classe||'')+'"><b>'+titolo+'</b><ul>'+l.map(function(x){ return '<li>'+esc(x)+'</li>'; }).join('')+'</ul></div>':''; }
  $('#duplicaCorpo').innerHTML='<p class="dup-fatto">'+(quante?'✓ '+conta(quante,'riga aggiunta','righe aggiunte')+' all’ordine':'Non è stata aggiunta nessuna riga')+'</p>'+
    blocco('Queste non ci sono più ('+mancano.length+'): le trovi sbarrate nell’ordine, nella loro settimana, con il tasto “Sostituisci”',mancano,' err')+
    blocco('Formato cambiato',formati)+blocco('Settimane spostate (quella di prima non è disponibile)',spostate)+blocco('Già nell’ordine, lasciate come sono',gia)+
    '<button class="btn primario" data-vai-ordine>Vai all’ordine</button>';
  $('#dlgDuplica').showModal();
}
function apriOrdiniCliente(cliente){
  clienteOrdini=cliente; esitoSync=''; disegnaOrdiniCliente();
  var d=$('#dlgCliOrdini'); if(!d.open) d.showModal();
  sincronizza().then(function(e){ esitoSync=e; if(d.open) disegnaOrdiniCliente(); });
}
function inviaAzienda(){
  if(!controlla()) return;
  var t=totali(), dati=datiModello();
  delete dati.intestazione.data;
  InvioRedFox.apri({agente:AG.id, oggetto:'Ordine '+nomeBreve(state.cliente.nome), nomeFile:nomeFile()+'.xlsx',
    cliente:state.cliente.nome, riassunto:quantiTesto(t)+' · '+euro(t.valore)+((state.mancanti||[]).length?' · attenzione: '+conta(state.mancanti.length,'pianta','piante')+' dell’anno scorso non sostituite':''), firma:JSON.stringify(dati),
    excel:compilaModulo, scarica:excel, concludi:function(){ archivia(true); }});
}
function archivia(inviato){
  var l=righe(); if(!l.length) return;
  state.storico.unshift({data:Date.now(), cliente:Object.assign({},state.cliente), note:state.note, tot:totali(l),
    righe:l.map(function(r){ var x=calcola(r); return Object.assign({},r,{prezzoManuale:x.prezzo==null?undefined:x.prezzo}); })});
  var nuovo=impronta(state.storico[0]);
  var primo=state.storico[0]; primo.id=nuovo; primo.inviato=inviato===true?Date.now():null; primo.daSalvare=true; primo.nuovo=true;
  state.storico=state.storico.filter(function(o,i){ if(!i) return true; if((o.id||impronta(o))!==nuovo) return true; if(o.inviato && !primo.inviato) primo.inviato=o.inviato; return false; }).slice(0,500);
  state.righe={}; state.settimana=''; state.mancanti=[]; state.note=''; state.cliente={codice:'',nome:'',destinatario:'',referente:'',telefono:''};
  salva(); testataCliente(); barra(); settimane(); prodotti(); $('#dlgRiepilogo').close(); tab='storico'; ordine(); toast('Ordine concluso: lo trovi in “Inviati”');
  aggiornaInviati();
  /* il riepilogo è chiuso: resta l’elenco degli inviati sotto la conferma */
}
function riapri(o){
  if(!o) return;
  if(righe().length && !confirm('L’ordine in corso verrà sostituito. Continuare?')) return;
  state.cliente=Object.assign({},o.cliente); state.note=o.note||''; state.righe={}; state.mancanti=[];
  o.righe.forEach(function(r){ if(PER_CODICE[r.codice]) state.righe[r.codice+'|'+r.sett]=Object.assign({},r); });
  salva(); testataCliente(); barra(); settimane(); prodotti(); tab='ordine'; ordine();
}

/* ---------- eventi ---------- */
function eventi(){
  $('#categorie').addEventListener('click',function(e){
    var b=e.target.closest('[data-cat]'); if(!b) return;
    state.cat=b.dataset.cat; state.serie=''; state.q=''; $('#cerca').value=''; salva(); categorie(); prodotti(); window.scrollTo({top:0});
    var s=$('#categorie [aria-current="true"]'); if(s && window.innerWidth<=900) $('#categorie').scrollLeft=s.offsetLeft-12;
  });
  $('#serieChips').addEventListener('click',function(e){ var b=e.target.closest('[data-serie]'); if(!b) return; state.serie=b.dataset.serie; salva(); var x=this.scrollLeft; prodotti(); this.scrollLeft=x; });
  $('#settimane').addEventListener('click',function(e){ var b=e.target.closest('[data-sett]'); if(!b) return; state.settimana=b.dataset.sett; salva(); settimane(); prodotti(); });
  var tm; $('#cerca').addEventListener('input',function(e){ clearTimeout(tm); tm=setTimeout(function(){ state.q=e.target.value; prodotti(); window.scrollTo({top:0}); },180); });
  $('#fNovita').addEventListener('click',function(){ state.fNovita=!state.fNovita; salva(); vista(); prodotti(); });
  $('#fOrdine').addEventListener('click',function(){ state.fOrdine=!state.fOrdine; salva(); vista(); prodotti(); });
  $('#vGriglia').addEventListener('click',function(){ state.vista='griglia'; salva(); vista(); prodotti(); });
  $('#vElenco').addEventListener('click',function(){ state.vista='elenco'; salva(); vista(); prodotti(); });

  var P=$('#prodotti');
  P.addEventListener('click',function(e){
    var card=e.target.closest('.prod'); if(!card) return;
    var a=PER_CODICE[card.dataset.code], r=state.righe[a.codice+'|'+state.settimana];
    if(e.target.closest('[data-zoom]')){ if(!a.foto) return; $('#fotoGrande').src=a.foto; $('#fotoGrande').alt=a.nome; $('#fotoDida').textContent=a.codice+' · '+a.nome+(a.serie?' · '+a.serie:''); $('#dlgFoto').showModal(); return; }
    var f=e.target.closest('button[data-formato]');
    if(f){ card.dataset.formato=f.dataset.formato; if(r) imposta(a.codice,state.settimana,r.qta,+f.dataset.formato); aggiornaScheda(card); return; }
    var p=e.target.closest('[data-passo]');
    if(p){ if(!state.settimana){ chiediSettimana(); return; } imposta(a.codice,state.settimana,(r?r.qta:0)+ +p.dataset.passo, +(card.dataset.formato||0)||null); aggiornaScheda(card); }
  });
  P.addEventListener('input',function(e){
    if(!e.target.matches('.passo input')) return;
    if(!state.settimana){ e.target.value=''; chiediSettimana(); return; }
    var card=e.target.closest('.prod'); imposta(card.dataset.code,state.settimana,e.target.value,+(card.dataset.formato||0)||null); aggiornaScheda(card);
  });

  $('#btnCliente').addEventListener('click',function(){ $('#cercaCliente').value=''; listaClienti(); $('#dlgCliente').showModal(); });
  $('#cercaCliente').addEventListener('input',listaClienti);
  $('#listaClienti').addEventListener('click',function(e){ var b=e.target.closest('[data-nome]'); if(!b) return; scegliCliente(b.dataset.codice,b.dataset.nome); $('#dlgCliente').close(); if($('#dlgOrdine').open) ordine(); if($('#dlgRiepilogo').open) apriRiepilogo(); });
  $('#btnOrdine').addEventListener('click',function(){ apriOrdine('ordine'); });
  $('#tabOrdine').addEventListener('click',function(){ tab='ordine'; ordine(); });
  $('#cercaSost').addEventListener('input',listaSostituti);
  $('#listaSost').addEventListener('click',function(e){ var b=e.target.closest('[data-scelta]'); if(b) sostituisci(b.dataset.scelta); });
  $('#dlgDuplica').addEventListener('click',function(e){ if(e.target.closest('[data-vai-ordine]')){ $('#dlgDuplica').close(); apriOrdine('ordine'); } });
  $('#tabStorico').addEventListener('click',function(){ tab='storico'; ordine(); aggiornaInviati(); });
  $('#btnOrdiniCliente').addEventListener('click',function(){ apriOrdiniCliente(state.cliente); });
  $('#dlgCliOrdini').addEventListener('click',function(e){
    var dup=e.target.closest('[data-duplica]');
    if(dup){
      var tutte=OrdiniRedFox.perSettimana(precedenti[clienteOrdini.codice]), q=dup.dataset.duplica;
      duplica(clienteOrdini,[].concat.apply([],tutte.filter(function(o){ return q==='tutta'||String(o.chiave)===q; }).map(function(o){ return o.righe; })));
      return;
    }
    var art=e.target.closest('.ordine-cliente'); if(!art) return;
    var o=state.storico.filter(function(x){ return (x.id||impronta(x))===art.dataset.id; })[0]; if(!o) return;
    if(e.target.closest('[data-rifai]')) duplica(clienteOrdini,o.righe.map(function(r){ return Object.assign({},r); }));
    else if(e.target.closest('[data-via]') && confirm('Eliminare l’ordine di '+o.cliente.nome+' del '+new Date(o.data).toLocaleDateString('it-IT')+'?')){ togliOrdine(o); disegnaOrdiniCliente(); }
  });
  $$('dialog').forEach(function(d){ d.addEventListener('click',function(e){ if(e.target===d || e.target.closest('[data-chiudi]')) d.close(); }); });
  $('#dlgOrdine').addEventListener('close',function(){ prodotti(); });

  function azione(az){
    if(az==='cliente') $('#btnCliente').click();
    else if(az==='riepilogo') apriRiepilogo();
    else if(az==='vecchi'){ $('#dlgOrdine').close(); apriOrdiniCliente(state.cliente); }
    else if(az==='invia') invia();
    else if(az==='azienda') inviaAzienda();
    else if(az==='confermato') archivia();
    else if(az==='concludi'){ if(confirm('Concludere l’ordine di '+(state.cliente.nome||'cliente non scelto')+'?\nVa in “Inviati” e il carrello si svuota. L’email non viene inviata di nuovo.')) archivia(); }
    else if(az==='mailto') location.href='mailto:'+EMAIL_ORDINI+'?subject='+encodeURIComponent('Ordine Red Fox — '+state.cliente.nome)+'&body='+encodeURIComponent(testo());
    else if(az==='whatsapp'){ if(controlla()) window.open('https://wa.me/?text='+encodeURIComponent(testo()),'_blank','noopener'); }
    else if(az==='pdf') scaricaPDF();
    else if(az==='excel') excel();
    else if(az==='stampa') stampa();
    else if(az==='svuota' && confirm('Svuotare tutto l’ordine?')){ state.mancanti=[]; state.righe={}; state.settimana=''; salva(); barra(); settimane(); ordine(); prodotti(); }
  }
  $('#dlgRiepilogo').addEventListener('click',function(e){ var b=e.target.closest('[data-az]'); if(b) azione(b.dataset.az); });
  $('#dlgOrdine').addEventListener('click',function(e){
    var az=e.target.closest('[data-az]');
    if(az){ azione(az.dataset.az); return; }
    var ri=e.target.closest('[data-riapri]'); if(ri){ riapri(state.storico[+ri.dataset.riapri]); return; }
    var via=e.target.closest('[data-elimina-inviato]'); if(via){ eliminaInviato(+via.dataset.eliminaInviato); return; }
    var vai=e.target.closest('[data-vai]');
    if(vai){ document.getElementById(vai.dataset.vai).scrollIntoView({behavior:'smooth',block:'start'}); return; }
    var w=e.target.closest('[data-w]');
    if(w){
      var blocco=w.closest('[data-settimana]'), sett=blocco.dataset.settimana, az=w.dataset.w;
      if(az==='serie') prezzoSerie(w.closest('.g-serie'));
      else if(az==='aggiungi'){ state.settimana=sett; salva(); settimane(); $('#dlgOrdine').close(); window.scrollTo({top:0}); toast('Stai aggiungendo alla settimana '+sett); }
      else settimanaIntera(sett,$('[data-dest]',blocco).value,az==='sposta');
      return;
    }
    var manca=e.target.closest('.manca');
    if(manca){
      var id=manca.dataset.id;
      if(e.target.closest('[data-sostituisci]')) apriSostituto(id);
      else if(e.target.closest('[data-ignora]')){ state.mancanti=state.mancanti.filter(function(x){ return x.id!==id; }); salva(); ordine(); }
      return;
    }
    var riga=e.target.closest('.riga'); if(!riga) return;
    var r=state.righe[riga.dataset.k]; if(!r) return;
    var d=e.target.closest('[data-d]'), om=e.target.closest('[data-om]');
    if(d){ imposta(r.codice,r.sett,r.qta+ +d.dataset.d); ordine(); }
    else if(om){ omaggio(riga.dataset.k,om.dataset.om); ordine(); }
    else if(e.target.closest('[data-ripeti]')){ ripetiAperto=ripetiAperto===riga.dataset.k?null:riga.dataset.k; ordine(); }
    else if(e.target.closest('[data-copia]')){ var s=e.target.closest('[data-copia]').dataset.copia; copiaRiga(riga.dataset.k,s); ordine(); toast('Copiata nella settimana '+s); }
    else if(e.target.closest('[data-ripristina]')){ delete r.prezzoManuale; salva(); barra(); ordine(); }
    else if(e.target.closest('[data-elimina]')){ togli(riga.dataset.k); ordine(); }
  });
  $('#dlgOrdine').addEventListener('change',function(e){
    var riga=e.target.closest('.riga'); if(!riga) { return; }
    var r=state.righe[riga.dataset.k]; if(!r) return;
    var c=e.target.dataset.campo;
    if(c==='qta') imposta(r.codice,r.sett,e.target.value);
    else if(c==='formato'){ r.formato=+e.target.value; salva(); barra(); }
    else if(c==='prezzo'){ var v=e.target.value.replace(/[€\s]/g,''); if(v==='') delete r.prezzoManuale; else if(/^(\d+([.,]\d*)?|[.,]\d+)$/.test(v)) r.prezzoManuale=num(v); else toast('Prezzo non valido: scrivi per esempio 0,25'); salva(); barra(); }
    ordine();
  });
  $('#dlgOrdine').addEventListener('keydown',function(e){ if(e.key==='Enter' && e.target.matches('[data-prezzo-serie]')){ e.preventDefault(); prezzoSerie(e.target.closest('.g-serie')); } });
  $('#dlgOrdine').addEventListener('input',function(e){
    var c=e.target.dataset.c;
    if(c) state.cliente[c]=e.target.value; else if(e.target.id==='note') state.note=e.target.value; else return;
    salva();
  });
  window.addEventListener('resize',altezzaTestata);
  window.addEventListener('scroll',function(){ if(coda.length) riempi(); },{passive:true});
}

/* collegamenti dalle altre pagine: ?cat= ?q= ?novita=1 ?sett= ?cliente= ?apri=ordine|storico|cliente */
function daIndirizzo(){
  var p=new URLSearchParams(location.search);
  if(p.has('cat')||p.has('q')||p.has('novita')){
    var cat=p.get('cat');
    state.cat=CAT.categorie.some(function(c){ return c.nome===cat; })?cat:'tutte';
    state.serie=''; state.fOrdine=false; state.fNovita=p.has('novita'); state.q=p.get('q')||'';
    $('#cerca').value=state.q;
  }
  var s=p.get('sett'); if(SETTIMANE.some(function(x){ return x.key===s; })) state.settimana=s;
  if(location.search){ salva(); history.replaceState(null,'',location.pathname); }
  return p;
}
function clienteRichiesto(codice){
  var c=riservato.clienti.filter(function(x){ return x.codice===codice; })[0];
  if(!c || c.codice===state.cliente.codice) return;
  var n=righe().length;
  if(n && state.cliente.nome && !confirm('C’è un ordine in corso per '+state.cliente.nome+' ('+conta(n,'riga','righe')+'). Passarlo a '+c.nome+'?')) return;
  scegliCliente(c.codice,c.nome);
}
function avvio(){
  var p=daIndirizzo(), apri=p.get('apri');
  $('#sottotitolo').textContent='Stagione '+CAT.stagione+' · Agente '+CAT.agente;
  categorie(); settimane(); testataCliente(); vista(); eventi(); barra(); prodotti(); altezzaTestata();
  if(p.get('cliente')) clienteRichiesto(p.get('cliente'));
  if(apri==='ordine'||apri==='storico') apriOrdine(apri); else if(apri==='cliente') $('#btnCliente').click();
  var di=riservato.clienti.filter(function(c){ return c.codice===p.get('ordini'); })[0];
  if(di) apriOrdiniCliente({codice:di.codice,nome:di.nome});
  aggiornaInviati();
}
avvio();
})();
