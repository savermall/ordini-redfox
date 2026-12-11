/* Compila il modulo "Copia Commissione" di Red Fox (modello-commissione.xlsx) con l'ordine.
   Si modifica direttamente l'XML del file, così impaginazione, loghi e condizioni restano quelli originali.
   Usa JSZip; funziona nel browser e in Node (per le prove). */
(function(radice){
'use strict';
function xml(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
function testoXml(s){ return String(s).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(\d+);/g,function(m,n){ return String.fromCharCode(+n); }).replace(/&amp;/g,'&'); }
function colNum(c){ var n=0; for(var i=0;i<c.length;i++) n=n*26+c.charCodeAt(i)-64; return n; }
function lettere(n){ var s=''; while(n){ s=String.fromCharCode(65+(n-1)%26)+s; n=Math.floor((n-1)/26); } return s; }
function parti(ref){ var m=ref.match(/^([A-Z]+)(\d+)$/); return {c:m[1], n:colNum(m[1]), r:+m[2]}; }
/* prezzo a pianta come lo scrive l'agente: 0,25 - 0,23 - 0,085 */
function eur(v){ return v.toFixed(4).replace(/(\.\d\d\d*?)0+$/,'$1').replace('.',','); }
/* "84 f. € 0,25 - 104 f. € 0,23"; se lo stesso formato ha prezzi diversi, accanto a ognuno c'è la serie */
function testoPrezzi(righe){
  var per={};
  righe.forEach(function(r){ var f=per[r.formato]=per[r.formato]||{}; var p=eur(r.prezzo); f[p]=f[p]||[]; if(r.serie && f[p].indexOf(r.serie)<0) f[p].push(r.serie); });
  return Object.keys(per).sort(function(a,b){ return a-b; }).map(function(f){
    var prezzi=Object.keys(per[f]);
    return f+' f. '+prezzi.map(function(p){ return '€ '+p+(prezzi.length>1?' ('+per[f][p].join(', ')+')':''); }).join(' / ');
  }).join(' - ');
}
var CELLA=/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
function leggiCondivise(s){
  return (s.match(/<si>[\s\S]*?<\/si>|<si\/>/g)||[]).map(function(si){
    si=si.replace(/<rPh[\s\S]*?<\/rPh>/g,'');
    return testoXml((si.match(/<t(?: [^>]*)?>[\s\S]*?<\/t>/g)||[]).map(function(t){ return t.replace(/^<t[^>]*>|<\/t>$/g,''); }).join(''));
  });
}
function leggiCelle(foglio,ss){
  var out=[], m; CELLA.lastIndex=0;
  while((m=CELLA.exec(foglio))){
    var attr=m[2], dentro=m[3]||'', v=(dentro.match(/<v(?: [^>]*)?>([\s\S]*?)<\/v>/)||[])[1], t='';
    if(v!=null) t=/t="s"/.test(attr)?ss[+v]:testoXml(v);
    var p=parti(m[1]);
    out.push({ref:m[1], c:p.c, n:p.n, r:p.r, t:String(t||'').trim(), grezzo:String(t||'')});
  }
  return out;
}
/* scrive una cella conservando lo stile del modello; "valore" è un numero, un testo o un elenco di pezzi */
function scrivi(foglio,ref,valore,stile){
  var re=new RegExp('<c r="'+ref+'"([^>]*?)(?:/>|>[\\s\\S]*?</c>)'), m=foglio.match(re);
  var s=stile!=null?stile:m&&(m[1].match(/ s="(\d+)"/)||[])[1], at=' r="'+ref+'"'+(s!=null?' s="'+s+'"':''), nuovo;
  if(typeof valore==='number') nuovo='<c'+at+'><v>'+valore+'</v></c>';
  else if(Array.isArray(valore)) nuovo='<c'+at+' t="inlineStr"><is>'+valore.map(function(x){ return '<r>'+(x.stile?'<rPr>'+x.stile+'</rPr>':'')+'<t xml:space="preserve">'+xml(x.t)+'</t></r>'; }).join('')+'</is></c>';
  else nuovo='<c'+at+' t="inlineStr"><is><t xml:space="preserve">'+xml(valore)+'</t></is></c>';
  if(m) return foglio.replace(re,function(){ return nuovo; });
  var p=parti(ref), reRiga=new RegExp('<row r="'+p.r+'"[^>]*?(/>|>[\\s\\S]*?</row>)'), riga=foglio.match(reRiga);
  if(!riga) return foglio;
  var r=riga[0];
  if(riga[1]==='/>') r=r.slice(0,-2)+'>'+nuovo+'</row>';
  else{
    var dopo=null, x, rc=/<c r="([A-Z]+)\d+"/g;
    while((x=rc.exec(r))) if(colNum(x[1])>p.n){ dopo=x.index; break; }
    r=dopo==null?r.replace('</row>',nuovo+'</row>'):r.slice(0,dopo)+nuovo+r.slice(dopo);
  }
  return foglio.replace(riga[0],function(){ return r; });
}

/* ricava i blocchi del foglio: colonna codice, colonna descrizione, tre colonne "Settimana" */
function struttura(celle){
  var righeSett={};
  celle.forEach(function(c){ if(c.t==='Settimana') (righeSett[c.r]=righeSett[c.r]||[]).push(c); });
  var rigaSett=+Object.keys(righeSett)[0];
  if(!rigaSett) return null;
  var sett=righeSett[rigaSett].sort(function(a,b){ return a.n-b.n; });
  var capi=celle.filter(function(c){ return c.t==='Codice' && c.r>rigaSett && c.r<=rigaSett+2; }).sort(function(a,b){ return a.n-b.n; });
  var blocchi=capi.map(function(k,i){
    var fine=capi[i+1]?capi[i+1].n:999;
    return {n:k.n, fine:fine, col:k.c, sett:sett.filter(function(s){ return s.n>k.n && s.n<fine; }).slice(0,3), formati:[], sezioni:[]};
  });
  /* righe in alto dove si mette la X del formato ("Radicato in ... 104") e sezioni che hanno
     le proprie caselle accanto al titolo ("Radicato in CARTONE 60 ... IN ALVEARE 84") */
  blocchi.forEach(function(b){
    celle.forEach(function(c){
      if(c.n!==b.n) return;
      if(c.r>rigaSett){
        var due=c.t.match(/CARTONE\D*(60)\s+IN ALVEARE\D*(84)/);
        if(due) b.sezioni.push({riga:c.r, formati:[+due[1],+due[2]]});
        return;
      }
      if(c.r===rigaSett) return;
      var f=(c.t.match(/(?:CARTONE|ALVEARE)\D*(126|104|84|60)\b/)||[])[1];
      if(f) b.formati.push({formato:+f, riga:c.r, testo:c.t});
      else if(/^Radicato in (CARTONE|ALVEARE)$/.test(c.t)) b.libera=c.r;
    });
    b.sezioni.sort(function(x,y){ return x.riga-y.riga; });
  });
  return {rigaSett:rigaSett, blocchi:blocchi};
}

function compila(JSZip, dati, ordine){
  var zip, ss, wb, wbRels, tipi, stili, fogli=[], chiari={}, fontQta=null;
  function leggi(p){ var f=zip.file(p); return f?f.async('string'):Promise.resolve(null); }
  return JSZip.loadAsync(dati).then(function(z){
    zip=z;
    return Promise.all(['xl/sharedStrings.xml','xl/workbook.xml','xl/_rels/workbook.xml.rels','[Content_Types].xml','xl/styles.xml'].map(leggi));
  }).then(function(t){
    ss=leggiCondivise(t[0]); wb=t[1]; wbRels=t[2]; tipi=t[3]; stili=t[4];
    var rel={}; (wbRels.match(/<Relationship [^>]*>/g)||[]).forEach(function(r){ rel[r.match(/Id="([^"]+)"/)[1]]=r.match(/Target="([^"]+)"/)[1].replace(/^\/?(xl\/)?/,'xl/'); });
    /* il foglio in bianco del modulo ("Vuota") per l'azienda si chiama "Generico" */
    wb=wb.replace(/(<sheet [^>]*name=")Vuota"/,'$1Generico"').replace(/'?\bVuota'?!/g,'Generico!');
    var elenco=wb.match(/<sheet [^>]*\/>/g);
    return Promise.all(elenco.map(function(tag,i){
      var percorso=rel[tag.match(/r:id="([^"]+)"/)[1]];
      return leggi(percorso).then(function(x){ fogli[i]={nome:testoXml(tag.match(/name="([^"]+)"/)[1]), percorso:percorso, xml:x, tag:tag, righe:[]}; });
    }));
  }).then(function(){
    fogli.forEach(function(f){
      f.celle=leggiCelle(f.xml,ss); f.s=struttura(f.celle); f.codici={};
      if(!f.s) return;
      f.s.blocchi.forEach(function(b){
        f.celle.forEach(function(c){ if(c.n===b.n && c.r>f.s.rigaSett && /^\d{5}$/.test(c.t) && !f.codici[c.t]) f.codici[c.t]={riga:c.r, b:b}; });
      });
    });

    /* ogni riga dell'ordine al suo foglio; i vasetti presenti in più fogli seguono le piante della stessa serie */
    var fuori=[], piante=ordine.righe.filter(function(r){ return !r.accessorio; }), vasi=ordine.righe.filter(function(r){ return r.accessorio; });
    piante.concat(vasi).forEach(function(r){
      var c=fogli.filter(function(f){ return f.codici[r.codice]; });
      var f=(r.accessorio&&c.filter(function(x){ return x.righe.length; })[0])||c[0];
      if(f) f.righe.push(r); else fuori.push(r);
    });

    var usati=[], extra=0;
    fogli.slice().forEach(function(f){
      if(!f.righe.length) return;
      var settimane=[]; ordine.righe.forEach(function(r){ if(f.righe.indexOf(r)>=0 && !r.accessorio && settimane.indexOf(r.sett)<0) settimane.push(r.sett); });
      var ordina=function(k){ var p=k.split('/'); return p[1]*100+ +p[0]; }; settimane.sort(function(a,b){ return ordina(a)-ordina(b); });
      var pagine=Math.max(1,Math.ceil(settimane.length/3));
      var pulito=f.xml;
      for(var p=0;p<pagine;p++){
        var w=settimane.slice(p*3,p*3+3), foglio=p?duplica(f,p+1,++extra):f;
        foglio.croci=[];
        foglio.xml=riempi(f,w,p===0,foglio.croci,pulito);
        usati.push(foglio);
      }
    });
    var vuota=fogli.filter(function(f){ return f.nome==='Generico'; })[0];
    if(vuota && fuori.length && liberi(vuota,fuori,usati,function(){ return ++extra; })) fuori=[];
    riepilogo(fuori);
    /* si vedono solo i fogli compilati e il riepilogo */
    var primo=null;
    var tags=wb.match(/<sheet [^>]*\/>/g);
    tags.forEach(function(tag,i){
      var f=fogli[i], pulito=tag.replace(/ state="[^"]*"/,'');
      var visibile=f&&(usati.indexOf(f)>=0||f.riepilogo);
      if(visibile && primo==null) primo=i;
      wb=wb.replace(tag,visibile?pulito:pulito.replace('<sheet ','<sheet state="hidden" '));
    });
    wb=wb.replace(/ activeTab="\d+"/,'').replace(/ firstSheet="\d+"/,'').replace('<workbookView ','<workbookView activeTab="'+primo+'" ');
    fogli.forEach(function(f,i){
      var x=f.xml.replace(/ tabSelected="(1|true)"/g,'');
      if(i===primo) x=x.replace('<sheetView ','<sheetView tabSelected="1" ');
      zip.file(f.percorso,x);
    });
    zip.file('xl/workbook.xml',wb); zip.file('xl/_rels/workbook.xml.rels',wbRels); zip.file('[Content_Types].xml',tipi); zip.file('xl/styles.xml',stili);
    return Promise.all(attese);
  }).then(function(){
    return Promise.all(fogli.map(segnaCaselle));
  }).then(function(){
    return zip.generateAsync({type:'uint8array', compression:'DEFLATE'});
  });

  /* piante senza una riga nel modulo (es. Euphorbia): foglio "Generico", due settimane per pagina */
  function liberi(f,righe,usati,prossimo){
    var trova=function(re){ return f.celle.filter(function(c){ return re.test(c.t); }).sort(function(a,b){ return a.r-b.r||a.n-b.n; }); };
    var cod=trova(/^Codice$/)[0], des=trova(/^Descrizione$/)[0], sett=trova(/^Sett:$/), prz=trova(/^Prezzo/)[0], tot=trova(/^Quantità Totale:/)[0];
    if(!cod||!des||sett.length<2||!prz||!tot) return false;
    var settimane=[]; righe.forEach(function(r){ if(settimane.indexOf(r.sett)<0) settimane.push(r.sett); });
    var ordina=function(k){ var p=k.split('/'); return p[1]*100+ +p[0]; }; settimane.sort(function(a,b){ return ordina(a)-ordina(b); });
    var posti=tot.r-cod.r-1, pagine=[];
    for(var i=0;i<settimane.length;i+=2){
      var w=settimane.slice(i,i+2), voci={}, elenco=[];
      righe.forEach(function(r){
        var j=w.indexOf(r.sett); if(j<0) return;
        var k=[r.codice,r.formato,r.prezzo].join('|'), v=voci[k];
        if(!v){ v=voci[k]={r:r, q:[]}; elenco.push(v); }
        v.q[j]=r;
      });
      for(var n=0;n<elenco.length;n+=posti) pagine.push({sett:w, voci:elenco.slice(n,n+posti)});
    }
    var pulito=f.xml;
    pagine.forEach(function(pag,p){
      var foglio=p?duplica(f,p+1,prossimo()):f, x=intestazione(pulito,f.celle), uniti=[], totale=0;
      var metti=function(ref,v){ x=scrivi(x,ref,v,chiaro(ref,x,'g')); };
      /* qui data e agente hanno la riga da compilare, e il riquadro a destra è del destinatario: resta vuoto */
      [[/^Data:/,'Data: ',ordine.intestazione.data],[/^Agente:/,'Agente: ',ordine.intestazione.agente]].forEach(function(k){
        var c=trova(k[0])[0]; if(c && k[2]) x=scrivi(x,c.ref,k[1]+k[2]);
      });
      [/^Codice Cl\.:/,/^Nome:/].forEach(function(re){ var c=trova(re)[1]; if(c) x=scrivi(x,c.ref,c.grezzo); });
      pag.sett.forEach(function(w,j){ metti(sett[j].ref,'Sett: '+w); });
      pag.voci.forEach(function(v,n){
        var riga=cod.r+1+n, r=v.r;
        metti(cod.c+riga,+r.codice||r.codice);
        metti(des.c+riga,(r.categoria==='Euphorbia'?'Euphorbia milii ':'')+r.nome+(r.accessorio?'':r.formato===8?' - vaso 12 (conf. da 8)':' - '+r.formato+' fori'));
        v.q.forEach(function(q,j){
          if(!q) return;
          metti(sett[j].c+riga,q.om?(q.qta?q.qta+'+'+q.om+' om.':q.om+(q.om===1?' omaggio':' omaggi')):q.qta);
          totale+=q.qta+q.om;
        });
        if(r.prezzo!=null) metti(prz.c+riga,'€ '+eur(r.prezzo));
        uniti.push(cod.c+riga+':'+lettere(des.n-2)+riga, des.c+riga+':'+lettere(sett[0].n-1)+riga);
      });
      metti(tot.ref,'Quantità Totale: '+totale);
      x=x.replace(/<mergeCells count="(\d+)">/,function(m,n){ return '<mergeCells count="'+(+n+uniti.length)+'">'+uniti.map(function(u){ return '<mergeCell ref="'+u+'"/>'; }).join(''); });
      foglio.xml=x; usati.push(foglio);
    });
    return true;
  }

  /* le caselle accanto ai titoli sono immagini: la X è un riquadro di testo messo nello stesso punto */
  function segnaCaselle(f){
    if(!f.croci||!f.croci.length) return;
    return leggi(f.percorso.replace('worksheets/','worksheets/_rels/')+'.rels').then(function(rel){
      var percorso='xl/drawings/'+rel.match(/drawings\/(drawing\d+\.xml)/)[1];
      return leggi(percorso).then(function(d){
        var caselle=(d.match(/<xdr:(twoCellAnchor|oneCellAnchor)\b[\s\S]*?<\/xdr:\1>/g)||[]).filter(function(a){ return a.indexOf('<xdr:pic>')>=0; }).map(function(a){
          var tipo=a.match(/^<xdr:(\w+)/)[1];
          return {tipo:tipo, da:a.match(/<xdr:from>[\s\S]*?<\/xdr:from>/)[0], a:a.match(tipo==='twoCellAnchor'?/<xdr:to>[\s\S]*?<\/xdr:to>/:/<xdr:ext [^>]*\/>/)[0],
            col:+a.match(/<xdr:from><xdr:col>(\d+)/)[1], riga:+a.match(/<xdr:from>[\s\S]*?<xdr:row>(\d+)/)[1]};
        });
        var fatte={}, nuove='';
        f.croci.forEach(function(x){
          var c=caselle.filter(function(k){ return k.riga===x.riga-1 && k.col>=x.colonna-1; }).sort(function(p,q){ return p.col-q.col; })[x.casella];
          if(!c || fatte[x.riga+'|'+x.casella]) return;
          fatte[x.riga+'|'+x.casella]=true;
          var id=900+Object.keys(fatte).length;
          nuove+='<xdr:'+c.tipo+(c.tipo==='twoCellAnchor'?' editAs="oneCell"':'')+'>'+c.da+c.a+'<xdr:sp macro="" textlink=""><xdr:nvSpPr><xdr:cNvPr id="'+id+'" name="X formato '+id+'"/><xdr:cNvSpPr txBox="1"/></xdr:nvSpPr>'+
            '<xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></xdr:spPr><xdr:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"/><a:lstStyle/>'+
            '<a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="it-IT" sz="1200" b="1"><a:solidFill><a:srgbClr val="000000"/></a:solidFill><a:latin typeface="Arial"/></a:rPr><a:t>X</a:t></a:r></a:p></xdr:txBody></xdr:sp><xdr:clientData/></xdr:'+c.tipo+'>';
        });
        zip.file(percorso,d.replace('</xdr:wsDr>',function(){ return nuove+'</xdr:wsDr>'; }));
      });
    });
  }

  function intestazione(x,celle){
    var h=ordine.intestazione;
    var campi=[['Codice Cl.:',h.codice],['Nome:',h.nome],['Destinatario:',h.destinatario],['Data:',h.data],['DATA:',h.data],['Agente:',h.agente],
      ['CAP:',h.cap,true],['Citta:',h.citta,true],['Prov:',h.prov,true],['Via:',h.via,true],['N°:',h.numero,true],
      ['Persona di riferimento:',h.referente],['Telefono Cell.per avviso consegne:',h.telefono],['Telefono Cell. per avviso consegne:',h.telefono],
      ['E-mail',h.email,true],['Codice univoco:',h.sdi],['P.IVA:',h.piva],['C.Fiscale:',h.cf],['Annotazioni',h.note],['Annotazioni Cliente:',h.note]];
    var fatte={};
    celle.slice().sort(function(a,b){ return a.r-b.r||a.n-b.n; }).forEach(function(c){
      campi.forEach(function(k){
        /* indirizzo ed e-mail solo nel riquadro del cliente (il primo), non in quello del destinatario */
        if(c.t!==k[0] || !k[1] || (k[2]&&fatte[k[0]])) return;
        fatte[k[0]]=true;
        x=scrivi(x,c.ref,k[0]+' '+k[1]);
      });
    });
    return x;
  }

  function riempi(f,settimane,primaPagina,croci,pulito){
    var x=intestazione(pulito,f.celle), s=f.s, perBlocco=new Map(), vasi={};
    var cella={}; f.celle.forEach(function(c){ cella[c.ref]=c; });
    f.righe.forEach(function(r){
      var p=f.codici[r.codice];
      if(r.accessorio){ if(primaPagina) (vasi[r.codice]=vasi[r.codice]||[]).push(r); return; }
      var i=settimane.indexOf(r.sett); if(i<0) return;
      if(!perBlocco.has(p.b)) perBlocco.set(p.b,[]);
      perBlocco.get(p.b).push({r:r, riga:p.riga, i:i});
    });
    s.blocchi.forEach(function(b){
      settimane.forEach(function(w,i){ if(b.sett[i]) x=scrivi(x,b.sett[i].ref,'Sett. '+w); });
    });
    var totali=new Map(), prezziBlocco=new Map();
    perBlocco.forEach(function(lista,b){
      /* X in alto (o nella casella della sezione) sul formato usato; il formato va accanto alla
         quantità solo se con una X non si capirebbe, perché ce ne sono due diversi */
      var gruppi={}, segni={};
      lista.forEach(function(v){
        v.sez=b.sezioni.filter(function(z){ return z.riga<v.riga; }).pop();
        var tipo=/^Begoni/.test(v.r.serie)?'Begoni':/^Confetti/.test(v.r.serie)?'Confetti':'';
        var c=b.formati.filter(function(x){ return x.formato===+v.r.formato; });
        if(c.length>1) c=c.filter(function(x){ return tipo?x.testo.indexOf(tipo)>=0:!/Confetti|Begoni/.test(x.testo); });
        v.alto=v.sez?null:c[0]?c[0].riga:b.libera;
        v.gruppo=v.sez?'S'+v.sez.riga:v.i+'|'+tipo;
        (gruppi[v.gruppo]=gruppi[v.gruppo]||{})[v.r.formato]=true;
        if(v.alto && b.sett[v.i]) segni[b.sett[v.i].c+v.alto]=true;
        if(v.sez){ var k=v.sez.formati.indexOf(+v.r.formato); if(k>=0) croci.push({riga:v.sez.riga, colonna:b.n, casella:k}); }
      });
      Object.keys(segni).forEach(function(ref){ x=scrivi(x,ref,[{t:'X', stile:'<b/><sz val="12"/><rFont val="Arial"/>'}]); });
      lista.forEach(function(v){
        var r=v.r, col=b.sett[v.i]; if(!col) return;
        var previsto=v.sez?v.sez.formati.indexOf(+r.formato)>=0:!!v.alto;
        var misto=Object.keys(gruppi[v.gruppo]).length>1 || (r.scelta && !previsto);
        var q=r.om?(r.qta?r.qta+'+'+r.om+' om.':r.om+(r.om===1?' omaggio':' omaggi')):r.qta;
        if(misto) q=q+' x'+r.formato;
        x=scrivi(x,col.c+v.riga,q,chiaro(col.c+v.riga,x,typeof q!=='number'));
        totali.set(b,(totali.get(b)||0)+r.qta+r.om);
        if(r.qta && r.prezzo!=null){ var p=prezziBlocco.get(b)||[]; p.push(r); prezziBlocco.set(b,p); }
      });
    });
    Object.keys(vasi).forEach(function(codice){
      var p=f.codici[codice], d=descrizione(f,p.b,p.riga); if(!d) return;
      var q=vasi[codice].map(function(r){ return (r.qta+r.om)+' pz sett. '+r.sett+(r.om?' ('+r.om+' om.)':''); }).join(', ');
      x=scrivi(x,d.ref,[{t:d.grezzo.replace(/\s+$/,'')},{t:'  → '+q, stile:'<b/><sz val="9"/><color rgb="FFC00000"/><rFont val="Arial"/>'}]);
    });
    /* "Quantità Totale" e "Prezzo per 1000": uno per blocco, oppure uno solo per tutto il foglio */
    ['Quantità Totale:','Prezzo per 1'].forEach(function(etichetta){
      var l=f.celle.filter(function(c){ return c.t.indexOf(etichetta)===0; });
      l.forEach(function(c){
        var scelti=l.length===1?s.blocchi:s.blocchi.filter(function(b){ return c.n>=b.n && c.n<b.fine; });
        if(etichetta==='Quantità Totale:'){
          var t=scelti.reduce(function(n,b){ return n+(totali.get(b)||0); },0);
          if(t) x=scrivi(x,c.ref,'Quantità Totale: '+t);
        } else {
          /* i prezzi si scrivono nelle caselle accanto a "Prezzo per 1000", come fa l'agente */
          var righe=[]; scelti.forEach(function(b){ righe=righe.concat(prezziBlocco.get(b)||[]); });
          var qui=s.blocchi.filter(function(b){ return c.n>=b.n && c.n<b.fine; })[0];
          if(righe.length && qui && qui.sett.length){
            var ref=qui.sett[0].c+c.r;
            x=scrivi(x,ref,testoPrezzi(righe),chiaro(ref,x,'p'));
            x=unisciSettimane(qui,c.r,x);
          }
        }
      });
    });
    return x;
  }
  /* unisce le tre caselle delle settimane di una riga, se non lo sono già */
  function unisciSettimane(b,riga,x){
    var da=b.sett[0], a=b.sett[b.sett.length-1];
    var unita=(x.match(/<mergeCell ref="[A-Z]+\d+:[A-Z]+\d+"\/>/g)||[]).some(function(m){
      var p=m.match(/ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/);
      return +p[2]<=riga && +p[4]>=riga && colNum(p[1])<=a.n && colNum(p[3])>=da.n;
    });
    if(unita || da===a) return x;
    return x.replace(/<mergeCells count="(\d+)">/,function(m,n){ return '<mergeCells count="'+(+n+1)+'"><mergeCell ref="'+da.c+riga+':'+a.c+riga+'"/>'; });
  }
  /* quantità tutte uguali e ben leggibili (nel modello alcune caselle hanno caratteri piccoli o rossi):
     si tengono bordi e sfondo della cella e si cambia solo il carattere */
  function chiaro(ref,x,tipo){
    var k=tipo==='g'?3:tipo==='p'?2:tipo?1:0;   /* 0 numero, 1 testo, 2 riga dei prezzi, 3 foglio libero */
    var s=+(x.match(new RegExp('<c r="'+ref+'"[^>]*? s="(\\d+)"'))||[])[1]||0;
    var chiave=s+'|'+k;
    if(chiari[chiave]!=null) return chiari[chiave];
    if(fontQta==null){
      var f=stili.match(/<fonts count="(\d+)"[^>]*>/); fontQta=+f[1];
      stili=stili.replace(f[0],f[0].replace('count="'+f[1]+'"','count="'+(fontQta+4)+'"'));
      stili=stili.replace('</fonts>',[16,13,16,22].map(function(n){ return '<font><b/><sz val="'+n+'"/><color rgb="FF000000"/><name val="Arial"/><family val="2"/></font>'; }).join('')+'</fonts>');
    }
    var blocco=stili.match(/<cellXfs count="(\d+)">([\s\S]*?)<\/cellXfs>/), xf=blocco[2].match(/<xf\b[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g);
    var testa=xf[s].match(/^<xf\b[^>]*?(?=\/?>)/)[0].replace(/ apply(Alignment|Font)="[^"]*"/g,'').replace(/ fontId="\d+"/,' fontId="'+(fontQta+k)+'"');
    var nuovo=testa+' applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>';
    var n=+blocco[1];
    stili=stili.replace(blocco[0],function(){ return '<cellXfs count="'+(n+1)+'">'+blocco[2]+nuovo+'</cellXfs>'; });
    return chiari[chiave]=n;
  }
  function descrizione(f,b,riga){
    return f.celle.filter(function(c){ return c.r===riga && c.n>b.n && c.n<b.fine && c.t; }).sort(function(a,z){ return a.n-z.n; })[0];
  }

  /* copia di un foglio quando le settimane sono più di tre */
  function duplica(f,pagina,k){
    var indice=fogli.length, num=100+k, nome=(f.nome.slice(0,26)+' ('+pagina+')');
    var nuovo={nome:nome, percorso:'xl/worksheets/sheet'+num+'.xml', xml:f.xml, righe:f.righe};
    fogli.push(nuovo);
    var relPath=f.percorso.replace('worksheets/','worksheets/_rels/')+'.rels';
    attese.push(leggi(relPath).then(function(r){
      if(!r) return;
      var d=(r.match(/Target="\.\.\/drawings\/(drawing\d+)\.xml"/)||[])[1];
      if(d){
        r=r.replace('../drawings/'+d+'.xml','../drawings/drawing'+num+'.xml');
        return Promise.all([leggi('xl/drawings/'+d+'.xml'),leggi('xl/drawings/_rels/'+d+'.xml.rels')]).then(function(t){
          zip.file('xl/drawings/drawing'+num+'.xml',t[0]); if(t[1]) zip.file('xl/drawings/_rels/drawing'+num+'.xml.rels',t[1]);
          zip.file(nuovo.percorso.replace('worksheets/','worksheets/_rels/')+'.rels',r);
        });
      }
      zip.file(nuovo.percorso.replace('worksheets/','worksheets/_rels/')+'.rels',r);
    }));
    if(/<drawing /.test(f.xml)) tipi=tipi.replace('</Types>','<Override PartName="/xl/drawings/drawing'+num+'.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>');
    registra(nuovo,num,nome);
    var area=(wb.match(new RegExp('<definedName name="_xlnm.Print_Area" localSheetId="'+fogli.indexOf(f)+'"[^>]*>([\\s\\S]*?)</definedName>'))||[])[1];
    if(area) wb=wb.replace('</definedNames>','<definedName name="_xlnm.Print_Area" localSheetId="'+indice+'">'+xml("'"+nome+"'")+area.slice(area.lastIndexOf('!'))+'</definedName></definedNames>');
    return nuovo;
  }
  function registra(foglio,num,nome){
    tipi=tipi.replace('</Types>','<Override PartName="/'+foglio.percorso+'" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
    wbRels=wbRels.replace('</Relationships>','<Relationship Id="rId'+num+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+num+'.xml"/></Relationships>');
    wb=wb.replace('</sheets>','<sheet name="'+xml(nome)+'" sheetId="'+num+'" r:id="rId'+num+'"/></sheets>');
  }

  /* foglio in più con tutte le righe e i prezzi, per controllare i conti */
  function riepilogo(fuori){
    var n=+(stili.match(/<cellXfs count="(\d+)"/)||[])[1];
    var xf=function(fmt){ return '<xf numFmtId="'+fmt+'" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'; };
    if(/<numFmts count="\d+"/.test(stili)) stili=stili.replace(/<numFmts count="(\d+)">/,function(m,c){ return '<numFmts count="'+(+c+1)+'"><numFmt numFmtId="300" formatCode="#,##0.000"/>'; });
    else stili=stili.replace('<fonts','<numFmts count="1"><numFmt numFmtId="300" formatCode="#,##0.000"/></numFmts><fonts');
    stili=stili.replace(/<cellXfs count="\d+">/,'<cellXfs count="'+(n+2)+'">').replace('</cellXfs>',xf(300)+xf(4)+'</cellXfs>');
    var righe=[], h=ordine.intestazione;
    righe.push(['RIEPILOGO ORDINE — '+(h.codice?h.codice+' ':'')+(h.nome||'')+' — '+h.data]);
    if(h.note) righe.push(['Note: '+h.note]);
    righe.push([]);
    righe.push(['Settimana','Codice','Varietà','Serie','Formato','Contenitori','di cui omaggio','Piante / pezzi','€ a pianta','Importo €','Nel modulo']);
    var tot=0, cont=0, pz=0;
    ordine.righe.forEach(function(r){
      tot+=r.valore; cont+=r.accessorio?0:r.qta+r.om; pz+=r.piante;
      righe.push([r.sett,r.codice,r.nome,r.serie,r.accessorio?'pz':r.formato===8?'vaso 12':r.formato,r.qta+r.om,r.om||'',r.piante,r.prezzo==null?'da definire':{v:r.prezzo,s:n},{v:Math.round(r.valore*100)/100,s:n+1},fuori.indexOf(r)>=0?'NO: riga solo qui':'sì']);
    });
    righe.push(['','','TOTALE','','',cont,'',pz,'',{v:Math.round(tot*100)/100,s:n+1}]);
    righe.push(['','','Esclusi brevetti, supplementi, trasporto e IVA']);
    var corpo=righe.map(function(r,i){
      return '<row r="'+(i+1)+'">'+r.map(function(v,j){
        var ref=String.fromCharCode(65+j)+(i+1), s='';
        if(v&&typeof v==='object'){ s=' s="'+v.s+'"'; v=v.v; }
        return typeof v==='number'?'<c r="'+ref+'"'+s+'><v>'+v+'</v></c>':'<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
      }).join('')+'</row>';
    }).join('');
    var larghezze=[11,8,34,24,9,12,14,14,11,12,18];
    var x='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>'+
      larghezze.map(function(w,i){ return '<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>'; }).join('')+
      '</cols><sheetData>'+corpo+'</sheetData><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>';
    var f={nome:'Riepilogo prezzi', percorso:'xl/worksheets/sheet99.xml', xml:x, righe:[], riepilogo:true};
    fogli.push(f); registra(f,99,f.nome);
  }
}
var attese=[];

radice.ModelloRedFox={compila:function(JSZip,dati,ordine){ attese=[]; return compila(JSZip,dati,ordine); }};
})(typeof window!=='undefined'?window:globalThis);
