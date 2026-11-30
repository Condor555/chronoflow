# Installazione definitiva Chrono Flow 3.4.3.2

## Baseline

Patch incrementale applicabile sopra **3.4.3** oppure **3.4.3.1**. Nessuna migration database.

## File runtime da pubblicare nella stessa operazione

Sovrascrivere:

- `index.html`
- `styles.css`
- `sw.js`
- `src/app.js`
- `src/supabase-client.v3.0.3.mjs`
- `src/calendar-invitation-inbox.mjs`

Aggiungere:

- `bootstrap-recovery.html`
- `sw.v3.4.3.2.js`
- `src/app.v3.4.3.2.mjs`
- `src/notification-center.v3.4.3.2.mjs`

Non sovrascrivere `src/config.js`.

## Procedura statica esatta

1. Effettuare il backup della directory pubblicata.
2. Copiare tutti i file runtime sopra la root esistente rispettando esattamente maiuscole/minuscole.
3. Eliminare o invalidare la cache CDN/proxy per almeno:
   - `/index.html`
   - `/styles.css`
   - `/sw.js`
   - `/sw.v3.4.3.2.js`
   - `/src/app.v3.4.3.2.mjs`
   - `/src/app.js`
4. Verificare che il server restituisca:
   - `.html` → `text/html`;
   - `.css` → `text/css`;
   - `.js` e `.mjs` → un MIME JavaScript, per esempio `text/javascript` o `application/javascript`;
   - nessun redirect verso HTML per i file `.js/.mjs` mancanti.
5. Eseguire contro l'URL pubblicato:

   ```bash
   node tests/verify-static-deploy-v3.4.3.2.mjs https://HOST/PERCORSO_APP
   ```

6. Aprire direttamente, con cache busting:

   ```text
   https://HOST/PERCORSO_APP/index.html?bootstrap=3.4.3.2
   ```

7. Se appare ancora una shell precedente, aprire:

   ```text
   https://HOST/PERCORSO_APP/bootstrap-recovery.html
   ```

   e premere **Ripristina e riapri l’app**. La pagina rimuove solo service worker e Cache Storage Chrono Flow; non cancella i dati offline in `localStorage`.
8. Verificare in DevTools → Application:
   - worker attivo: `sw.v3.4.3.2.js`;
   - cache: `chrono-flow-v3.4.3.2-definitive-bootstrap`;
   - nessuna richiesta 404;
   - nessun errore “Expected a JavaScript module script but the server responded with a MIME type…”.

## Verifica bootstrap

- Sessione autenticata: chiudere e riaprire la PWA → Home.
- Sessione assente: profilo browser pulito → Login.
- Bloccare un `.mjs` o Supabase → entro 12 secondi appare “Avvio non completato”, mai loading infinito.
- Simulare `getSession()` o query pendente → stesso fail-safe.
- Browser senza supporto moduli → messaggio `nomodule` recuperabile.

## Verifica badge e notifiche

1. Invito calendario pending → badge `1`; accetta/rifiuta → badge torna a `0` salvo altre notifiche.
2. Giornata in corso con promemoria abilitato:
   - foreground al target → toast + badge;
   - background, permesso concesso → notifica sistema + badge;
   - permesso negato/default → toast/fallback + badge;
   - PWA sospesa o chiusa → alla riapertura il promemoria dovuto viene riconciliato e mostrato nel badge.
3. Registra uscita oppure usa **Segna il promemoria di uscita come gestito** → il promemoria non viene più contato.
4. Invito e uscita contemporanei → un solo badge con conteggio `2`, non due badge distinti.

## Rollback

Ripristinare i file dal backup precedente. Nessuna modifica al database deve essere annullata.
