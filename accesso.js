/* Accesso agenti: decifra nel browser clienti e prezzi del solo agente che entra, poi avvia la pagina */
(function(){
'use strict';
var AVVIA=document.currentScript.dataset.avvia, CHIAVE='redfox_accesso', C={agenti:[]}, enc=new TextEncoder();
function da64(s){ return Uint8Array.from(atob(s),function(c){ return c.charCodeAt(0); }); }
function in64(b){ return btoa(String.fromCharCode.apply(null,new Uint8Array(b))); }
function esa(b){ return Array.from(new Uint8Array(b),function(x){ return (x<16?'0':'')+x.toString(16); }).join(''); }
function voce(id){ return C.agenti.filter(function(a){ return a.id===id; })[0]; }
function decifra(v,bit){
  return crypto.subtle.importKey('raw',bit,'AES-GCM',false,['decrypt'])
    .then(function(k){ return crypto.subtle.decrypt({name:'AES-GCM',iv:da64(v.iv)},k,da64(v.dati)); })
    .then(function(t){ return JSON.parse(new TextDecoder().decode(t)); });
}
function entra(utente,password){
  var id, v;
  return crypto.subtle.digest('SHA-256',enc.encode(utente)).then(function(h){
    id=esa(h); v=voce(id); if(!v) throw new Error('no');
    return crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
  }).then(function(base){ return crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:da64(v.salt),iterations:C.giri},base,256); })
    .then(function(bit){ return decifra(v,bit).then(function(d){ return {dati:d, sessione:{id:id,k:in64(bit)}}; }); });
}
function avvia(d){
  window.AGENTE={id:d.utente, nome:d.nome};
  window.codiceVero=function(c){ return /^NUOVO/.test(c||'')?'':(c||''); };   /* NUOVO01: provvisorio, non si mostra */
  window.CLIENTI_DATI={clienti:d.clienti, prezzi:d.prezzi, precedenti:d.precedenti||{}, invio:d.invio||null};
  /* ogni agente ha il suo ordine in corso; quello salvato prima dell'area agenti resta a Mallamaci */
  window.LS_ORDINE='redfox_ordine_v2:'+d.utente;
  try{ var vecchio=localStorage.getItem('redfox_ordine_v2');
    if(d.utente==='mallamaci' && vecchio && !localStorage.getItem(window.LS_ORDINE)){ localStorage.setItem(window.LS_ORDINE,vecchio); localStorage.removeItem('redfox_ordine_v2'); }
  }catch(e){}
  var s=document.createElement('script'); s.src=AVVIA; document.body.appendChild(s);
  document.addEventListener('click',function(e){
    if(!e.target.closest('[data-esci]')) return;
    sessionStorage.removeItem(CHIAVE); localStorage.removeItem(CHIAVE); location.href='index.html';
  });
}
function modulo(){
  var el=document.createElement('div'); el.className='accesso';
  el.innerHTML='<form><div class="portale-loghi"><img src="img/logo-dummenorange.svg" alt="Dümmen Orange"><span>Red Fox</span></div>'+
    '<h1>Area agenti</h1><p>Entra per trovare i tuoi clienti.</p>'+
    '<label>Utente<input name="utente" class="campo" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>'+
    '<label>Password<input name="password" type="password" class="campo" autocomplete="current-password" required></label>'+
    '<label class="spunta"><input name="resta" type="checkbox"> Resta collegato su questo dispositivo</label>'+
    '<button class="btn primario">Entra</button><p class="errore" role="alert"></p></form>';
  document.body.appendChild(el); document.body.classList.add('bloccato');
  var f=el.querySelector('form'), err=el.querySelector('.errore'), b=f.querySelector('button');
  f.utente.focus();
  f.addEventListener('submit',function(e){
    e.preventDefault(); err.textContent=''; b.disabled=true; b.textContent='Controllo…';
    if(!window.crypto||!crypto.subtle){ err.textContent='Per accedere serve un collegamento sicuro (https).'; b.disabled=false; b.textContent='Entra'; return; }
    entra(f.utente.value.trim().toLowerCase(), f.password.value.trim()).then(function(r){
      (f.resta.checked?localStorage:sessionStorage).setItem(CHIAVE,JSON.stringify(r.sessione));
      el.remove(); document.body.classList.remove('bloccato'); avvia(r.dati);
    }).catch(function(){ err.textContent='Utente o password non corretti.'; b.disabled=false; b.textContent='Entra'; });
  });
}
/* I dati cifrati vanno sempre ricontrollati sul server: con una copia vecchia in memoria
   il browser rifiuterebbe la password appena cambiata. Senza rete si usa la copia salvata. */
function scarica(cache){
  return fetch('agenti.js',{cache:cache}).then(function(r){ if(!r.ok) throw new Error(r.status); return r.text(); })
    .then(function(t){ return JSON.parse(t.slice(t.indexOf('=',t.indexOf('window.AGENTI_CIFRATI'))+1, t.lastIndexOf(';'))); });
}
scarica('no-cache').catch(function(){ return scarica('force-cache'); }).then(function(d){
  C=d;
  var s=null; try{ s=JSON.parse(sessionStorage.getItem(CHIAVE)||localStorage.getItem(CHIAVE)||'null'); }catch(e){}
  var v=s&&voce(s.id);
  if(v) decifra(v,da64(s.k)).then(avvia,modulo); else modulo();
}).catch(function(){ modulo(); document.querySelector('.accesso .errore').textContent='Non riesco a collegarmi: controlla la rete e ricarica la pagina.'; });
})();
