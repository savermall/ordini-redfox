/* I miei clienti: solo quelli dell'agente collegato */
(function(){
'use strict';
var CAT=window.preparaCatalogo(), D=window.CLIENTI_DATI, PER={};
CAT.articoli.forEach(function(a){ PER[a.codice]=a; });
function $(id){ return document.getElementById(id); }
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function piano(s){ return String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,''); }
function conta(n,uno,tanti){ return n.toLocaleString('it-IT')+' '+(n===1?uno:tanti); }
var stato=null; try{ stato=JSON.parse(localStorage.getItem(window.LS_ORDINE)||'null'); }catch(e){}
var inCorso=stato&&Object.keys(stato.righe||{}).length?stato.cliente.codice:null, storico=(stato&&stato.storico)||[];
$('agente').textContent=window.AGENTE.nome; $('iniziale').textContent=window.AGENTE.nome.charAt(0);
function piante(c){
  var p=D.prezzi[c]||{};
  return Object.keys(p).filter(function(k){ return PER[k]; }).sort().map(function(k){
    return '<tr><td>'+k+'</td><td>'+esc(PER[k].nome)+'<small>'+esc(PER[k].serie||PER[k].categoria)+'</small></td><td>'+p[k].toLocaleString('it-IT',{minimumFractionDigits:3,maximumFractionDigits:4})+' €</td></tr>';
  });
}
function anagrafica(c){
  var righe=[['Indirizzo',c.indirizzo],['P. IVA',c.piva],['Cod. fiscale',c.cf],['Codice univoco',c.sdi],['Email',c.email],['Referente',c.referente],['Telefono',c.telefono]].filter(function(x){ return x[1]; });
  return righe.length?'<div class="c-ana">'+righe.map(function(x){ return '<span><small>'+x[0]+'</small>'+esc(x[1])+'</span>'; }).join('')+'</div>':'';
}
function disegna(){
  var q=piano($('filtro').value.trim());
  var l=D.clienti.filter(function(c){ return !q||piano(c.nome+' '+c.codice).indexOf(q)>=0; }).sort(function(a,b){ return a.nome.localeCompare(b.nome,'it'); });
  $('quanti').textContent=conta(l.length,'cliente','clienti');
  $('elenco').innerHTML=l.map(function(c){
    var r=piante(c.codice), fatti=storico.filter(function(o){ return o.cliente.codice===c.codice; }).length;
    return '<article class="c-scheda"><div class="c-testa"><div><b>'+esc(c.nome)+'</b><small>Cod. '+esc(c.codice)+'</small></div>'+
      (inCorso===c.codice?'<a class="btn primario" href="primavera.html?apri=ordine">Riprendi ordine</a>':'<a class="btn scuro" href="primavera.html?cliente='+encodeURIComponent(c.codice)+'">Ordina</a>')+'</div>'+
      anagrafica(c)+
      '<a class="btn chiaro" href="primavera.html?ordini='+encodeURIComponent(c.codice)+'">Tutti i suoi ordini'+(fatti?' ('+fatti+')':'')+'</a>'+
      (r.length?'<details><summary>'+conta(r.length,'pianta ordinata','piante ordinate')+' nel 2025-26</summary><table><thead><tr><th>Codice</th><th>Varietà</th><th>Prezzo 2025-26</th></tr></thead><tbody>'+r.join('')+'</tbody></table></details>':'<span class="meta">Nessuno storico prezzi: vale il listino.</span>')+'</article>';
  }).join('')||'<div class="vuoto">Nessun cliente trovato.</div>';
}
$('filtro').addEventListener('input',disegna); disegna();
OrdiniRedFox.sincronizza(window.AGENTE.id, function(){ return storico; }, function(l){
  storico=l;
  try{ var s=JSON.parse(localStorage.getItem(window.LS_ORDINE)||'null')||{}; s.storico=l; if(!s.righe) s.righe={}; if(!s.cliente) s.cliente={codice:'',nome:''}; localStorage.setItem(window.LS_ORDINE,JSON.stringify(s)); }catch(e){}
  disegna();
});
})();
