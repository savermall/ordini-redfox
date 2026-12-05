# Red Fox — Portale ordini

Sito statico. Pagine: `index.html` (Portale Agenti), `primavera.html` (ordine primavera, con `app.js`), `poinsettia.html` (in preparazione), `admin.html` (pannello primavera). Stile unico in `style.css`. `commissione.js` genera riepilogo, PDF ed Excel in formato copia commissione (un blocco per settimana).

| File | Contenuto |
|---|---|
| `data.js` | catalogo; `foto` in `img/f/`, `fotoInd` = foto indicativa (non abbinata per codice) |
| `formati.js` | piante per contenitore, generato dal modulo d'ordine (`strumenti/genera_formati.py`) |
| `modifiche.js` | prezzi di listino, disponibilità e foto esportati dal pannello |
| `listino.js` | listino 2026-27, fascia intermedia, per formato (`strumenti/genera_listino.py`) |
| `agenti.js` | clienti e prezzi 2025-26 di ogni agente, cifrati con la sua password (`strumenti/crea_accessi.mjs`); sono i prezzi dell'anno precedente, usati senza ricarichi |
| `accesso.js` | schermata di accesso; decifra nel browser i dati del solo agente che entra |
| `clienti.html` | "I miei clienti" |

I file in chiaro e le password stanno fuori dal repository.

## Foto
WebP 480×360, sfondo bianco. Per sostituirne una usare il pannello, oppure salvare `img/f/<codice>.webp` e aggiornare `data.js`.

## Pubblicare le modifiche del pannello
Estrarre `redfox-modifiche.zip` nella radice del repository, poi commit e push.
