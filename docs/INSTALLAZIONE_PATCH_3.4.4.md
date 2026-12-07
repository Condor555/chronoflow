# Installazione Chrono Flow 3.4.4

## Prerequisito

Applicare questa patch sopra la versione attualmente funzionante che include già la patch **Pausa pranzo**.

## Pubblicazione

In una singola commit, mantenendo i percorsi originali, sostituire esclusivamente:

1. `index.html`
2. `styles.css`
3. `src/app.js`
4. `src/calculations.mjs`
5. `src/project-allocation-policy.mjs`

Non sostituire altri file. In particolare, non modificare:

- `src/config.js`;
- `src/supabase-client.v3.0.3.mjs`;
- `src/app.v3.4.3.3.mjs`;
- `sw.js` e `sw.v3.4.3.3.js`;
- `bootstrap-recovery.html`;
- file di autenticazione o notifiche.

Non è richiesta alcuna migration SQL.

## Dopo il deploy

1. Attendere il completamento di GitHub Pages.
2. Aprire Chrono Flow online.
3. Eseguire una ricarica completa oppure chiudere e riaprire la PWA.
4. Non cancellare dati sito o `localStorage`.

## Collaudo minimo

### Buoni pasto

1. Aprire `Impostazioni → Buoni pasto`.
2. Provare `0`, `1`, `2` e un altro valore.
3. Salvare e riaprire l'app.
4. Verificare nel Riepilogo che il periodo di competenza cambi correttamente.

### Commessa automatica di oggi

1. Registrare l'ingresso.
2. Selezionare una commessa con ripartizione automatica.
3. Lasciare aperta la Home fino al cambio del minuto.
4. Verificare che il tempo allocato aumenti insieme al lavorato.
5. Con uscita automatica Smart attiva, verificare che il conteggio si fermi e che alla riapertura conservi il valore finale.

### Modifica di una giornata passata

1. Aprire una giornata dal Calendario.
2. Modificare un'attività esistente.
3. Selezionare `Ore e minuti manuali`.
4. Inserire, per esempio, `7` ore e `36` minuti.
5. Salvare e verificare che venga mostrato `7:36`.

## Rollback

Per annullare la patch, ripristinare gli stessi cinque file dalla precedente patch Pausa pranzo. Nessun dato o schema database deve essere ripristinato.
