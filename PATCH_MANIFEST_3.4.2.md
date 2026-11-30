# Manifest patch Chrono Flow 3.4.2

Baseline: **Chrono Flow 3.4.1**  
Tipo: patch incrementale  
Scopo: eliminare definitivamente la preselezione commessa nei percorsi di nuova registrazione da Home e Calendario.

## File runtime modificati

```text
index.html
package.json
src/app.js
sw.js
```

## File runtime nuovi

```text
src/app.v3.4.2.mjs
src/allocation-dialog-policy.mjs
sw.v3.4.2.js
```

## Test modificati o nuovi

```text
tests/allocation-modal-v3.4.2.test.mjs
tests/e2e-home-calendar-allocation-v3.4.2.py
tests/authoritative-shell-bootstrap.test.mjs
tests/bootstrap-config-2.9.4.test.mjs
tests/home-daily-entry-v3.4.1.test.mjs
tests/import-graph-v3.0.5.test.mjs
tests/mobile-compatibility-v3.3.6.test.mjs
tests/projects-feature.test.mjs
tests/ui-restoration-v3.1.0.test.mjs
```

## Garanzie

- nuova registrazione da Home: zero commesse preselezionate e ricerca vuota;
- nuova registrazione dalla giornata nel Calendario: zero commesse preselezionate e ricerca vuota;
- chiusura/riapertura: nessuno stato transitorio conservato;
- allocazioni esistenti inizializzate solo tramite `Modifica` esplicita;
- creazione di una nuova assegnazione non elimina allocazioni precedenti;
- scelta Home e modifica orari consegnate in 3.4.1 restano operative;
- `src/config.js`, dati utente e database non vengono modificati.
