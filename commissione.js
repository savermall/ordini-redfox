/* Copia commissione: l'ordine diviso per settimana di consegna.
   Stesso modello per il riepilogo a video, la stampa, il PDF e l'Excel. */
(function(){
'use strict';

function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function intero(n){ return n.toLocaleString('it-IT'); }
function euro(n){ return n.toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2})+' €'; }
function unit(n){ return n==null?'da definire':n.toLocaleString('it-IT',{minimumFractionDigits:3,maximumFractionDigits:4})+' €'; }
function ordSett(k){ var p=k.split('/').map(Number); return p[1]*100+p[0]; }
function conta(n,uno,tanti){ return intero(n)+' '+(n===1?uno:tanti); }

/* voci: [{r: riga d'ordine, x: risultato di calcola(r)}] ; categorie: nomi nell'ordine del catalogo */
function modello(voci, categorie){
  var per={};
  var righe=voci.map(function(v){
    var r=v.r, x=v.x, a=x.a;
    var m={sett:r.sett, codice:r.codice, nome:a.nome, serie:a.serie||'', categoria:a.categoria, acc:!!a.accessorio,
      formato:a.accessorio?'pz':r.formato, prezzo:x.prezzo, fonte:x.da, q:r.qta, om:x.om,
      piante:x.piante||x.pezzi, pianteOm:x.pianteOm||x.pezziOm, valore:x.valore, valoreOm:x.valoreOm};
    (per[r.sett]=per[r.sett]||[]).push(m); return m;
  });
  var settimane=Object.keys(per).sort(function(a,b){ return ordSett(a)-ordSett(b); }).map(function(s){
    per[s].sort(function(a,b){ return categorie.indexOf(a.categoria)-categorie.indexOf(b.categoria) || a.serie.localeCompare(b.serie) || a.codice.localeCompare(b.codice); });
    return {sett:s, righe:per[s], tot:somma(per[s])};
  });
  return {settimane:settimane, totale:somma(righe)};
}
function somma(righe){
  var t={righe:righe.length,cont:0,contOm:0,piante:0,pianteOm:0,vasi:0,vasiOm:0,valore:0,valoreOm:0,nd:0};
  righe.forEach(function(m){
    if(m.acc){ t.vasi+=m.piante; t.vasiOm+=m.pianteOm; } else { t.cont+=m.q+m.om; t.contOm+=m.om; t.piante+=m.piante; t.pianteOm+=m.pianteOm; }
    t.valore+=m.valore; t.valoreOm+=m.valoreOm; if(m.prezzo==null && m.q) t.nd++;
  });
  return t;
}
/* "+1" solo se l'omaggio si aggiunge a contenitori pagati; se c'è solo quello, "1 omaggio" */
function omaggio(om, pagati){ return !om?'':pagati?'+'+om:om+(om===1?' omaggio':' omaggi'); }
function quantita(t){
  var p=[];
  if(t.cont) p.push(conta(t.cont,'contenitore','contenitori'),intero(t.piante)+' piante');
  if(t.vasi) p.push(conta(t.vasi,'vasetto','vasetti'));
  return p.join(' · ');
}
function noteTotali(t){
  var p=[];
  if(t.contOm||t.vasiOm) p.push('Di cui in omaggio: '+(t.contOm?conta(t.contOm,'contenitore','contenitori')+' ('+intero(t.pianteOm)+' piante)':'')+(t.contOm&&t.vasiOm?' + ':'')+(t.vasiOm?conta(t.vasiOm,'vasetto','vasetti'):'')+(t.valoreOm?', valore '+euro(t.valoreOm):'')+'.');
  p.push('Importi esclusi brevetti, supplementi, trasporto e IVA.'+(t.nd?' Alcuni articoli non hanno ancora un prezzo.':''));
  return p;
}
function totaleTesto(t){ return 'Totale ordine: '+quantita(t)+' · '+euro(t.valore); }
function datiCliente(i){
  return [['Cliente',i.cliente],['Codice cliente',i.codice],['Destinatario',i.destinatario],['Persona di riferimento',i.referente],['Cellulare consegna',i.telefono]].filter(function(r){ return r[1]; });
}
function valoreRiga(m){ return m.prezzo==null&&m.q?'—':m.q?euro(m.valore):'omaggio'; }

/* ---------- HTML (riepilogo a video e stampa) ---------- */
function html(M, info){
  var h='<div class="commissione"><div class="com-testa"><div class="com-titolo"><img src="img/logo-dummenorange.svg" alt="Dümmen Orange"><div><b>RED FOX · Copia commissione</b><span>Ordine Primavera '+esc(info.stagione)+'</span></div></div><div class="com-agente">Agente: <b>'+esc(info.agente)+'</b><br>Data: <b>'+esc(info.data)+'</b></div></div>';
  var d=datiCliente(info);
  h+='<dl class="com-cliente">'+(d.length?d.map(function(r){ return '<div><dt>'+r[0]+'</dt><dd>'+esc(r[1])+'</dd></div>'; }).join(''):'<div><dt>Cliente</dt><dd>Da scegliere</dd></div>')+'</dl>';
  M.settimane.forEach(function(w){
    var t=w.tot;
    h+='<section class="com-sett"><header><div><h3>Settimana '+esc(w.sett)+'</h3><span>consegna dal '+esc(info.giorno(w.sett))+'</span></div><div class="com-sett-tot"><b>'+euro(t.valore)+'</b><span>'+quantita(t)+'</span></div></header>';
    h+='<table><thead><tr><th class="sx tel-no">Codice</th><th class="sx">Varietà</th><th class="tel-no">Fori</th><th>Cont.</th><th><span class="tel-no">Omaggio</span><span class="solo-tel">Om.</span></th><th>Piante</th><th class="tel-no">€ unit.</th><th>Valore</th></tr></thead><tbody>';
    var cat=null;
    w.righe.forEach(function(m){
      if(m.categoria!==cat){ cat=m.categoria; h+='<tr class="com-cat"><td colspan="8">'+esc(cat)+'</td></tr>'; }
      h+='<tr><td class="sx tel-no">'+m.codice+'</td><td class="sx nome-col">'+esc(m.nome)+'<small><span class="solo-tel">'+m.codice+' · </span>'+esc(m.serie)+'<span class="solo-tel">'+(m.serie?' · ':'')+(m.acc?'pz':nomeFormato(m.formato))+' · '+unit(m.prezzo)+'</span></small></td>'+
        '<td class="tel-no">'+(m.formato===8?'vaso 12':m.formato)+'</td><td class="qta">'+(m.q||'–')+'</td><td class="om">'+(m.om?'<em>'+omaggio(m.om,m.q)+'</em>':'')+'</td><td>'+intero(m.piante)+(m.acc?' pz':'')+'</td><td class="tel-no">'+unit(m.prezzo)+'</td><td class="val-col">'+valoreRiga(m)+'</td></tr>';
    });
    h+='</tbody><tfoot><tr><td class="sx tel-no"></td><td class="sx">Totale settimana '+esc(w.sett)+'</td><td class="tel-no"></td><td>'+(t.cont?t.cont-t.contOm:'')+'</td><td class="om">'+(t.contOm?'<em>'+omaggio(t.contOm,t.cont-t.contOm)+'</em>':'')+'</td><td>'+(t.cont?intero(t.piante):'')+(t.vasi?(t.cont?' + ':'')+intero(t.vasi)+' pz':'')+'</td><td class="tel-no"></td><td>'+euro(t.valore)+'</td></tr></tfoot></table></section>';
  });
  if(M.settimane.length>1){
    h+='<section class="com-riep"><h4>Riepilogo consegne</h4><table><thead><tr><th class="sx">Settimana</th><th>Cont.</th><th>Omaggio</th><th>Piante</th><th>Valore</th></tr></thead><tbody>'+
      M.settimane.map(function(w){ var t=w.tot; return '<tr><td class="sx">'+esc(w.sett)+' <small>dal '+esc(info.giorno(w.sett))+'</small></td><td>'+(t.cont-t.contOm)+'</td><td>'+omaggio(t.contOm,t.cont-t.contOm)+'</td><td>'+intero(t.piante)+(t.vasi?' + '+intero(t.vasi)+' pz':'')+'</td><td>'+euro(t.valore)+'</td></tr>'; }).join('')+'</tbody></table></section>';
  }
  h+='<div class="com-totale"><div><span>Totale ordine</span><small>'+quantita(M.totale)+'</small></div><b>'+euro(M.totale.valore)+'</b></div>'+noteTotali(M.totale).map(function(n){ return '<p class="com-nota">'+esc(n)+'</p>'; }).join('');
  if(info.note) h+='<p class="com-note"><b>Note:</b> '+esc(info.note).replace(/\n/g,'<br>')+'</p>';
  h+='<div class="com-firme"><span>Firma del cliente</span><span>Firma dell’agente</span></div></div>';
  return h;
}

/* ---------- PDF (jsPDF + autotable), A4 verticale ---------- */
/* i font standard del PDF coprono solo l'alfabeto occidentale */
function p(s){ return String(s==null?'':s).replace(/[’‘´`]/g,"'").replace(/[“”]/g,'"').replace(/[—–]/g,'-').replace(/…/g,'...'); }
function pdf(M, info, logo){
  var doc=new window.jspdf.jsPDF({orientation:'portrait',unit:'mm',format:'a4'});
  var W=210, H=297, L=11, U=W-2*L, verde=[18,39,28], arancio=[232,74,0], grigio=[100,108,102], chiaro=[230,241,234], linea=[222,218,206];
  function colore(c){ doc.setTextColor(c[0],c[1],c[2]); }
  function testo(s,x,y,o){ o=o||{}; doc.setFont('helvetica',o.b?'bold':'normal'); doc.setFontSize(o.s||9); colore(o.c||verde); doc.text(p(s),x,y,o.a?{align:o.a}:undefined); }
  var y=11;
  if(logo) doc.addImage(logo,'PNG',L,y,44,7.7,undefined,'FAST');
  testo('Agente: '+info.agente,W-L,y+3,{a:'right',c:grigio,s:8.5});
  testo('Data: '+info.data,W-L,y+7.5,{a:'right',c:grigio,s:8.5});
  y+=16; testo('RED FOX - Copia commissione',L,y,{b:true,s:15});
  testo('Ordine Primavera '+info.stagione,L,y+5,{c:grigio});
  y+=9;
  /* riquadro cliente */
  var d=datiCliente(info);
  if(d.length){
    var righe=Math.ceil(d.length/2), alto=righe*9+3;
    doc.setFillColor(244,242,236); doc.roundedRect(L,y,U,alto,2,2,'F');
    d.forEach(function(r,i){
      var x=L+4+(i%2)*(U/2), yy=y+5+Math.floor(i/2)*9;
      testo(r[0].toUpperCase(),x,yy,{c:grigio,s:6.5,b:true});
      testo(doc.splitTextToSize(p(r[1]),U/2-8)[0],x,yy+4.2,{b:true,s:9.5});
    });
    y+=alto+5;
  } else y+=3;
  var stile={font:'helvetica',fontSize:8,cellPadding:{top:1.5,bottom:1.5,left:1.6,right:1.6},textColor:verde,lineColor:linea,lineWidth:{bottom:.15},valign:'middle',halign:'right'};
  var col={0:{cellWidth:13,halign:'left'},1:{halign:'left'},2:{cellWidth:28,halign:'left',textColor:grigio},3:{cellWidth:10},4:{cellWidth:11,fontStyle:'bold'},5:{cellWidth:18},6:{cellWidth:19},7:{cellWidth:17},8:{cellWidth:19}};
  M.settimane.forEach(function(w){
    var t=w.tot;
    if(y>H-52){ doc.addPage(); y=13; }
    var body=[], cat=null;
    w.righe.forEach(function(m){
      if(m.categoria!==cat){ cat=m.categoria; body.push([{content:p(cat),colSpan:9,styles:{fontStyle:'bold',fillColor:chiaro,halign:'left',textColor:verde}}]); }
      body.push([m.codice,p(m.nome),p(m.serie),m.formato===8?'vaso 12':String(m.formato),m.q?String(m.q):'-',
        m.om?{content:omaggio(m.om,m.q),styles:{textColor:arancio,fontStyle:'bold'}}:'', intero(m.piante)+(m.acc?' pz':''), unit(m.prezzo), p(valoreRiga(m))]);
    });
    var titolo={fillColor:verde,textColor:255,fontStyle:'bold'};
    doc.autoTable({startY:y, margin:{left:L,right:L,top:13,bottom:13}, theme:'plain', styles:stile, columnStyles:col, rowPageBreak:'avoid', showFoot:'lastPage',
      head:[[{content:'Settimana '+w.sett+'    consegna dal '+p(info.giorno(w.sett)),colSpan:5,styles:Object.assign({fontSize:11,halign:'left',cellPadding:2.6},titolo)},
             {content:p(quantita(t).replace(/ contenitor[ei]/,' cont.'))+'    '+euro(t.valore),colSpan:4,styles:Object.assign({fontSize:9,halign:'right',cellPadding:2.6},titolo)}],
            ['Codice','Varietà','Serie','Fori','Cont.','Omaggio','Piante','€ unit.','Valore'].map(function(n,i){ return {content:n,styles:{fontSize:6.8,fontStyle:'bold',textColor:grigio,halign:i<3?'left':'right',lineWidth:{bottom:.4}}}; })],
      body:body,
      foot:[[{content:'Totale settimana '+w.sett,colSpan:4,styles:{halign:'left'}}, t.cont?String(t.cont-t.contOm):'', omaggio(t.contOm,t.cont-t.contOm), (t.cont?intero(t.piante):'')+(t.vasi?(t.cont?' + ':'')+intero(t.vasi)+' pz':''), '', euro(t.valore)]],
      footStyles:{fillColor:[244,242,236],textColor:verde,fontStyle:'bold',halign:'right'}});
    y=doc.lastAutoTable.finalY+5;
  });
  var noteFisse=noteTotali(M.totale).length*4.3, chiusura=19+noteFisse+22+(info.note?10:0);
  if(M.settimane.length>1){
    var altoRiep=12+M.settimane.length*5.4;
    if(y+altoRiep+chiusura>H-8 && altoRiep+chiusura<H-30){ doc.addPage(); y=13; }
    testo('Riepilogo consegne',L,y+3,{b:true,s:11}); y+=5;
    doc.autoTable({startY:y, margin:{left:L,right:L,top:13,bottom:13}, theme:'plain', styles:stile, rowPageBreak:'avoid',
      columnStyles:{0:{halign:'left'}},
      head:[['Settimana','Contenitori','Omaggio','Piante','Valore'].map(function(n,i){ return {content:n,styles:{fontSize:6.8,textColor:grigio,halign:i?'right':'left',lineWidth:{bottom:.4}}}; })],
      body:M.settimane.map(function(w){ var t=w.tot; return [p(w.sett+'  -  dal '+info.giorno(w.sett)),String(t.cont-t.contOm),omaggio(t.contOm,t.cont-t.contOm),intero(t.piante)+(t.vasi?' + '+intero(t.vasi)+' pz':''),euro(t.valore)]; })});
    y=doc.lastAutoTable.finalY+5;
  }
  var note=noteTotali(M.totale), testoNote=[];
  if(info.note){ doc.setFontSize(9); testoNote=doc.splitTextToSize(p('Note: '+info.note),U); }
  if(y+16+note.length*4.3+Math.min(testoNote.length,8)*4.2+22>H-8){ doc.addPage(); y=13; }
  doc.setFillColor(verde[0],verde[1],verde[2]); doc.roundedRect(L,y,U,14,2,2,'F');
  testo('TOTALE ORDINE',L+5,y+5.6,{c:[255,255,255],b:true,s:9});
  testo(quantita(M.totale),L+5,y+10.4,{c:[200,222,210],s:8.5});
  testo(euro(M.totale.valore),W-L-5,y+9.4,{c:[255,255,255],b:true,s:16,a:'right'});
  y+=19;
  note.forEach(function(n){ testo(n,L,y,{c:grigio,s:8}); y+=4.3; });
  if(testoNote.length){ y+=2; testoNote.forEach(function(r){ if(y>H-12){ doc.addPage(); y=14; } testo(r,L,y,{s:9}); y+=4.2; }); }
  if(y+20>H-8){ doc.addPage(); y=14; }
  y+=16; doc.setDrawColor(grigio[0],grigio[1],grigio[2]); doc.setLineWidth(.2); doc.line(L,y,L+75,y); doc.line(W-L-75,y,W-L,y);
  testo('Firma del cliente',L,y+4,{c:grigio,s:8}); testo("Firma dell'agente",W-L-75,y+4,{c:grigio,s:8});
  var pagine=doc.getNumberOfPages();
  for(var g=1;g<=pagine;g++){ doc.setPage(g); testo((info.cliente?info.cliente+'  -  ':'')+'pagina '+g+' di '+pagine,W-L,H-5,{a:'right',c:grigio,s:7.5}); }
  return doc;
}

/* ---------- Excel: stessa divisione per settimana, con numeri veri ---------- */
function excel(M, info){
  var a=[['RED FOX - COPIA COMMISSIONE - Ordine Primavera '+info.stagione],['Agente',info.agente],['Data',info.data]]
    .concat(datiCliente(info), info.note?[['Note',info.note]]:[]);
  M.settimane.forEach(function(w){
    var t=w.tot;
    a.push([],['SETTIMANA '+w.sett,'consegna dal '+info.giorno(w.sett)]);
    a.push(['CODICE','VARIETÀ','SERIE','FORI','CONT. A PAGAMENTO','CONT. OMAGGIO','PIANTE/PEZZI','€ UNITARIO','VALORE €']);
    w.righe.forEach(function(m){ a.push([m.codice,m.nome,m.serie,m.formato===8?'vaso 12':m.formato,m.q,m.om||'',m.piante,m.prezzo==null?'da definire':m.prezzo,Number(m.valore.toFixed(2))]); });
    a.push(['TOTALE SETTIMANA',t.vasi?'piante, più '+t.vasi+' vasetti':'piante','','',t.cont-t.contOm,t.contOm||'',t.piante,'',Number(t.valore.toFixed(2))]);
  });
  var T=M.totale;
  a.push([],['RIEPILOGO CONSEGNE'],['SETTIMANA','CONT. A PAGAMENTO','CONT. OMAGGIO','PIANTE','VASETTI','VALORE €']);
  M.settimane.forEach(function(w){ var t=w.tot; a.push([w.sett,t.cont-t.contOm,t.contOm,t.piante,t.vasi,Number(t.valore.toFixed(2))]); });
  a.push(['TOTALE ORDINE',T.cont-T.contOm,T.contOm,T.piante,T.vasi,Number(T.valore.toFixed(2))],['Importi esclusi brevetti, supplementi, trasporto e IVA']);
  return {righe:a, larghezze:[19,28,20,10,19,15,14,12,12]};
}

window.Commissione={modello:modello, html:html, pdf:pdf, excel:excel, quantita:quantita, totaleTesto:totaleTesto, noteTotali:noteTotali};
})();
