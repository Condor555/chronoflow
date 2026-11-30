# Diagnosi definitiva bootstrap e notifiche — Chrono Flow 3.4.3.2

## Perché la 3.4.3.1 non era sufficiente

La 3.4.3.1 correggeva alcuni singoli punti del bootstrap, ma il suo stesso meccanismo di recupero continuava a dipendere da `index.html` nuovo, dal supporto ai moduli, dall'entry `.mjs`, da top-level `await` e dal caricamento dinamico del client. Se il server statico, il MIME, un vecchio service worker o una cache intermedia servivano una shell precedente, quel codice non veniva mai eseguito.

## Differenze lungo il percorso 3.4.2 → 3.4.3 → 3.4.3.1

| Passaggio | 3.4.2 funzionante | 3.4.3 | 3.4.3.1 | 3.4.3.2 |
|---|---|---|---|---|
| Entry point | import semplice | import semplice verso nuova build | top-level `await import()` | import semplice come 3.4.2 |
| Client Supabase | import static `@2/+esm` | pin statico differente | loader dinamico aggiuntivo | file 3.4.2 ripristinato integralmente |
| `initialize()` | percorso diretto | aggiunte pre-bootstrap | wrapper e nuove promise | percorso 3.4.2 ripristinato |
| `getSession()` | diretto | diretto | timeout/wrapper | diretto come baseline, protetto esternamente |
| Query iniziali | prima della Home/Login | come baseline | wrapper e timeout | come baseline, protette dal fail-safe UI |
| Service worker | registrato dal runtime | worker nuovo | worker e cache aggiuntivi | registrato anche da classic script inline |
| Errore modulo/MIME | nessun fail-safe | loading permanente | fail-safe ancora nel grafo moduli | fail-safe classic inline indipendente |
| Browser senza moduli | loading permanente | loading permanente | loading permanente | messaggio recuperabile via `nomodule` |

## Correzione definitiva

1. Ripristino integrale del percorso di avvio/autenticazione della 3.4.2 dentro il runtime 3.4.3.
2. Ripristino integrale di `supabase-client.v3.0.3.mjs` della 3.4.2.
3. Entry point semplice, senza top-level `await`.
4. Fail-safe classic inline dentro `index.html`, eseguito prima del modulo:
   - intercetta errori e promise rejection;
   - scade dopo 12 secondi;
   - mostra una UI recuperabile;
   - può ricaricare con cache busting;
   - può rimuovere solo worker/cache Chrono Flow, senza toccare `localStorage`.
5. Pagina autonoma `bootstrap-recovery.html`, senza moduli, utilizzabile anche quando l'app non parte.
6. Worker 3.4.3.2 registrato sia dal classic fail-safe sia dal runtime.
7. Cache critica atomica; gli asset opzionali usano `Promise.allSettled`.
8. Verificatore statico per path, case, HTTP e MIME.

## Verifica notifiche prima della correzione

### Inviti calendario

Esisteva una inbox visibile e il titolo della sezione Condivisi poteva includere il numero di inviti. Non esisteva però un badge globale persistente sull'header/account.

### Promemoria uscita

La logica calcolava correttamente il target tramite `exitNotificationTime()` e chiamava `showNotification()` nelle condizioni previste, ma:

- pianificava soltanto se il permesso era già `granted`;
- con permesso negato non esisteva fallback in-app persistente;
- non esisteva un badge;
- il timer della pagina non è affidabile quando la PWA viene sospesa o chiusa;
- mancava una riconciliazione esplicita alla riapertura;
- una notifica mostrata non aveva uno stato “da gestire/risolta”.

## Correzione notifiche

- un solo badge globale accessibile somma:
  - inviti calendario ancora `pending`, deduplicati per ID;
  - massimo un promemoria uscita della sessione lavorativa corrente;
- `aria-label` descrive conteggio e composizione;
- il promemoria uscita viene creato al momento dovuto anche senza permesso di sistema;
- foreground: toast in-app + badge;
- background con runtime ancora attivo e permesso concesso: notifica di sistema + badge;
- permesso negato/default/non supportato: fallback in-app + badge;
- riapertura/focus/pageshow: riconciliazione immediata;
- uscita registrata, nuova sessione, giorno differente, azione manuale o apertura della notifica risolvono il promemoria;
- inviti accettati/rifiutati vengono rimossi dal badge;
- `notifiedEntry` e `notifiedInvitationIds` impediscono duplicazioni delle notifiche di sistema.

## Limite della piattaforma

Senza push server, Background Sync periodico affidabile o una capacità nativa, nessuna PWA web può garantire l'emissione esatta della notifica mentre è completamente chiusa e il sistema ha terminato il processo. La patch garantisce:

- notifica quando il runtime in background rimane eseguibile;
- recupero e badge immediati alla riapertura quando il runtime era stato sospeso/terminato.
