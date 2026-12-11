#!/usr/bin/env python3
"""Ricava i formati contenitore di ogni codice dal modulo d'ordine Red Fox (.xlsx).
Uso: python3 -I strumenti/genera_formati.py modulo.xlsx > formati.js"""
import zipfile, sys, re, json
import xml.etree.ElementTree as E
N = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
z = zipfile.ZipFile(sys.argv[1])
ss = [''.join(t.text or '' for t in si.iter(N+'t'))
      for si in E.fromstring(z.read('xl/sharedStrings.xml')).findall(N+'si')]
BLOCCHI = {1:'BHN', 2:'BIP', 3:'BHN', 4:'BHN', 5:'BHN', 6:'BGM', 7:'BIQ', 8:'BIP'}

def formati(foglio, col, titolo):
    if foglio == 1:
        if 'Grand Idols' in titolo: return [84]
        if 'Classic Sing' in titolo or 'Doppia talea' in titolo: return [60, 84]
        return [104, 84]
    if foglio == 2: return [104] if col == 'P' else [104, 60]
    if foglio == 3: return [84]
    if foglio == 4: return [60] if col == 'N' else [126]
    if foglio == 5: return [60]
    if foglio in (6, 7): return [126]
    if re.search(r'Coleus|Tradescantia|Senecio|Crossandra|Ipomea', titolo): return [84]
    if re.search(r'Lantana|Nemesia|Hibiscus|Cuphea|Chamaesyce|Lobularia|Sanvitalia', titolo): return [104]
    return None

out, conflitti = {}, []
for foglio, cols in BLOCCHI.items():
    root = E.fromstring(z.read('xl/worksheets/sheet%d.xml' % foglio))
    titoli = {c: '' for c in cols}
    for r in root.iter(N+'row'):
        celle = {}
        for c in r.findall(N+'c'):
            x = c.find(N+'v')
            if x is None: continue
            v = ss[int(x.text)] if c.get('t') == 's' else x.text
            celle[re.sub(r'\d', '', c.get('r'))] = ' '.join(v.split())
        for col in cols:
            i = ord(col)
            testo = ' '.join(celle.get(chr(i+k), '') for k in range(0, 7 if foglio == 8 else 6))
            cod = celle.get(col, '')
            if re.fullmatch(r'\d{5}', cod):
                if cod.startswith('9') and int(cod) >= 90000: continue   # vasetti
                f = formati(foglio, col, titoli[col])
                if f is None: continue
                if cod in out and out[cod] != f: conflitti.append((cod, out[cod], f))
                else: out[cod] = f
            elif re.search(r'Serie|Brev|Fori|Doppia|Coleus|Tradescantia|Lantana|Ipomea|Crossandra', cod):
                titoli[col] = testo
# Euphorbia milii: non è nel modulo, formati dal listino (60 in cartone, 84 in alveare, 8 = vaso 12)
for cod in '54002 54003 54004 54005 54006 54011 54012 54013 54014 54030 54031 54033'.split(): out[cod] = [60, 84, 8]
print('/* Formati (piante per contenitore) dal modulo d\'ordine Red Fox 2026/27. Generato da strumenti/genera_formati.py */')
print('window.FORMATI=' + json.dumps(out, separators=(',', ':'), sort_keys=True) + ';')
print('conflitti:', conflitti, file=sys.stderr)
