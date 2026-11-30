# Chrono Flow 3.4.3 — patch completa di hardening

Baseline richiesta: **Chrono Flow 3.4.2**  
Tipo: patch incrementale sovrascrivibile  
Database: riporta la migration di sicurezza 3.4.0 come prerequisito idempotente; nessuna nuova tabella 3.4.3.

## Contenuto delle sette fasi

1. **Sincronizzazione offline e calendario condiviso**
   - una voce `work_days` esce dalla coda solo dopo l'upsert/delete della proiezione condivisa;
   - il servizio calendario viene inizializzato anche senza aver aperto la sezione Condivisi;
   - errori e timeout lasciano l'operazione recuperabile.
2. **Logout e dati locali**
   - flush congiunto delle code giornate e commesse;
   - avviso accessibile in presenza di modifiche pendenti;
   - nuova azione “Esci e rimuovi i dati da questo dispositivo”;
   - nessuna cancellazione locale se la sincronizzazione non è completata.
3. **Dipendenze e resilienza**
   - `@supabase/supabase-js` bloccato a `2.119.2`;
   - timeout 12 s, retry limitato e backoff sulle operazioni critiche;
   - messaggi backend non riconosciuti non vengono mostrati direttamente all'utente.
4. **Responsive 320–430 px e tastiera mobile**
   - hardening mirato per flex/grid, stringhe lunghe, dialog e tabelle;
   - nessun `overflow-x: hidden` globale;
   - altezza dialog collegata a `visualViewport` per la tastiera virtuale;
   - matrice Playwright inclusa per 320/360/375/390/430 px.
5. **Accessibilità**
   - tab calendario con `aria-controls`, `aria-labelledby`, roving `tabindex`, frecce, Home ed End;
   - ripristino focus dopo i render del calendario condiviso;
   - toast annunciato una sola volta e azioni persistenti fino ad azione/chiusura;
   - smooth scroll disattivato con `prefers-reduced-motion`.
6. **Suite autorevole**
   - gate `test:current` separato dai test storici in `tests/legacy`;
   - nuovo contratto `hardening-v3.4.3.test.mjs`;
   - gate browser separato `test:responsive`.
7. **Versionamento PWA e non regressione**
   - entry immutabile `app.v3.4.3.mjs`;
   - worker `sw.v3.4.3.js` e cache `chrono-flow-v3.4.3-hardening`;
   - conservati i test su Home giornaliera e commessa non preselezionata.

## File da sovrascrivere

- `index.html`
- `styles.css`
- `package.json`
- `manifest.webmanifest`
- `sw.js`
- `src/app.js`
- `src/calendar-sharing-view.v3.0.5.mjs`
- `src/supabase-client.v3.0.3.mjs`
- i moduli e test inclusi nella cartella patch

## File nuovi

- `sw.v3.4.3.js`
- `src/app.v3.4.3.mjs`
- `tests/hardening-v3.4.3.test.mjs`
- `tests/responsive-matrix-v3.4.3.mjs`

## File storici

I test in `tests/legacy/` sono conservati come riferimento, ma non contribuiscono al verdetto di rilascio 3.4.3.
