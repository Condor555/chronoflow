<div align="center">

# Chrono Flow

**Il tuo tempo di lavoro, finalmente sotto controllo.**

Organizza giornate in ufficio, smart working e trasferta; registra pause e orari, pianifica il calendario e consulta riepiloghi e saldi personali. Chrono Flow è una web app installabile, pensata per accompagnarti dal telefono al desktop.

[Funzionalità](#funzionalità) · [Avvio rapido](#avvio-rapido) · [Tecnologie](#tecnologie)

</div>

## Perché Chrono Flow

- **Una giornata chiara:** registra entrata, pausa e uscita e controlla ore lavorate, uscita prevista e straordinario.
- **Modalità flessibili:** gestisci ufficio, smart working, trasferte, assenze e relative regole personali.
- **Calendario e riepiloghi:** pianifica i giorni e consulta lo storico, le assenze e i saldi configurati.
- **Attività per commessa:** attiva la funzione per associare il tempo lavorato ai tuoi progetti.
- **Condivisione con privacy:** invita altri account a consultare un calendario condiviso in sola lettura e scegli quali informazioni rendere visibili.
- **Installabile e utilizzabile offline:** esperienza PWA con service worker e icone per i dispositivi compatibili.
- **Dati personali:** accesso account e sincronizzazione cloud tramite Supabase; backup JSON per esportare e importare i propri dati.

> Le regole su orari, assenze e spettanze sono configurabili e servono a organizzare i dati personali. Verifica sempre i conteggi rispetto alle policy e agli accordi applicabili al tuo caso.

## Avvio rapido

### Usa l’app pubblicata

Apri la pagina GitHub Pages configurata per questa repository. Se il progetto Supabase non è configurato, l’app mostra la schermata di configurazione.

### Esegui una copia locale

1. Clona la repository.
2. Configura Supabase (necessario per account e sincronizzazione): crea un progetto, esegui [`supabase/schema.sql`](supabase/schema.sql) nel SQL Editor e imposta URL e chiave pubblica in `src/config.js`. **Non inserire mai una Service Role Key nel frontend.**
3. Avvia un server HTTP dalla cartella del progetto e apri l’indirizzo locale nel browser. Per esempio:

   ```bash
   python3 -m http.server 8000
   ```

   Poi visita `http://localhost:8000`.

La Publishable/anon key è destinata all’uso client; la sicurezza dei dati dipende anche dalle policy RLS del database. Non rimuovere o allargare tali policy senza averne verificato l’impatto.

## Sviluppo e test

Richiede Node.js per i controlli automatizzati. Dalla radice del progetto:

```bash
npm test
npm run check
```

Sono inoltre disponibili script dedicati in `package.json` per test statici, responsive, autenticazione, deploy statico e verifiche end-to-end. Alcuni test live possono richiedere configurazione e servizi esterni.

## Tecnologie

- JavaScript ES modules, HTML e CSS
- Supabase Auth e PostgreSQL con Row Level Security
- Progressive Web App: Web App Manifest e Service Worker
- Test con Node.js; alcuni test end-to-end sono in Python

## Struttura

```text
index.html, styles.css   interfaccia dell’app
src/                     logica applicativa e moduli
icons/                   icone PWA
supabase/                schema, migrazioni e verifiche SQL
tests/                   test automatici e verifiche end-to-end
docs/                    guide, note tecniche e report
```

## Privacy e sicurezza

Consulta [`SECURITY.md`](SECURITY.md) per segnalare problemi di sicurezza. La condivisione calendario è progettata per essere in sola lettura e basata sulle policy del database; configura e verifica le policy Supabase prima di esporre un’istanza con dati reali.

## Licenza

Distribuito con licenza [MIT](LICENSE).
