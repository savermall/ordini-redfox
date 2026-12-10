/* Home del Portale Agenti */
(function(){
'use strict';
var CAT=window.preparaCatalogo(), S=window.SETTIMANE_RF, SETT=S.elenco();
var PER={}; CAT.articoli.forEach(function(a){ PER[a.codice]=a; });
function $(id){ return document.getElementById(id); }
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function conta(n,uno,tanti){ return n.toLocaleString('it-IT')+' '+(n===1?uno:tanti); }
function foto(a){ return a.foto&&!a.fotoInd; }

$('agente').textContent=window.AGENTE.nome; $('iniziale').textContent=window.AGENTE.nome.charAt(0);
$('stagione').textContent=CAT.stagione;
$('nArticoli').textContent=CAT.articoli.length;
$('nClienti').textContent=((window.CLIENTI_DATI||{}).clienti||[]).length;
$('nSett').textContent=SETT.length?SETT[0].key:'–';

$('categorie').innerHTML=CAT.categorie.map(function(c){
  var l=CAT.articoli.filter(function(a){ return a.categoria===c.nome; });
  var f=l.filter(foto)[0]||l.filter(function(a){ return a.foto; })[0];
  return '<a href="primavera.html?cat='+encodeURIComponent(c.nome)+'">'+(f?'<img loading="lazy" src="'+esc(f.foto)+'" alt="">':'<span class="h-senza"></span>')+'<b>'+esc(c.nome)+'</b><small>'+conta(c.n,'articolo','articoli')+'</small></a>';
}).join('');

var nov=CAT.articoli.filter(function(a){ return a.novita; });
$('tutteNovita').textContent='Tutte le novità ('+nov.length+')';
$('novita').innerHTML=nov.filter(foto).slice(0,6).map(function(a){
  return '<a href="primavera.html?q='+a.codice+'"><img loading="lazy" src="'+esc(a.foto)+'" alt=""><span><b>'+esc(a.nome)+'</b><small>'+esc(a.serie||a.categoria)+' · '+a.codice+'</small></span></a>';
}).join('');

/* parti che dipendono dall'ordine salvato su questo dispositivo */
function lavoro(){
  var s=null; try{ s=JSON.parse(localStorage.getItem(window.LS_ORDINE)||'null'); }catch(e){}
  var righe=Object.keys((s&&s.righe)||{}).map(function(k){ return s.righe[k]; }).filter(function(r){ return PER[r.codice]; });
  var per={}; righe.forEach(function(r){ per[r.sett]=(per[r.sett]||0)+1; });
  var nome=s&&s.cliente&&s.cliente.nome;
  $('inCorso').innerHTML=righe.length
    ? '<p><b>'+esc(nome||'Cliente da scegliere')+'</b><br>'+conta(righe.length,'riga','righe')+' · '+conta(Object.keys(per).length,'settimana','settimane')+'</p><a class="btn primario" href="primavera.html?apri=ordine">Riprendi l’ordine</a>'
    : '<p>Nessun ordine aperto su questo dispositivo.</p><a class="btn primario" href="primavera.html?cat=tutte">Nuovo ordine</a>';
  var st=((s&&s.storico)||[]).slice(0,3);
  $('inviati').innerHTML=st.length
    ? '<ul>'+st.map(function(o){ return '<li><span>'+esc((o.cliente&&o.cliente.nome)||'—')+'</span><small>'+(o.inviato?'✓ inviato · ':'')+new Date(o.data).toLocaleDateString('it-IT',{day:'numeric',month:'short'})+'</small></li>'; }).join('')+'</ul><a class="btn chiaro" href="primavera.html?apri=storico">Apri lo storico</a>'
    : '<p>Gli ordini conclusi compariranno qui.</p>';
  $('settimane').innerHTML=SETT.slice(0,8).map(function(w){
    return '<a href="primavera.html?sett='+encodeURIComponent(w.key)+'"><b>'+w.key+'</b><small>dal '+esc(w.mese)+'</small>'+(per[w.key]?'<i>'+conta(per[w.key],'riga','righe')+'</i>':'')+'</a>';
  }).join('');
}
lavoro(); window.addEventListener('pageshow',lavoro);
function leggi(){ try{ return JSON.parse(localStorage.getItem(window.LS_ORDINE)||'null')||{}; }catch(e){ return {}; } }
OrdiniRedFox.sincronizza(window.AGENTE.id, function(){ return leggi().storico||[]; }, function(l){
  var s=leggi(); s.storico=l; if(!s.righe) s.righe={}; if(!s.cliente) s.cliente={codice:'',nome:''};
  try{ localStorage.setItem(window.LS_ORDINE,JSON.stringify(s)); }catch(e){}
  lavoro();
});
})();
