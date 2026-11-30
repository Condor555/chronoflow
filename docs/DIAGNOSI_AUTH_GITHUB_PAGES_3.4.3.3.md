# Diagnosi esatta — Chrono Flow 3.4.3.3

## Punto di rottura verificato

Nel deploy GitHub Pages il contratto pubblicato e precaricato dal service worker è:

```text
/chronoflow/src/config.js
```

Il client Supabase consegnato fino alla 3.4.3.2 conteneva invece:

```js
import * as config from '../config.js';
```

Poiché il modulo si trova in `/chronoflow/src/supabase-client.v3.0.3.mjs`, quel riferimento risolve a:

```text
/chronoflow/config.js
```

non a `/chronoflow/src/config.js`.

Questo errore interrompe il grafo ESM prima dell'esecuzione di `app.js` e quindi prima di:

- `initialize()`;
- `bindEvents()`;
- `auth-form.addEventListener('submit', handleAuthSubmit)`;
- inizializzazione Supabase;
- `getSession()`;
- segnale di completamento al watchdog.

## Perché i sintomi coincidono

1. Il watchdog scade perché il runtime non arriva mai a nascondere `#loading-view`.
2. Nella versione che mostrava Login come fallback, il form non aveva il listener JavaScript: il browser eseguiva un submit HTML nativo GET e serializzava i controlli nominati nella query string.
3. Riprova e pulizia cache tornavano al recovery perché ricaricavano lo stesso deploy con lo stesso import errato. Una pulizia locale non può riparare un asset server mancante o un path sbagliato.
4. Il verificatore statico precedente controllava l'esistenza di `src/config.js`, ma non verificava che l'import del client puntasse allo stesso file. Questo gap è ora coperto.

## Correzione

Il client ora importa:

```js
import * as config from './config.js';
```

Sotto `/chronoflow/` risolve esattamente a `/chronoflow/src/config.js`.

## Protezione credenziali

- guard `submit` classic installato nel `<head>` prima dei moduli;
- `preventDefault()` indipendente dal grafo ESM;
- campi email/password/display-name senza attributo `name`, quindi non serializzabili da un submit nativo;
- form dichiarato `method="post"` come difesa aggiuntiva;
- submit disabilitato finché `state.supabase` non è stato inizializzato;
- rimozione immediata di `email`, `password` e `display-name` da URL/history prima di caricare risorse;
- `Referrer-Policy: no-referrer`;
- nessun log o analytics riceve credenziali;
- password cancellata dal campo dopo ogni tentativo API.

## Percorso normale

- `state.supabase = supabase` avviene prima dell'abilitazione del submit;
- `signInWithPassword({email, password})` viene chiamato solo dal listener intercettato;
- credenziali errate restano un errore auth, non un errore bootstrap;
- offline reale ha un messaggio specifico;
- errore di rete Supabase con dispositivo online è distinto dall'offline;
- sessione valida mostra Home dalla cache prima delle query remote;
- sessione assente mostra Login;
- logout conserva il client inizializzato per il login successivo.

## Recovery non più ciclico

Riprova e Aggiorna copia eseguono prima una diagnostica no-store di status, MIME e marker di versione. Reindirizzano solo se tutti gli asset sono validi. Se il deploy è rotto, restano sulla schermata e mostrano esattamente il file in FAIL, lo status HTTP e il MIME.
