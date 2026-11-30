# Test report Chrono Flow 3.4.0

Data: 30 novembre 2026  
Baseline: snapshot Chrono Flow 3.3.2 allegato  
Ambito: condivisione calendario, sicurezza Supabase, persistenza inviti, inbox PWA.

## Risultato eseguito nel workspace

### Controlli statici e contratti mirati

Comando:

```bash
npm run check
```

Risultato:

```text
tests 12
pass 12
fail 0
```

Copertura mirata:

- normalizzazione email e singola RPC puntuale;
- stato `unregistered` persistente;
- protezione duplicati aperti;
- binding destinatario tramite UUID;
- fallback compatibile per inviti legacy;
- rate limit server-side;
- RLS e revoca delle scritture dirette;
- accettazione, rifiuto e revoca;
- inbox inizializzata dopo login;
- notifica locale deduplicata;
- presenza degli stati italiani nella UI.

### Suite di regressione completa

Comando:

```bash
npm test
```

Risultato:

```text
tests 214
pass 214
fail 0
cancelled 0
skipped 0
```

La suite comprende i test preesistenti di Home, Calendario personale, Riepilogo, Impostazioni, Commesse, service worker, privacy e condivisione, aggiornati soltanto dove il nuovo entry point 3.4.0 o il nuovo controllo notifiche lo richiedono.

### Runner live

Il file seguente è stato validato con `node --check`:

```text
tests/e2e-calendar-sharing-live.mjs
```

È stato verificato anche il blocco di sicurezza: senza credenziali il runner termina prima di effettuare richieste o modifiche.

## Limite esplicito del collaudo svolto

Nel workspace non erano disponibili le credenziali di due account di test né l’accesso autorizzato al progetto Supabase di produzione. Di conseguenza **il collaudo live con due account reali non è stato eseguito** e non viene dichiarato come superato.

La patch include un runner ripetibile che verifica sul progetto reale:

1. email registrata;
2. email non registrata;
3. invito persistente;
4. assenza di duplicati;
5. inbox destinatario;
6. rifiuto e mancata concessione accesso;
7. nuovo invito e accettazione;
8. calendario visibile dopo accettazione;
9. revoca e rimozione accesso;
10. annullamento di un invito in attesa.

## Esecuzione live autorizzata

Impostare in una shell locale, senza salvare valori nella repository:

```bash
export SUPABASE_URL='https://PROJECT.supabase.co'
export SUPABASE_ANON_KEY='...'
export CF_TEST_OWNER_EMAIL='account-a@example.it'
export CF_TEST_OWNER_PASSWORD='...'
export CF_TEST_RECIPIENT_EMAIL='account-b@example.it'
export CF_TEST_RECIPIENT_PASSWORD='...'
npm run test:calendar-live
```

Risultato atteso finale:

```json
{
  "registeredEmail": "ok",
  "unregisteredEmail": "ok",
  "persistence": "ok",
  "accepted": "ok",
  "rejected": "ok",
  "cancelled": "ok",
  "revoked": "ok",
  "duplicateProtection": "ok"
}
```

Non inserire password, URL privati o chiavi in file tracciati da Git. Il runner usa la chiave anon/publishable prevista dal client e le credenziali dei soli account di test; non richiede la service-role key.

## Notifiche PWA

La verifica automatica conferma il percorso applicativo e la deduplicazione. La consegna push quando l’app è completamente chiusa richiederebbe un servizio Web Push server-side e non viene simulata. Questa patch implementa il comportamento richiesto quando l’app rileva l’invito:

- inbox in-app sempre disponibile dopo login/riapertura;
- polling ogni 60 secondi mentre l’app è visibile;
- refresh su focus, `pageshow` e ritorno dalla sospensione;
- notifica locale tramite service worker se il permesso dispositivo è `granted`;
- nessuna falsa conferma di consegna per email non registrate.
