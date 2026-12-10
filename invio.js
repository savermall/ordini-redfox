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
function collegamento(){ try{ return JSON.parse(localStorage.getItem(chiave())||'null'); }catch(e){ return null; } }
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

function anteprima(){
  info=null;
  corpo.innerHTML='<div class="invio"><p>Mi collego al tuo account…</p></div>';
  chiama({azione:'info'}).then(function(r){
    if(!r.ok) return modulo(r.errore);
    info=r;
    corpo.innerHTML='<div class="invio"><dl>'+
      '<div><dt>A</dt><dd>'+r.destinatari.map(esc).join('<br>')+'</dd></div>'+
      '<div><dt><label for="invioOggetto">Oggetto</label></dt><dd><input class="campo" id="invioOggetto" value="'+esc(o.oggetto)+'"></dd></div>'+
      '<div><dt>Testo</dt><dd class="invio-testo">'+esc(r.testo)+'</dd></div>'+
      '<div><dt>Allegato</dt><dd><b>'+esc(o.nomeFile)+'</b><br><small>'+esc(o.riassunto)+'</small><br><button class="link" type="button" data-i="scarica">Aprilo per controllarlo</button></dd></div>'+
      '</dl><div class="invio-stato"></div>'+
      '<div class="invio-bottoni"><button class="btn primario" type="button" data-i="invia">Invia all’azienda</button><button class="btn chiaro" type="button" data-i="prova">Prova: solo a '+esc(r.prova)+'</button></div>'+
      '<button class="link" type="button" data-i="collegamento">Cambia collegamento</button></div>';
  },function(){ modulo('Non riesco a raggiungere lo script: controlla la connessione e l’indirizzo.'); });
}

function spedisci(prova){
  var oggetto=corpo.querySelector('#invioOggetto').value.trim();
  if(!oggetto) return avviso('Scrivi l’oggetto.',true);
  if(!prova && !confirm('Inviare “'+oggetto+'” a:\n'+info.destinatari.join('\n')+'?')) return;
  var bottoni=corpo.querySelectorAll('.invio-bottoni button');
  function blocca(si){ Array.prototype.forEach.call(bottoni,function(b){ b.disabled=si; }); }
  blocca(true); avviso('Invio in corso…');
  var partita=false;
  Promise.all([o.excel(),impronta(o.firma+'|'+oggetto)]).then(function(x){
    partita=true;
    return chiama({azione:'invia',prova:prova,oggetto:oggetto,nomeFile:o.nomeFile,excel:base64(x[0]),id:x[1]});
  }).then(function(r){
    if(!r.ok){ blocca(false); return avviso(esc(r.errore),true); }
    if(prova){ blocca(false); return avviso('Prova inviata a '+esc(info.prova)+'. Controlla che sia arrivata e apri l’allegato.'); }
    avviso((r.giaInviata?'<b>Questo ordine era già stato inviato:</b> non l’ho rimandato.':'<b>Inviata all’azienda.</b> La trovi in “Posta inviata”.')+'<br><button class="btn scuro" type="button" data-i="concludi">✓ Concludi ordine</button>');
  }).catch(function(e){
    console.warn(e); blocca(false);
    avviso(partita?'Non ho ricevuto risposta. <b>Prima di riprovare controlla “Posta inviata”</b>: potrebbe essere partita.':'Non riesco a preparare il file Excel: controlla la connessione.',true);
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
    else if(a==='concludi'){ dlg.close(); o.concludi(); }
  });
}

/* opzioni: agente, oggetto, nomeFile, riassunto, firma, excel() -> Promise<Uint8Array>, scarica(), concludi() */
window.InvioRedFox={apri:function(opzioni){
  if(!dlg) crea();
  o=opzioni; if(!dlg.open) dlg.showModal();
  if(collegamento()) anteprima(); else modulo();
}};
})();
