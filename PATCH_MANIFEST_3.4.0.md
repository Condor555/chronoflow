# Manifest patch Chrono Flow 3.4.0

Baseline: **Chrono Flow 3.3.2 allegata**  
Tipo: patch incrementale; contiene esclusivamente file nuovi o modificati rispetto alla baseline.  
Scopo: condivisione calendario persistente, verifica account sicura e inbox destinatario.

## File modificati

```text
index.html
package.json
src/app.js
src/calendar-sharing.v3.0.5.mjs
src/calendar-sharing-view.v3.0.5.mjs
styles.css
sw.js
tests/authoritative-shell-bootstrap.test.mjs
tests/bootstrap-config-2.9.4.test.mjs
tests/fixtures/settings-controls-3.2.0.json
tests/import-graph-v3.0.5.test.mjs
tests/projects-feature.test.mjs
tests/settings-accordion.test.mjs
tests/ui-restoration-v3.1.0.test.mjs
```

## File nuovi runtime

```text
src/app.v3.4.0.mjs
src/calendar-invitation-inbox.mjs
sw.v3.4.0.js
```

## Migration Supabase nuova

```text
supabase/migrations/20261130_340_secure_calendar_invitations.sql
```

La migration non elimina tabelle o dati. Aggiunge una colonna di associazione account, il ledger di rate limit e l’indice anti-duplicato; sostituisce in transazione le RPC di invito/inbox perché cambia il loro contratto restituito.

## Test nuovi

```text
tests/calendar-sharing-v3.4.0.test.mjs
tests/security-contract-v3.4.0.test.mjs
tests/e2e-calendar-sharing-live.mjs
```

## Documentazione nuova

```text
docs/INSTALLAZIONE_PATCH_3.4.0.md
docs/TEST_REPORT_3.4.0.md
PATCH_MANIFEST_3.4.0.md
SHA256SUMS_3.4.0
```

## Totale

- 14 file modificati
- 11 file nuovi
- 25 file complessivi nella patch

## Esclusioni garantite

- `src/config.js` non è incluso e non è stato modificato.
- Nessun file di dati è incluso.
- Nessuna migration precedente è modificata.
- Nessuna tabella di giornate, profili, commesse o allocazioni è eliminata o riscritta.
- Gli entry point e i service worker precedenti restano nella repository.

## Funzionamento consegnato

- verifica esatta dell’email dentro una RPC `SECURITY DEFINER`;
- nessun accesso client a `auth.users`;
- limite di 20 verifiche per ora e per utente autenticato;
- stato persistente `Utente non registrato` senza accesso attivo;
- stato persistente `In attesa` per account registrati;
- inbox in-app dopo login e riapertura PWA;
- azioni `Accetta` e `Rifiuta`;
- stati mittente `Attivo`, `Rifiutato`, `Revocato`, `Annullato` e `Scaduto`;
- annullamento invito, revoca accesso e reinvito;
- protezione da duplicati aperti sulla stessa email;
- aggiornamento su focus, riapertura e polling ogni 60 secondi;
- notifica locale PWA se il permesso dispositivo è concesso;
- calendario condiviso invariato in sola lettura.

## Verifica

- `npm run check`: 12/12 test superati.
- `npm test`: 214/214 test superati.
- runner live a due account incluso e sintatticamente validato.
- test live non eseguito nel workspace perché non erano disponibili credenziali autorizzate; vedere `docs/TEST_REPORT_3.4.0.md`.
