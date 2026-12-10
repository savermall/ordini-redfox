#!/usr/bin/env node
/* Genera agenti.js: per ogni agente, clienti e prezzi cifrati con la sua password.
   I file in chiaro restano FUORI dal repository (predefinito ~/Documenti/redfox-riservato/agenti):
     agenti.json   [{"utente":"mallamaci","nome":"Mallamaci"}]   password e salt vengono aggiunti se mancano
     <utente>.json {"clienti":[{"codice","nome"}],"prezzi":{codiceCliente:{codiceArticolo:prezzo}},
                   "precedenti":{codiceCliente:[[anno,settimana,codice,nome,formato,contenitori,prezzo]]}}
   Uso: node strumenti/crea_accessi.mjs [cartella]                                             */
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import {webcrypto as c} from 'node:crypto';
const dir=process.argv[2]||path.join(os.homedir(),'Documenti/redfox-riservato/agenti');
const GIRI=600000, b64=b=>Buffer.from(b).toString('base64'), enc=new TextEncoder();
const scrivi=(f,t)=>{ fs.writeFileSync(f,t,{mode:0o600}); fs.chmodSync(f,0o600); };
const casuale=()=>{ const A='abcdefghjkmnpqrstuvwxyz23456789'; let s=''; while(s.length<16){ const [x]=c.getRandomValues(new Uint8Array(1)); if(x<A.length*8) s+=A[x%A.length]; } return s.match(/.{4}/g).join('-'); };
const agenti=JSON.parse(fs.readFileSync(path.join(dir,'agenti.json'),'utf8'));
const out=[];
for(const a of agenti){
  a.utente=a.utente.trim().toLowerCase();
  a.password=a.password||casuale();
  if(a.password.length<12) throw new Error(a.utente+': password troppo corta (almeno 12 caratteri): il file cifrato è pubblico');
  a.salt=a.salt||b64(c.getRandomValues(new Uint8Array(16)));
  const dati=JSON.parse(fs.readFileSync(path.join(dir,a.utente+'.json'),'utf8'));
  const base=await c.subtle.importKey('raw',enc.encode(a.password),'PBKDF2',false,['deriveBits']);
  const bit=await c.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:Buffer.from(a.salt,'base64'),iterations:GIRI},base,256);
  const k=await c.subtle.importKey('raw',bit,'AES-GCM',false,['encrypt']);
  const iv=c.getRandomValues(new Uint8Array(12));
  const chiaro=enc.encode(JSON.stringify({utente:a.utente,nome:a.nome,clienti:dati.clienti,prezzi:dati.prezzi,precedenti:dati.precedenti||{},invio:dati.invio||null}));
  const id=Buffer.from(await c.subtle.digest('SHA-256',enc.encode(a.utente))).toString('hex');
  out.push({id,salt:a.salt,iv:b64(iv),dati:b64(await c.subtle.encrypt({name:'AES-GCM',iv},k,chiaro))});
  console.log(a.utente+': '+dati.clienti.length+' clienti');
}
scrivi(path.join(dir,'agenti.json'),JSON.stringify(agenti,null,2)+'\n');
scrivi(path.join(dir,'PASSWORD-AGENTI.txt'),agenti.map(a=>'utente: '+a.utente+'\npassword: '+a.password+'\n').join('\n'));
fs.writeFileSync(new URL('../agenti.js',import.meta.url),'/* generato da strumenti/crea_accessi.mjs */\nwindow.AGENTI_CIFRATI='+JSON.stringify({giri:GIRI,agenti:out})+';\n');
