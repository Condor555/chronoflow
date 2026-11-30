# Installazione hotfix Chrono Flow 3.4.3.3

Baseline obbligatoria: **3.4.3.2**. Nessuna migration database.

## File runtime

Sovrascrivere:

- `index.html`
- `styles.css`
- `bootstrap-recovery.html`
- `sw.js`
- `src/app.js`
- `src/supabase-client.v3.0.3.mjs`

Aggiungere:

- `sw.v3.4.3.3.js`
- `src/app.v3.4.3.3.mjs`

Non sostituire `src/config.js`.

## Deploy GitHub Pages

1. Pubblicare tutti gli otto file nella stessa commit/deploy.
2. Verificare case esatto dei nomi.
3. Verificare direttamente:

   ```text
   https://condor555.github.io/chronoflow/src/config.js
   https://condor555.github.io/chronoflow/src/app.v3.4.3.3.mjs
   https://condor555.github.io/chronoflow/src/app.js?v=3.4.3.3
   https://condor555.github.io/chronoflow/src/supabase-client.v3.0.3.mjs?v=3.4.3.3
   https://condor555.github.io/chronoflow/sw.v3.4.3.3.js
   ```

4. `.js` e `.mjs` devono rispondere con MIME JavaScript, non HTML.
5. `src/config.js` deve esportare `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY`; non deve contenere password utente.
6. Eseguire dopo il deploy:

   ```bash
   node tests/verify-static-deploy-v3.4.3.3.mjs https://condor555.github.io/chronoflow
   ```

7. Aprire:

   ```text
   https://condor555.github.io/chronoflow/bootstrap-recovery.html
   ```

   La diagnostica deve mostrare tutti gli asset `OK`. Solo in quel caso il pulsante reindirizza.
8. Aprire `index.html?bootstrap=3.4.3.3` e verificare `data-build="3.4.3.3"`.

## Gate funzionale

- sessione esistente → Home senza watchdog;
- nessuna sessione → Login;
- login valido → `signInWithPassword` e Home;
- credenziali errate → messaggio auth, nessun bootstrap error;
- offline reale → messaggio offline, nessuna chiamata Supabase;
- rete online ma Supabase irraggiungibile → messaggio servizio auth, distinto dall'offline;
- logout → Login; nuovo login usa lo stesso client inizializzato;
- URL/history senza email, password o display-name.

## Sicurezza immediata

Le credenziali comparse in una query string devono essere considerate esposte a cronologia, screenshot e potenzialmente log intermedi. Cambiare immediatamente la password coinvolta e cancellare la cronologia contenente quell'URL. La hotfix impedisce nuove serializzazioni ma non può revocare copie già create.
