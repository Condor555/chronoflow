# Chrono Flow 3.4.3.2 — definitive bootstrap and notification correction

Baseline: 3.4.3 o 3.4.3.1  
Database: nessuna modifica

## Bootstrap

- percorso runtime/autenticazione 3.4.2 ripristinato integralmente;
- client Supabase 3.4.2 ripristinato integralmente;
- entry point semplice senza top-level await;
- fail-safe classic inline indipendente dai moduli;
- pagina recovery autonoma;
- worker/cache 3.4.3.2;
- verifica path/case/MIME e URL pubblicato.

## Notifiche

- badge numerico unico e accessibile;
- conteggio inviti pending deduplicati;
- conteggio del solo promemoria uscita corrente non risolto;
- aggiornamento dopo creazione, accetta/rifiuta, uscita, gestione manuale e apertura notifica;
- foreground, background e riconciliazione alla riapertura;
- fallback in-app con permesso negato/default/non supportato;
- nessuna duplicazione tra inviti e uscita.

## File runtime

- `index.html`
- `styles.css`
- `sw.js`
- `sw.v3.4.3.2.js`
- `bootstrap-recovery.html`
- `src/app.js`
- `src/app.v3.4.3.2.mjs`
- `src/supabase-client.v3.0.3.mjs`
- `src/calendar-invitation-inbox.mjs`
- `src/notification-center.v3.4.3.2.mjs`

## Non regressione

Conservate le funzioni stabilizzate: scelta luogo Home, modifica ingresso/pausa/uscita e assenza di commesse preselezionate da Home e Calendario.
