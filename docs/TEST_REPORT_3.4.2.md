# Test report Chrono Flow 3.4.2

Data: 30 novembre 2026

## Causa concreta individuata

`openAllocationDialog(date, allocationId = null)` inizializzava sempre `allocationSelectedProjects` usando **tutte le allocazioni della giornata**, anche quando `allocationId` era assente. Di conseguenza una commessa già presente in memoria, caricata dal cloud o ripristinata dalla cache `chrono-flow:v3:projects:<user>` veniva selezionata sia da Home sia dal pulsante `Registra attività` della giornata nel Calendario. Inoltre la chiusura non azzerava ricerca, selezioni, ore manuali e DOM del picker.

## Correzione

- distinzione esplicita tra modalità `create` e `edit`;
- in `create`: set selezioni vuoto, ricerca vuota, ore/note vuote, metodo automatico;
- in `edit`: le allocazioni esistenti inizializzano il picker solo se è stato passato un `allocationId` valido tramite il pulsante `Modifica`;
- reset completo dello stato transitorio all'apertura e all'evento `close` del dialog;
- la creazione aggiunge/aggiorna le commesse scelte senza cancellare quelle già salvate ma non mostrate come selezionate;
- Home e Calendario usano entrambi lo stesso percorso `create` senza `allocationId`.

## Collaudo UI reale

Eseguito in **Chromium 149.0.7827.55**, caricando la PWA reale e simulando account, cloud e localStorage con:

- `default_project_id = IA38.1V05.A01`;
- allocazione IA38 già presente nel backend;
- la stessa allocazione già presente nella cache locale;
- apertura, chiusura e riapertura del modal da Home;
- apertura, chiusura e riapertura del modal da Calendario;
- passaggio `Modifica` → chiusura → nuova registrazione;
- ripetizione dei due percorsi con viewport desktop e mobile 390×844;
- salvataggio reale di una nuova commessa verificando la conservazione di IA38;
- modifica reale da Home di ingresso, inizio/fine pausa e uscita.

Esito osservato:

- scritture giornata prima del tap sulla modalità: **0**;
- scritture dopo un tap su Ufficio: **1**;
- selezioni nuova registrazione da Home: **0**;
- selezioni nuova registrazione da Calendario: **0**;
- selezioni dopo chiusura/riapertura: **0** in entrambi i percorsi;
- selezione in modifica esplicita: **IA38.1V05.A01**;
- nuova registrazione salvata: conservate sia **IA38.1V05.A01** sia la nuova commessa;
- eventi orari salvati: `entry`, `pause`, `resume`, `exit`;
- stessi esiti create su viewport mobile.

## Regressioni automatiche

- `npm test`: **230/230 test superati**.
- `npm run check`: **25/25 controlli e test focalizzati superati**.
- struttura HTML: nessun tag non chiuso o annidamento non valido.

## Limite dichiarato

Non è stato eseguito il runner live a due account contro un progetto Supabase reale, perché non erano disponibili credenziali di collaudo autorizzate. Il flusso UI contestato è stato però eseguito in un browser reale con backend e localStorage simulati, non soltanto verificato tramite espressioni regolari o funzioni isolate.
