# Installazione Chrono Flow 3.4.1

## Baseline richiesta

Applicare questa patch **dopo Chrono Flow 3.4.0**. È una patch incrementale e non contiene `src/config.js`, dati utente o migration Supabase.

## Installazione

1. Esegui un backup della repository corrente.
2. Estrai `CHRONO_FLOW_PATCH_3.4.1.zip`.
3. Copia il contenuto della cartella `chronoflow-patch-3.4.1` nella root della repository, mantenendo le cartelle `src/`, `tests/` e `docs/`.
4. Sovrascrivi i file omonimi quando richiesto.
5. Non sostituire né cancellare `src/config.js`.
6. Esegui:

```bash
npm test
npm run check
```

7. Pubblica la repository aggiornata e apri una volta la PWA online. L'entry point `src/app.v3.4.1.mjs` e il service worker `sw.v3.4.1.js` aggiornano la cache automaticamente.

## Verifica manuale rapida

1. Accedi e apri **Oggi** in una giornata senza consuntivo: nessuna modalità deve essere selezionata e il calendario non deve cambiare.
2. Tocca **Ufficio**, **Casa** o **Trasferta**: solo a quel punto devono comparire timer e riepilogo della giornata.
3. Tocca **Modifica ingresso, pausa e uscita** e salva gli orari.
4. Tocca **Registra attività**: se la giornata non ha allocazioni, nessuna commessa deve risultare selezionata.
5. Riapri una giornata che ha già attività associate: le commesse esistenti devono restare disponibili in modifica.

## Database

Nessuna migration è richiesta. La patch non modifica schema, tabelle, dati o policy Supabase.
