# Chrono Flow 3.4.3.1 — bootstrap recovery hotfix

Baseline: **3.4.3**  
Tipo: patch correttiva incrementale  
Database: nessuna modifica

## Scopo esclusivo

Correggere il blocco permanente su “Verifica dell’accesso in corso…” introdotto dalla 3.4.3.

## File runtime

- `index.html`
- `sw.js`
- `sw.v3.4.3.1.js`
- `src/app.js`
- `src/app.v3.4.3.1.mjs`
- `src/bootstrap-session.v3.4.3.1.mjs`
- `src/supabase-loader.v3.4.3.1.mjs`
- `src/supabase-client.v3.0.3.mjs`

## Garanzie

- il pin Supabase inesistente non è più un import statico bloccante;
- lo spinner termina verso Home o Login per sessione valida, nessuna sessione, errore e timeout;
- il service worker si aggiorna prima del session restore;
- Home viene resa dai dati locali prima delle query remote;
- nessuna modifica alle funzioni 3.4.2 stabilizzate;
- restano gli hardening 3.4.3 non coinvolti nella regressione.

## Test

- 10 test bootstrap/hotfix;
- 13 test source-of-truth e allocazioni;
- syntax check dei file runtime correttivi;
- totale eseguito: 23 test, 23 superati, 0 falliti.
