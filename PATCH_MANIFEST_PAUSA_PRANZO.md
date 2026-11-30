# Chrono Flow — ripristino impostazione orario pausa pranzo

Baseline: build reale attualmente funzionante 3.4.3.3  
Tipo: patch funzionale minima  
Database: nessuna migration

## Scopo

Ripristina il controllo storico **Orario di inizio pausa pranzo** in Impostazioni → Giornata di lavoro.

## File runtime modificati

- `index.html` — aggiunge esclusivamente il controllo, hint e collegamenti accessibili.
- `src/app.js` — carica, normalizza, salva e usa `family_settings.automatic_break_time`.
- `src/calculations.mjs` — ripristina parser e finestra automatica della pausa.
- `styles.css` — rende chiaramente non azionabile il pulsante pausa quando disabilitato.

## File esplicitamente non modificati

- `sw.js`
- `sw.v3.4.3.3.js`
- `src/app.v3.4.3.3.mjs`
- `src/supabase-client.v3.0.3.mjs`
- `bootstrap-recovery.html`

Il bootstrap, l'autenticazione, il client Supabase, il service worker, il recovery, il badge e le notifiche restano quelli della baseline reale funzionante.

## Comportamento

- valori accettati: `13`, `13:00`, `14`, `9`, `9:30`;
- salvataggio normalizzato in `HH:MM`;
- fallback profili esistenti: `13:00`;
- persistenza: `family_settings.automatic_break_time`;
- timer netto fermo durante la finestra configurata;
- pausa manuale sostitutiva, senza doppio conteggio;
- uscita prevista continua a includere la durata pausa associata alla modalità;
- pulsante pausa disabilitato durante/dopo la pausa automatica o dopo una pausa manuale completata.
