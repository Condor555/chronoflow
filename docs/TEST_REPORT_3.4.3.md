# Test report Chrono Flow 3.4.3

Data build: 30 novembre 2026

## Gate eseguito

Comando:

```bash
npm run check
```

Esito: **PASS**

- syntax check entry point, runtime, calendar sharing, inbox e service worker;
- 47 test superati;
- 0 falliti;
- 0 saltati.

## Copertura del gate autorevole

- reset modale Registra attività e nessuna commessa preselezionata;
- Home giornaliera e source of truth;
- policy di allocazione minuti/percentuali;
- condivisione calendario e stati invito;
- contratto SQL security 3.4.0;
- proiezione condivisa inclusa nella coda offline;
- queue commesse indipendente dal feature flag UI;
- logout con entrambe le code e rimozione dati locale protetta;
- pin esatto Supabase;
- ARIA tabs, roving tabindex e focus restoration;
- toast/live region senza doppio annuncio;
- hardening CSS senza mascheramento globale dell'overflow;
- timeout, retry, fallback errori e reduced motion;
- allineamento shell/worker/package 3.4.3.

## Gate separati non eseguiti nel container di build

### Browser responsive reale

File: `tests/responsive-matrix-v3.4.3.mjs`  
Motivo: Playwright/Chromium non presenti nel container.  
Comando previsto: `npm run test:responsive` dopo l'installazione locale di Playwright.

### E2E Supabase con due account

File: `tests/e2e-calendar-sharing-live.mjs`  
Motivo: richiede URL, publishable key e credenziali di due account di test.  
Comando previsto: `npm run test:calendar-live`.

Questi due gate sono obbligatori prima della promozione in produzione, ma sono volutamente separati dai test locali perché dipendono da browser e credenziali esterne.
