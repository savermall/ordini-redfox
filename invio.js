/* "Invia all'azienda": anteprima e spedizione della copia commissione tramite lo script Google
   dell'agente. Indirizzo dello script e codice di invio si inseriscono una volta e restano in questo
   browser: non sono nel sito, quindi chi non li ha non può spedire niente. */
(function(){
'use strict';
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function base64(b){ var s=''; for(var i=0;i<b.length;i+=32768) s+=String.fromCharCode.apply(null,b.subarray(i,i+32768)); return btoa(s); }
function impronta(t){ return crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)).then(function(h){ return Array.prototype.map.call(new Uint8Array(h),function(x){ return ('0'+x.toString(16)).slice(-2); }).join(''); }); }

var dlg, corpo, o, info;

function chiave(){ return 'redfox_invio_'+o.agente; }
/* il collegamento arriva con l'accesso dell'agente (niente da configurare); in mancanza, quello
   inserito a mano in questo browser */
function leggi(agente){
  var dentro=window.CLIENTI_DATI&&window.CLIENTI_DATI.invio; if(dentro) return dentro;
  try{ return JSON.parse(localStorage.getItem('redfox_invio_'+agente)||'null'); }catch(e){ return null; }
}
function collegamento(){ return leggi(o.agente); }
function chiama(dati){
  var c=collegamento();
  dati.codice=c.codice;
  /* senza intestazioni particolari: Google accetta la richiesta direttamente dal sito */
  return fetch(c.url,{method:'POST',body:JSON.stringify(dati)}).then(function(r){ return r.json(); });
}
function avviso(testo,errore){ var a=corpo.querySelector('.invio-stato'); if(a) a.innerHTML=testo?'<div class="avviso'+(errore?' err':'')+'">'+testo+'</div>':''; }

function modulo(messaggio){
  var c=collegamento()||{url:'',codice:''};
  corpo.innerHTML='<form class="invio" novalidate><p>Si fa una volta sola su questo dispositivo.</p>'+
    '<label>Indirizzo dello script (finisce con /exec)<input class="campo" name="url" autocomplete="off" value="'+esc(c.url)+'"></label>'+
    '<label>Codice di invio<input class="campo" name="codice" autocomplete="off" value="'+esc(c.codice)+'"></label>'+
    '<div class="invio-stato">'+(messaggio?'<div class="avviso err">'+esc(messaggio)+'</div>':'')+'</div>'+
    '<button class="btn primario" type="submit">Salva collegamento</button></form>';
  corpo.querySelector('form').addEventListener('submit',function(e){
    e.preventDefault();
    var url=this.url.value.trim(), codice=this.codice.value.trim();
    if(!/^https:\/\/script\.google\.com\/(a\/[^\/]+\/)?macros\/s\/[\w-]+\/exec$/.test(url)) return avviso('L’indirizzo deve iniziare con https://script.google.com/ e finire con /exec.',true);
    if(!codice) return avviso('Scrivi il codice di invio.',true);
    localStorage.setItem(chiave(),JSON.stringify({url:url,codice:codice}));
    anteprima();
  });
}

/* una sola scelta: invia (e l'ordine si conclude) oppure annulla; il resto è in "Vedi l'email" */
function anteprima(){
  info=null;
  corpo.innerHTML='<div class="invio"><p>Mi collego alla posta…</p></div>';
  chiama({azione:'info'}).then(function(r){
    if(!r.ok) return modulo(r.errore);
    info=r;
    corpo.innerHTML='<div class="invio"><div class="invio-cliente"><b>'+esc(o.cliente)+'</b><span>'+esc(o.riassunto)+'</span></div>'+
      '<div class="invio-stato"></div>'+
      '<div class="invio-bottoni"><button class="btn primario" type="button" data-i="invia">Invia all’azienda</button><button class="btn chiaro" type="button" data-i="annulla">Annulla</button></div>'+
      '<details class="invio-email"><summary>Vedi l’email</summary><dl>'+
      '<div><dt>A</dt><dd>'+r.destinatari.map(esc).join('<br>')+'</dd></div>'+
      '<div><dt><label for="invioOggetto">Oggetto</label></dt><dd><input class="campo" id="invioOggetto" value="'+esc(o.oggetto)+'"></dd></div>'+
      '<div><dt>Testo</dt><dd class="invio-testo">'+esc(r.testo)+'</dd></div>'+
      '<div><dt>Allegato</dt><dd><b>'+esc(o.nomeFile)+'</b><br><button class="link" type="button" data-i="scarica">Aprilo per controllarlo</button></dd></div>'+
      '</dl><button class="btn chiaro" type="button" data-i="prova">Prova: solo a '+esc(r.prova)+'</button></details></div>';
  },function(){ modulo('Non riesco a collegarmi alla posta: controlla la connessione.'); });
}

function spedisci(prova){
  var oggetto=corpo.querySelector('#invioOggetto').value.trim()||o.oggetto;
  var bottoni=corpo.querySelectorAll('.invio-bottoni button,[data-i="prova"]');
  function blocca(si){ Array.prototype.forEach.call(bottoni,function(b){ b.disabled=si; }); }
  blocca(true); avviso('Invio in corso, aspetta…');
  var partita=false;
  Promise.all([o.excel(),impronta(o.firma+'|'+oggetto)]).then(function(x){
    partita=true;
    return chiama({azione:'invia',prova:prova,oggetto:oggetto,nomeFile:o.nomeFile,excel:base64(x[0]),id:x[1]});
  }).then(function(r){
    if(!r.ok){ blocca(false); return avviso(esc(r.errore)+'<br>L’ordine <b>non</b> è stato inviato.',true); }
    if(prova){ blocca(false); return avviso('Prova inviata a '+esc(info.prova)+'. L’ordine resta aperto.'); }
    /* partita: l'ordine si conclude da solo */
    o.concludi();
    corpo.innerHTML='<div class="invio invio-fatto"><span aria-hidden="true">✓</span><b>'+(r.giaInviata?'Ordine già inviato':'Ordine inviato')+'</b><p>'+
      (r.giaInviata?'Era già partito prima: non l’ho rimandato.':'È partito all’azienda. Lo trovi in “Inviati” e in “Posta inviata”.')+
      '</p><button class="btn primario" type="button" data-i="annulla">Fatto</button></div>';
  }).catch(function(e){
    console.warn(e); blocca(false);
    avviso(partita?'Non ho ricevuto risposta. <b>Prima di riprovare controlla “Posta inviata”</b>: potrebbe essere partita. L’ordine resta aperto.':'Non riesco a preparare il file Excel: controlla la connessione.',true);
  });
}

function crea(){
  dlg=document.getElementById('dlgInvio'); corpo=document.getElementById('invioCorpo');
  dlg.addEventListener('click',function(e){
    var b=e.target.closest('[data-i]'); if(!b) return;
    var a=b.getAttribute('data-i');
    if(a==='invia') spedisci(false);
    else if(a==='prova') spedisci(true);
    else if(a==='collegamento') modulo();
    else if(a==='scarica') o.scarica();
    else if(a==='annulla') dlg.close();
  });
}

/* opzioni: agente, cliente, oggetto, nomeFile, riassunto, firma, excel() -> Promise<Uint8Array>, scarica(), concludi() */
window.InvioRedFox={
  collegato:function(agente){ return !!leggi(agente); },
  chiama:function(agente,dati){
    var c=leggi(agente); dati.codice=c.codice;
    return fetch(c.url,{method:'POST',body:JSON.stringify(dati)}).then(function(r){ return r.json(); });
  },
  apri:function(opzioni){
  if(!dlg) crea();
  o=opzioni; if(!dlg.open) dlg.showModal();
  if(o.agente==='prova') corpo.innerHTML='<div class="invio"><p>Questo è l’accesso di prova: l’invio all’azienda è disattivato, non parte nessuna email.</p></div>';
  else if(collegamento()) anteprima(); else modulo();
}};
})();
