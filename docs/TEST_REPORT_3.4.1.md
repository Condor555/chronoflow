# Test report Chrono Flow 3.4.1

Data: 30 novembre 2026

## Esito

- `npm test`: **223/223 test superati**.
- `npm run check`: **18/18 controlli e test focalizzati superati**.
- Controllo sintattico superato per `src/app.js`, `src/app.v3.4.1.mjs`, moduli calendario e `sw.v3.4.1.js`.
- Struttura HTML verificata: nessun tag non chiuso o annidamento non valido rilevato.

## Copertura specifica 3.4.1

- nessuna modalità Ufficio/Casa/Trasferta preselezionata nella Home senza scelta esplicita;
- nessun salvataggio della giornata durante il solo rendering/apertura della Home;
- compatibilità con giornate storiche già timbrate ma prive di `actual_type`;
- accesso dalla Home alla modifica di ingresso, inizio/fine pausa e uscita;
- nessuna commessa predefinita o recente preselezionata in una nuova registrazione;
- mantenimento delle commesse già esistenti quando si modifica una giornata allocata;
- entry point e service worker immutabili 3.4.1;
- layout mobile a tre card, safe area iOS e target touch;
- regressioni preesistenti per calendario, inviti, riepilogo, impostazioni, offline queue e sicurezza.

## Limiti del collaudo

Non è stato eseguito il runner live a due account contro un progetto Supabase reale, perché nel workspace non erano disponibili credenziali autorizzate. I contratti statici e i test di sicurezza degli inviti restano tutti superati.
