# Installazione Chrono Flow 3.4.2

## Baseline richiesta

Applicare questa patch **dopo Chrono Flow 3.4.1**. È incrementale e non contiene `src/config.js`, dati utente o migration Supabase.

## Installazione

1. Esegui un backup della repository corrente.
2. Estrai `CHRONO_FLOW_PATCH_3.4.2.zip`.
3. Copia il contenuto di `chronoflow-patch-3.4.2` nella root della repository, mantenendo `src/`, `tests/` e `docs/`.
4. Sovrascrivi i file omonimi.
5. Non sostituire né eliminare `src/config.js`.
6. Esegui:

```bash
npm test
npm run check
```

7. Pubblica e apri una volta la PWA online. `src/app.v3.4.2.mjs` e `sw.v3.4.2.js` forzano l'aggiornamento degli asset runtime.

## Collaudo manuale minimo

Eseguire sia da **Home** sia da **Calendario → giornata → Registra attività**:

1. aprire una nuova registrazione quando esistono già allocazioni per la giornata;
2. verificare ricerca vuota e zero checkbox selezionate;
3. digitare una ricerca, chiudere e riaprire: ricerca e selezioni devono essere nuovamente vuote;
4. premere invece `Modifica` su un'allocazione salvata: solo questo percorso deve inizializzare le selezioni esistenti;
5. chiudere la modifica e riaprire `Registra attività`: deve tornare vuoto;
6. aggiungere una nuova commessa e salvare: le allocazioni già presenti devono essere conservate.

## Database

Nessuna migration è richiesta. Schema, tabelle, dati e policy Supabase non vengono modificati.
