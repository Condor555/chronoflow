# Installazione Chrono Flow 3.4.3

## Prerequisiti

- installazione Chrono Flow 3.4.2 funzionante;
- backup della directory applicativa e del database;
- migration `20261130_340_secure_calendar_invitations.sql` già applicata oppure applicabile in modo idempotente;
- Node.js 20+ per il gate locale.

## Procedura

1. Arrestare la pubblicazione/deploy corrente.
2. Copiare il contenuto della cartella `chronoflow-patch-3.4.3/` sopra la root della 3.4.2, preservando `src/config.js`, icone e asset non presenti nella patch.
3. Verificare che `src/config.js` continui a contenere soltanto URL e publishable key previsti dalla baseline.
4. Eseguire:

   ```bash
   npm run check
   ```

5. Se la migration 3.4.0 non è ancora presente, applicare:

   ```text
   supabase/migrations/20261130_340_secure_calendar_invitations.sql
   ```

6. Pubblicare tutti i file, inclusi `sw.v3.4.3.js` e `src/app.v3.4.3.mjs`.
7. Aprire l'app online una volta e verificare in DevTools che il worker attivo sia `sw.v3.4.3.js`.
8. Chiudere e riaprire la PWA per confermare l'aggiornamento della shell.

## Gate browser responsive

Con Playwright disponibile:

```bash
npm install --no-save playwright
npx playwright install chromium
npm run test:responsive
```

Il gate controlla 320, 360, 375, 390 e 430 px su Home, Calendario, Riepilogo, Impostazioni e dialog Registra attività, includendo stringhe lunghe.

## Gate live Supabase

Configurare le variabili richieste dal test E2E esistente e lanciare:

```bash
npm run test:calendar-live
```

Usare due account di test dedicati. Il test live è separato dal gate locale perché crea e modifica inviti e accessi reali.

## Rollback

1. Ripristinare i file della 3.4.2.
2. Ripubblicare `sw.v3.4.2.js` e `src/app.v3.4.2.mjs`.
3. Non è necessario rimuovere la migration 3.4.0: la 3.4.3 non introduce una nuova migration database.
4. Evitare di cancellare le cache dati utente; la cache PWA verrà sostituita dal worker ripristinato.
