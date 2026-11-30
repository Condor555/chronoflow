# Diagnosi regressione bootstrap 3.4.3

## Sintomo riprodotto

La pagina rimane sulla vista iniziale `#loading-view` con il testo “Verifica dell’accesso in corso…”. Non viene raggiunta né Home né Login.

## Causa primaria verificata

La 3.4.3 ha sostituito l'import Supabase della baseline 3.4.2:

```js
https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm
```

con il pin:

```js
https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/+esm
```

La richiesta dell'URL pinned restituisce **HTTP 404**. Poiché era un `import` statico al primo livello di `supabase-client.v3.0.3.mjs`, il browser interrompe la valutazione dell'intero grafo moduli prima di eseguire `initialize()`. Nessun codice poteva quindi nascondere `#loading-view`.

## Fattori aggravanti corretti

1. L'entry point 3.4.3 usava un import statico di `app.js`, senza `catch` o watchdog.
2. `auth.getSession()` non aveva timeout né fallback finale.
3. Con sessione valida, la Home veniva resa visibile soltanto dopo tutte le query iniziali; una query pendente poteva mantenere lo spinner.
4. Il service worker veniva registrato soltanto dopo il ripristino sessione; un bootstrap bloccato non poteva installare rapidamente la shell correttiva.
5. `cache.addAll(APP_SHELL)` rendeva l'installazione del worker dipendente anche dagli asset opzionali.

## Correzione

- rimosso l'import statico esterno dal grafo applicativo;
- ripristinato l'endpoint Supabase della 3.4.2, caricato dinamicamente con timeout di 8 secondi;
- aggiunto un entry point con `try/catch/finally` e watchdog di 15 secondi;
- aggiunta una policy pura di session bootstrap: sessione valida → Home, nessuna sessione/errore/timeout → Login;
- per una sessione valida, Home viene mostrata subito dai dati locali prima delle query remote;
- query iniziali limitate a 10 secondi;
- registrazione del worker anticipata rispetto al caricamento client/sessione;
- nuovo worker con cache critica atomica e asset opzionali in `Promise.allSettled`.

## Compatibilità

Non sono state modificate le logiche stabilizzate per:

- “Da dove lavori oggi?”;
- modifica ingresso, pausa e uscita;
- apertura di “Registra attività” senza commesse preselezionate da Home e Calendario;
- hardening sync/logout/responsive/accessibilità 3.4.3 non collegati al bootstrap.
