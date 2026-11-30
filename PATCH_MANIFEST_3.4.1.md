# Manifest patch Chrono Flow 3.4.1

Baseline: **Chrono Flow 3.4.0**  
Tipo: patch incrementale  
Scopo: scelta giornaliera esplicita in Home, modifica orari odierni e rimozione della commessa preselezionata.

## Comportamento consegnato

- La Home mostra per prima la domanda **“Da dove lavori oggi?”** con tre card: Ufficio, Casa e Trasferta.
- In assenza di una scelta effettiva, nessuna card è preselezionata e il resto della giornata rimane chiuso.
- La semplice apertura dell'app non crea, consuntiva o salva la giornata; quindi una domenica non viene compilata automaticamente.
- Le giornate già timbrate o consuntivate continuano ad aprirsi normalmente.
- Dalla Home è disponibile **“Modifica ingresso, pausa e uscita”**, con focus diretto all'editor degli orari della giornata.
- Una nuova registrazione attività parte senza commesse predefinite o recenti selezionate.
- Le allocazioni già salvate restano selezionate soltanto nel flusso di modifica della giornata.
- Cache, entry point e service worker sono versionati 3.4.1.

## File modificati

```text
index.html
package.json
src/app.js
src/day-source-of-truth.mjs
styles.css
sw.js
tests/authoritative-shell-bootstrap.test.mjs
tests/bootstrap-config-2.9.4.test.mjs
tests/import-graph-v3.0.5.test.mjs
tests/mobile-compatibility-v3.3.6.test.mjs
tests/projects-feature.test.mjs
tests/ui-restoration-v3.1.0.test.mjs
```

## File nuovi

```text
src/app.v3.4.1.mjs
sw.v3.4.1.js
tests/home-daily-entry-v3.4.1.test.mjs
docs/INSTALLAZIONE_PATCH_3.4.1.md
docs/TEST_REPORT_3.4.1.md
PATCH_MANIFEST_3.4.1.md
SHA256SUMS_3.4.1
```

## Esclusioni garantite

- `src/config.js` non è incluso e non viene modificato.
- Nessuna migration Supabase è richiesta o inclusa.
- Nessun dato utente è incluso.
- Nessuna tabella, policy o funzione database viene eliminata o riscritta.

## Verifica

- `npm test`: 223/223 test superati.
- `npm run check`: 18/18 controlli e test focalizzati superati.
