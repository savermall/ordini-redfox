/* Archivio ordini: quelli conclusi si salvano anche nel Foglio Google dell'agente (tramite lo stesso
   script che spedisce le email), così si vedono da ogni dispositivo. Se non c'è collegamento restano
   in questo browser e vengono salvati alla prima occasione. */
(function(){
'use strict';
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function euro(n){ return (n||0).toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2})+' €'; }
function conta(n,uno,tanti){ return n.toLocaleString('it-IT')+' '+(n===1?uno:tanti); }

/* stesso cliente, stesse righe, stesso giorno = stesso ordine (niente doppioni) */
function impronta(o){
  var s=[new Date(o.data).toDateString(), o.cliente.codice, o.cliente.nome, o.note||''].concat(o.righe.map(function(r){ return [r.codice,r.sett,r.qta,r.omaggio||0,r.formato,r.prezzoManuale].join(':'); }).sort()).join('|');
  var a=0x811c9dc5, b=0x01000193;
  for(var i=0;i<s.length;i++){ var c=s.charCodeAt(i); a=Math.imul(a^c,16777619)>>>0; b=Math.imul(b^c,2246822519)>>>0; }
  return 'o-'+a.toString(36)+'-'+b.toString(36);
}
function stessoCliente(o,c){ return c.codice?o.cliente.codice===c.codice:o.cliente.nome===c.nome; }

function chiaveVia(agente){ return 'redfox_da_eliminare_'+agente; }
function daEliminare(agente){ try{ return JSON.parse(localStorage.getItem(chiaveVia(agente))||'[]'); }catch(e){ return []; } }
function segnaDaEliminare(agente,lista){ localStorage.setItem(chiaveVia(agente),JSON.stringify(lista)); }

function chiama(agente,dati){
  return window.InvioRedFox.chiama(agente,dati).then(function(r){
    if(!r.ok) throw new Error(r.errore==='Mancano oggetto o file Excel.'?'script-vecchio':r.errore);
    return r;
  });
}

/* leggi() restituisce gli ordini di questo browser, scrivi(lista) li salva.
   Risultato: 'ok', 'non-collegato', 'script-vecchio' o 'errore'. */
var inCorso=Promise.resolve();
function sincronizza(agente,leggi,scrivi){
  inCorso=inCorso.then(function(){ return giro(agente,leggi,scrivi); },function(){ return giro(agente,leggi,scrivi); });
  return inCorso;
}
function giro(agente,leggi,scrivi){
  if(!window.InvioRedFox.collegato(agente)) return 'non-collegato';
  var via=daEliminare(agente);
  return via.reduce(function(p,id){ return p.then(function(){ return chiama(agente,{azione:'elimina',id:id}); }); },Promise.resolve())
  .then(function(){
    segnaDaEliminare(agente,daEliminare(agente).filter(function(id){ return via.indexOf(id)<0; }));
    return chiama(agente,{azione:'ordini'});
  }).then(function(r){
    var online={}; r.ordini.forEach(function(x){ online[x.id]=x; });
    var spedire=leggi().map(function(o){ if(!o.id) o.id=impronta(o); return o; })
      .filter(function(o){ var x=online[o.id]; return o.daSalvare || !x; })
      .filter(function(o){ var x=online[o.id]; return !(x&&x.eliminato&&!o.nuovo); });
    return spedire.reduce(function(p,o){
      return p.then(function(){
        var copia=JSON.parse(JSON.stringify(o)), nuovo=!!copia.nuovo; delete copia.daSalvare; delete copia.nuovo;
        return chiama(agente,{azione:'salva',nuovo:nuovo,ordine:copia}).then(function(){ online[o.id]={id:o.id,ordine:copia}; });
      });
    },Promise.resolve()).then(function(){
      /* unione fatta alla fine, per non perdere ciò che è stato concluso nel frattempo */
      var tutti={}, dopo=daEliminare(agente);
      leggi().forEach(function(o){ if(!o.id) o.id=impronta(o); var x=online[o.id]; if(!x) tutti[o.id]=o; });
      Object.keys(online).forEach(function(id){ var x=online[id]; if(!x.eliminato && dopo.indexOf(id)<0) tutti[id]=x.ordine; });
      scrivi(Object.keys(tutti).map(function(k){ return tutti[k]; }).sort(function(a,b){ return b.data-a.data; }));
      return 'ok';
    });
  }).catch(function(e){ console.warn(e); return e.message==='script-vecchio'?'script-vecchio':'errore'; });
}

var AVVISI={
  'non-collegato':'Qui vedi solo gli ordini fatti da questo dispositivo: per vederli tutti collega la posta (si fa premendo “Concludi e invia ordine”).',
  'script-vecchio':'Qui vedi solo gli ordini di questo dispositivo: lo script va aggiornato.',
  'errore':'Non riesco a leggere l’archivio: vedi solo gli ordini di questo dispositivo.'
};
function nota(esito){ return AVVISI[esito]?'<div class="avviso">'+AVVISI[esito]+'</div>':''; }
function etichetta(o){ return o.inviato?'<span class="stato-inviato">✓ Inviato all’azienda</span>':''; }

/* ---------- ordini della stagione scorsa (dalla statistica) ---------- */
/* righe: [anno,settimana,codice,nome,formato,contenitori,prezzo] -> un ordine per settimana di consegna */
function perSettimana(righe){
  var m={};
  (righe||[]).forEach(function(r){
    var k=r[0]*100+r[1]; var o=m[k]=m[k]||{chiave:k, sett:(r[1]<10?'0':'')+r[1]+'/'+r[0], righe:[], cont:0, piante:0, valore:0};
    o.righe.push({codice:r[2], nome:r[3], sett:o.sett, formato:r[4], qta:r[5], omaggio:0, prezzoPrima:r[6]});
    o.cont+=r[5]; o.piante+=r[4]*r[5]; o.valore+=r[4]*r[5]*r[6];
  });
  return Object.keys(m).sort(function(a,b){ return b-a; }).map(function(k){ return m[k]; });
}
function stagione(righe,nome){
  var l=perSettimana(righe);
  if(!l.length) return '';
  var tot=l.reduce(function(t,o){ t.cont+=o.cont; t.piante+=o.piante; t.valore+=o.valore; return t; },{cont:0,piante:0,valore:0});
  return '<h3 class="oc-titolo">Stagione scorsa 2025-26</h3>'+
    '<article class="ordine-cliente tutta"><div><b>Tutta la stagione</b><small>'+conta(l.length,'consegna','consegne')+' · '+conta(tot.cont,'contenitore','contenitori')+' · '+tot.piante.toLocaleString('it-IT')+' piante · '+euro(tot.valore)+'</small></div>'+
    '<div class="st-azioni"><button class="btn chiaro" data-duplica="tutta">Duplica tutta la stagione</button></div></article>'+
    l.map(function(o){
      return '<article class="ordine-cliente"><div><b>Settimana '+esc(o.sett)+'</b><small>'+conta(o.cont,'contenitore','contenitori')+' · '+o.piante.toLocaleString('it-IT')+' piante · '+euro(o.valore)+'</small></div>'+
        '<details><summary>Vedi le piante</summary><ul>'+o.righe.map(function(r){
          var n=r.codice&&nome(r.codice)!==r.codice?nome(r.codice):r.nome;
          return '<li><span>'+esc(n)+' <small>'+(r.codice?esc(r.codice)+' · ':'')+nomeFormato(r.formato)+' · '+r.prezzoPrima.toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:3})+' €</small></span><b>'+r.qta+'</b></li>';
        }).join('')+'</ul></details>'+
        '<div class="st-azioni"><button class="btn primario" data-duplica="'+o.chiave+'">Duplica ordine</button></div></article>';
    }).join('');
}

/* elenco degli ordini di un cliente; nome(codice) dà il nome della pianta */
function elenco(lista,nome){
  if(!lista.length) return '';
  return '<h3 class="oc-titolo">Ordini fatti dal portale</h3>'+lista.map(function(o){
    var per={}; o.righe.forEach(function(r){ (per[r.sett]=per[r.sett]||[]).push(r); });
    var piante=Object.keys(per).sort(function(a,b){ var x=a.split('/'), y=b.split('/'); return (x[1]-y[1])||(x[0]-y[0]); }).map(function(s){
      return '<h4>Settimana '+esc(s)+'</h4><ul>'+per[s].map(function(r){
        var om=r.omaggio||0, q=r.qta?r.qta+(om?' +'+om:''):om+(om===1?' omaggio':' omaggi');
        return '<li><span>'+esc(nome(r.codice))+' <small>'+esc(r.codice)+(r.formato>1?' · '+nomeFormato(r.formato):'')+'</small></span><b>'+q+'</b></li>';
      }).join('')+'</ul>';
    }).join('');
    return '<article class="ordine-cliente" data-id="'+esc(o.id||impronta(o))+'"><div><b>'+new Date(o.data).toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric'})+'</b>'+
      '<small>'+conta(o.tot.cont,'contenitore','contenitori')+' · '+(o.tot.piante||0).toLocaleString('it-IT')+' piante · '+euro(o.tot.valore)+'</small>'+etichetta(o)+'</div>'+
      '<details><summary>Vedi le piante</summary>'+piante+'</details>'+
      '<div class="st-azioni"><button class="btn primario" data-rifai>Duplica ordine</button><button class="btn rosso" data-via>Elimina</button></div></article>';
  }).join('');
}

window.OrdiniRedFox={impronta:impronta, stessoCliente:stessoCliente, sincronizza:sincronizza, elenco:elenco, stagione:stagione, perSettimana:perSettimana, nota:nota, etichetta:etichetta,
  elimina:function(agente,id){ var l=daEliminare(agente); if(l.indexOf(id)<0) l.push(id); segnaDaEliminare(agente,l); }};
})();
