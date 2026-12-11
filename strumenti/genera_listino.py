#!/usr/bin/env python3
"""Genera listino.js: prezzo per pianta di ogni articolo e formato, dal listino Red Fox 2026-2027.
Si usa la SECONDA fascia di quantità (intermedia) di ogni riga. Il listino è espresso per 1.000 talee.
Uso: python3 -I strumenti/genera_listino.py   (dalla radice del repository)"""
import json, re, sys

# prezzi per 1.000, seconda fascia
GERANI = {104: 230, 60: 230, 84: 250}      # zonale/edera 104, parigini 60 in cartone; 84 in alveare
GRAZIOSA = 330                             # Graziosa ed Elegance, da 60
OSTEO = 240
PETUNIE = {104: 290, 126: 290, 60: 320}    # petunie, calibrachoa, verbene
IMPATIENS = 220
DAHLIA = 270
GAROFANINI = {126: 260, 60: 600}           # da 60: miscele/Confetti
CONFETTI = 600
ICONIA = 360
PORTULACA = 250
DIPLADENIA = 460
HIBISCUS = 650
EUPHORBIA = {60: 490, 84: 500, 8: 1300}   # 60 in cartone, 84 in alveare, 8 = vaso 12 fiorito (sett. 12-24)
VASO_MEZZA = 1000                         # vaso 12 mezza coltura (sett. 5-8)
GARDEN = dict(bacopa=230, bidens=230, chamaesyce=280, coleus=250, crossandra=240, cuphea=260, delosperma=220,
              fuchsia=220, glechoma=230, ipomea=250, lantana=260, lobelia=260, lobularia=260, lysimachia=230,
              nemesia=250, plectranthus=240, sanvitalia=270, scaevola=270, senecio=310, tradescantia=310)

def specie(a, f):
    c, n, cod, serie = a['categoria'], a['descrizione'], a['codice'], a.get('serie') or ''
    if c == 'Euphorbia': return EUPHORBIA[f]
    if c.startswith('Gerani'): return GERANI[f]
    if c.startswith('Petunie'): return OSTEO if serie.startswith('Margarita') else PETUNIE[f]
    if c.startswith('Dahlie'): return IMPATIENS if serie in ('Petticoat', 'Magnum') else DAHLIA
    if c.startswith('Garofanini'): return GAROFANINI[f]
    if c.startswith('Graziosa'):
        if re.search('CONIA', n, re.I): return ICONIA
        if serie in ('Elegance', 'Graziosa', 'Profumata') or cod.startswith('243'): return GRAZIOSA
        return CONFETTI
    if c.startswith(('Calibrachoa', 'Verbene')): return PETUNIE[f]
    if c.startswith('Delosperma'): return GARDEN['delosperma']
    if c.startswith('Lantana'): return GARDEN['lantana']
    if c.startswith('Garden Collection'):
        if n.startswith('Sweetie'): return GARDEN['nemesia']
        if n.startswith('Caribbean'): return HIBISCUS
    if c.startswith(('Fuchsia', 'Coleus')):
        if cod.startswith('51'): return DIPLADENIA
        if n.startswith('Cupcake'): return PORTULACA
        for schema, nome in [(r'^Bahia', 'bacopa'), (r'^Bidy', 'bidens'), (r'^Bella', 'lobelia'), (r'^Glechoma', 'glechoma'),
                             (r'^Goldilocks', 'lysimachia'), (r'^Plectranthus', 'plectranthus'), (r'^Scala', 'scaevola'),
                             (r'^(Ballerina|Arroyo|Lago)', 'fuchsia'), (r'^(M\.S\.|S\.G\.|D\.T\.)', 'coleus'),
                             (r'^Tradescantia', 'tradescantia'), (r'^Mandala', 'senecio'), (r'^Crossandra', 'crossandra'),
                             (r'^(Bright ideas|FloraMia)', 'ipomea'), (r'^Cupheasy', 'cuphea'), (r'^Star Dust', 'chamaesyce'),
                             (r'^Yolo', 'lobularia'), (r'^Sunvy', 'sanvitalia')]:
            if re.search(schema, n): return GARDEN[nome]
    return None

def leggi(file):
    t = open(file, encoding='utf-8').read()
    return json.loads(t[t.index('{'):].rstrip().rstrip(';'))

D = leggi('data.js'); F = leggi('formati.js') if False else None
t = open('formati.js', encoding='utf-8').read(); F = json.loads(t[t.index('window.FORMATI=') + 15:].strip().rstrip(';'))
out, senza = {}, []
for a in D['articoli']:
    if a.get('accessorio'): continue
    prezzi = {str(f): specie(a, f) for f in F.get(a['codice'], [104])}
    if any(v is None for v in prezzi.values()): senza.append((a['codice'], a['categoria'], a['descrizione'])); continue
    out[a['codice']] = {f: round(v / 1000, 3) for f, v in prezzi.items()}
    if a['categoria'] == 'Euphorbia': out[a['codice']]['8m'] = VASO_MEZZA / 1000
open('listino.js', 'w', encoding='utf-8').write(
    '/* Listino Red Fox 2026-2027, talee radicate, fascia di quantità intermedia. EUR per pianta, per formato.\n'
    '   Generato da strumenti/genera_listino.py */\nwindow.LISTINO=' + json.dumps(out, separators=(',', ':'), sort_keys=True) + ';\n')
print('articoli con listino', len(out), 'senza', len(senza), senza[:20], file=sys.stderr)
