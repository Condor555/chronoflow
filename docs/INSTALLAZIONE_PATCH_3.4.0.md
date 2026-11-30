# Installazione Chrono Flow 3.4.0

Baseline richiesta: **Chrono Flow 3.3.2 allegata**.  
Tipo: patch incrementale con soli file nuovi o modificati.  
Obiettivo: inviti calendario persistenti, verifica account sicura, inbox in-app e accettazione/rifiuto.

## Ordine obbligatorio

1. Esegui prima la migration Supabase.
2. Verifica la migration.
3. Carica i file della patch su GitHub.
4. Attendi il deploy.
5. Aggiorna la PWA installata.
6. Esegui il collaudo con due account di test.

Non modificare `src/config.js`. Non cancellare tabelle, utenti o dati esistenti.

## 1. Backup Supabase

Prima della migration usa **Supabase Dashboard → Database → Backups** se il piano lo consente. In alternativa esegui un dump con Supabase CLI. Non pubblicare il dump su GitHub.

## 2. Supabase SQL Editor

Apri il progetto Supabase usato da Chrono Flow:

1. Vai in **SQL Editor**.
2. Crea una nuova query.
3. Copia integralmente il contenuto di:

```text
supabase/migrations/20261130_340_secure_calendar_invitations.sql
```

4. Premi **Run** una sola volta.
5. La query deve terminare senza errori.

La migration:

- aggiunge `invitee_user_id` agli inviti;
- aggiunge lo stato persistente `unregistered`;
- mantiene e riconcilia gli inviti già presenti;
- crea un limite server-side di 20 verifiche email/ora per utente autenticato;
- sostituisce in modo transazionale le RPC di invito/inbox con versioni sicure;
- non concede ai client accesso a `auth.users`;
- rimuove le scritture dirette del ruolo `authenticated` sulla tabella inviti;
- non modifica `profiles`, `work_days`, commesse, allocazioni o dati calendario personali.

### Verifica SQL

Esegui questa query separata dopo la migration:

```sql
select
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'cf_calendar_invitations'
      and column_name = 'invitee_user_id'
  ) as invitee_user_id_ok,
  to_regclass('public.cf_calendar_invite_rate_limits') is not null as rate_limit_ok,
  to_regprocedure('public.cf_invite_calendar_viewer(text)') is not null as invite_rpc_ok,
  to_regprocedure('public.cf_list_calendar_invitations()') is not null as inbox_rpc_ok;
```

Il risultato deve mostrare quattro valori `true`.

## 3. GitHub

Estrai lo ZIP. Dentro trovi una cartella `chronoflow-patch-3.4.0` contenente soltanto i file della patch.

### Metodo browser

1. Apri la repository GitHub di Chrono Flow.
2. Seleziona il branch pubblicato da GitHub Pages, normalmente `main`.
3. Carica **il contenuto** di `chronoflow-patch-3.4.0` nella root della repository, mantenendo esattamente le cartelle `src/`, `supabase/migrations/`, `tests/` e `docs/`.
4. Sovrascrivi i file omonimi.
5. Non eliminare gli entry point e i service worker delle versioni precedenti.
6. Verifica che `src/config.js` non compaia tra i file modificati.
7. Commit suggerito:

```text
Chrono Flow 3.4.0: inviti calendario persistenti e sicuri
```

### Metodo Git

Dalla root della repository:

```bash
unzip CHRONO_FLOW_PATCH_3.4.0.zip
cp -R chronoflow-patch-3.4.0/. ./
git status --short
git add index.html package.json styles.css sw.js sw.v3.4.0.js src tests docs supabase/migrations PATCH_MANIFEST_3.4.0.md SHA256SUMS_3.4.0
git commit -m "Chrono Flow 3.4.0: inviti calendario persistenti e sicuri"
git push origin main
```

Prima del commit, `git status --short` **non deve** mostrare `src/config.js`.

## 4. GitHub Pages e PWA

1. Attendi il completamento del workflow/deploy GitHub Pages.
2. Apri una volta il sito nel browser e verifica in DevTools/Network che `src/app.v3.4.0.mjs` e `sw.v3.4.0.js` rispondano `200`.
3. Chiudi completamente Chrono Flow e la PWA installata.
4. Riapri l’app con connessione attiva.
5. Se la build precedente resta visibile, ricarica la pagina una volta e riapri la PWA. Il nuovo worker usa una cache separata e rimuove le cache precedenti durante `activate`.

## 5. Collaudo manuale con due account reali

Usa due account Chrono Flow di test già registrati e confermati: **A (mittente)** e **B (destinatario)**. Non usare account personali di produzione per prove distruttive.

1. Con A, attiva **Impostazioni → Condivisione calendario**.
2. Inserisci un indirizzo certamente non registrato. Deve apparire `Utente non registrato`; nessun accesso deve essere creato.
3. Ricarica e riapri la PWA: lo stato deve restare visibile.
4. Inserisci l’email registrata di B. Deve apparire `In attesa`.
5. Ripeti lo stesso invito: non deve comparire una seconda riga.
6. Chiudi e riapri la PWA di B. L’inbox in-app deve mostrare mittente, calendario, informazioni condivise, `Accetta` e `Rifiuta`.
7. Rifiuta. A deve vedere `Rifiutato`; B non deve vedere il calendario.
8. A invita di nuovo B. B accetta. A deve vedere `Attivo`; B deve vedere il calendario in sola lettura.
9. A revoca. Il calendario deve scomparire per B e lo stato deve diventare `Revocato`.
10. Crea un altro invito in attesa e usa `Annulla invito`; B non deve più poterlo accettare.
11. Ripeti refresh, chiusura/riapertura e accesso da un secondo dispositivo.
12. Se le notifiche sono consentite sul dispositivo, un nuovo invito rilevato dall’app deve generare anche una notifica locale. L’inbox in-app deve funzionare anche con notifiche negate.

## 6. Test automatici

```bash
npm run check
npm test
```

Per il collaudo automatizzato contro un progetto Supabase reale, imposta le sei variabili descritte in `docs/TEST_REPORT_3.4.0.md`, poi esegui:

```bash
npm run test:calendar-live
```

Il runner usa soltanto i due account indicati e crea/annulla inviti di test; non deve essere eseguito contro account non autorizzati.
