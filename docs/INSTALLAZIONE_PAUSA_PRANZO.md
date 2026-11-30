# Installazione patch pausa pranzo

## Prima di iniziare

Usare esclusivamente sopra la baseline reale attualmente funzionante. La patch non modifica bootstrap, autenticazione o service worker.

## GitHub browser

Caricare o sostituire, mantenendo esattamente cartelle e maiuscole/minuscole:

1. `index.html`
2. `styles.css`
3. `src/app.js`
4. `src/calculations.mjs`

Non caricare altri file runtime del pacchetto e non modificare `src/config.js`.

Nel browser GitHub:

1. aprire il file da sostituire;
2. scegliere modifica/caricamento;
3. incollare o caricare il corrispondente file della patch;
4. ripetere per tutti e quattro i file;
5. eseguire una singola commit, così i file diventano disponibili insieme.

## Aggiornamento browser/PWA

Dopo la pubblicazione GitHub Pages:

1. attendere il completamento del deploy;
2. aprire l'app online;
3. eseguire una ricarica completa oppure chiudere e riaprire la PWA;
4. non cancellare localStorage o dati sito;
5. non disinstallare il service worker: quello esistente usa network-first per HTML, JavaScript e CSS.

## Collaudo

1. Aprire **Impostazioni → Giornata di lavoro**.
2. Verificare la presenza di **Orario di inizio pausa pranzo**.
3. Inserire `14`, uscire dal campo e verificare `14:00`.
4. Salvare le impostazioni.
5. Uscire e rientrare nella sezione: deve restare `14:00`.
6. Con una giornata attiva, verificare che il timer si fermi nella finestra impostata per la durata relativa a Ufficio/Smart/Trasferta.
7. Verificare che una pausa manuale non produca una seconda sottrazione automatica.
8. Verificare che l'uscita prevista includa la durata pausa.

Il collaudo finale sul progetto reale resta a carico dell'utente; il pacchetto dichiara soltanto coerenza del codice e superamento dei test locali.
