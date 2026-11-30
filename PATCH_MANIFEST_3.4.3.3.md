# Chrono Flow 3.4.3.3 — GitHub Pages auth hotfix

Baseline: 3.4.3.2  
Database: nessuna modifica

## Correzione esatta

- import config corretto da `../config.js` a `./config.js`;
- risoluzione GitHub Pages: `/chronoflow/src/config.js`;
- guard submit classic pre-modulo;
- nessun campo credenziale serializzabile;
- sanificazione immediata URL/history;
- client Supabase inizializzato prima di abilitare Login;
- handler auth con valid/invalid/offline/network-error distinti;
- Home mostrata da cache prima delle query remote;
- completion watchdog esplicita per Home/Login/configurazione;
- recovery con diagnostica status/MIME/versione e senza loop su deploy rotto.

## File runtime

- `index.html`
- `styles.css`
- `bootstrap-recovery.html`
- `sw.js`
- `sw.v3.4.3.3.js`
- `src/app.js`
- `src/app.v3.4.3.3.mjs`
- `src/supabase-client.v3.0.3.mjs`

Badge, notifiche, hardening e funzioni stabilizzate 3.4.2 restano invariati.
