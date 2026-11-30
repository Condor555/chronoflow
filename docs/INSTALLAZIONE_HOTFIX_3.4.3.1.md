# Installazione hotfix Chrono Flow 3.4.3.1

## Baseline obbligatoria

Applicare esclusivamente sopra **Chrono Flow 3.4.3**. Non serve alcuna migration database.

## File runtime da copiare

Sovrascrivere:

- `index.html`
- `sw.js`
- `src/app.js`
- `src/supabase-client.v3.0.3.mjs`

Aggiungere:

- `sw.v3.4.3.1.js`
- `src/app.v3.4.3.1.mjs`
- `src/bootstrap-session.v3.4.3.1.mjs`
- `src/supabase-loader.v3.4.3.1.mjs`

`package.json`, `tests/` e `docs/` servono per verifica e tracciabilità.

## Procedura esatta

1. Fare un backup della directory 3.4.3.
2. Estrarre lo ZIP nella root dell'app, mantenendo la struttura delle cartelle.
3. Non modificare né sovrascrivere `src/config.js`.
4. Pubblicare tutti gli otto file runtime elencati sopra nella stessa operazione.
5. Verificare lato server che questi URL restituiscano 200:
   - `index.html`
   - `sw.v3.4.3.1.js`
   - `src/app.v3.4.3.1.mjs`
   - `src/app.js?v=3.4.3.1`
   - `src/bootstrap-session.v3.4.3.1.mjs`
   - `src/supabase-loader.v3.4.3.1.mjs`
6. Aprire l'app **online** in una scheda normale.
7. Eseguire una ricarica completa. Se la PWA era aperta durante il deploy, chiuderla e riaprirla una volta per consentire l'attivazione del worker `sw.v3.4.3.1.js`.
8. Verificare in DevTools → Application → Service Workers che il worker attivo sia `sw.v3.4.3.1.js` e la cache sia `chrono-flow-v3.4.3.1-bootstrap-recovery`.

## Verifica locale

Dalla root dell'app:

```bash
npm run check:hotfix
```

## Collaudo obbligatorio

### Sessione già autenticata

1. Accedere con un account di test.
2. Chiudere completamente la PWA.
3. Riaprirla.
4. Risultato: lo spinner deve essere abbandonato verso Home. In assenza temporanea di rete, Home deve apparire usando la cache locale e mostrare lo stato offline.

### Sessione non autenticata

1. Uscire dall'account oppure usare un profilo browser pulito.
2. Aprire la PWA.
3. Risultato: lo spinner deve essere abbandonato verso Login.

### Errori e timeout

1. Bloccare temporaneamente la richiesta al modulo Supabase o simulare una rete sospesa.
2. Risultato: entro il watchdog viene mostrato Login con un messaggio; lo spinner non resta visibile.
3. Ripristinare la rete e ricaricare: il login deve tornare utilizzabile.

## Rollback

Ripristinare gli otto file runtime dal backup 3.4.3 e ripubblicare `index.html`. Non modificare database, dati locali o `src/config.js`.
