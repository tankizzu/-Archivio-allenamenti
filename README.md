# Archivio Allenamenti

App Android per tenere la cronologia degli allenamenti dell'Under 15 Bulldogs e passarli poi a Basket Archive.

## Installare l'app
1. Apri la scheda **Releases** di questa pagina (oppure **Actions**, ultima esecuzione verde).
2. Scarica `ArchivioAllenamenti-vN.apk` dal telefono e aprilo (serve un telefono a 64 bit).
3. Le versioni nuove si installano sopra la vecchia: i dati restano.

Ogni modifica caricata sul ramo `main` crea da sola un nuovo APK (GitHub Actions).

## Cosa fa
- **Importa** PDF e foto dei fogli (anche dalla cartella di Google Drive, più file insieme).
  - Data e titolo vengono dal nome del file: `20261124 - Passaggio (schiacciato).pdf`.
  - Dai PDF fatti al PC legge luogo, orario, durata e la scaletta con minuti, esercizi e varianti.
  - I file con la stessa data diventano un solo allenamento (es. "Attivazione" + parte principale).
  - I file già importati vengono saltati, quindi si può reimportare tutta la cartella.
  - Per le foto mette orario e palestra del giorno della settimana (lun Piazzi, mer/ven Nervi).
- **Cronologia** per mese, con ricerca per esercizio o argomento; gli allenamenti con data futura stanno in cima («In programma»).
- **Esercizi**: libreria costruita dalle scalette, con quante volte e quando li hai fatti; in Modifica si aggiungono con «Dalla libreria».
  Nomi scritti in modo diverso («Passaggi schiacciati» / «Passaggio schiacciato», «1c1» / «1 vs 1») vengono riconosciuti come lo stesso esercizio; per quelli solo simili l'app propone «Unisci» o «Sono diversi». Si può anche unire, separare e rinominare a mano (le scalette originali non vengono toccate).
- **Duplica** un allenamento sul prossimo lun/mer/ven, **voto** da 1 a 5 stelle, **rileggi scaletta** dai PDF.
- **Visore** interno per foto e PDF (doppio tocco per ingrandire).
- **Lettura dei disegni** del Creator Diagrammi (PDF fatti al PC): riconosce attaccanti col numero, difensori D1-D5, palla, coni e coach con la loro posizione (ala, punta, angolo, gomito…) e le frecce dalla forma (passaggio tratteggiato, palleggio a zig-zag, movimento, scivolamento, blocco con barra a T). Scrive una descrizione; le frecce lette con poca sicurezza vengono solo contate. Prova: `node tools/diagram_read_test.js read immagine.png` (serve `npm i pngjs`).
- **Collegamento con Basket Archive** (Impostazioni → Basket Archive): con indirizzo e chiave del «ponte» di Basket Archive, gli allenamenti creati lì da una certa data arrivano da soli all'apertura dell'app (titolo, obiettivo, scaletta con minuti, svolgimento, variabili e miniature dei disegni se Drive le rende disponibili). Ogni allenamento va nel giorno in cui è stato creato, o nel primo giorno di allenamento successivo. Se in Basket Archive lo modifichi, qui si aggiorna, a meno che tu non l'abbia già modificato qui. Solo lettura: in Basket Archive non cambia nulla. Indirizzo e chiave restano nel telefono (non vanno nelle copie di sicurezza).
- **Lettura con Claude** (gratis, col tuo abbonamento): l'app manda foto e PDF all'app Claude con la richiesta, poi incolli la risposta JSON. Per i fogli a mano ogni esercizio può avere `"riquadri"`: i campi del modello del foglio (`D1`…`D6` colonna destra piccola, `A1`/`A2` colonna destra lunga, `B1`…`B4` riga in basso, `a`/`b` per metà campo) da cui l'app ritaglia il disegno dalla foto. Con `"solo":"disegni"` la risposta aggiunge solo i ritagli agli allenamenti già letti, senza toccare i testi.
- **Rosa e presenze**: tocchi i nomi dei ragazzi presenti; nelle statistiche la percentuale di presenza di ognuno. I nomi restano solo sul telefono.
- **Resoconto presenze** (Statistiche → Presenze → Resoconto, oppure dalla scheda di un allenamento): classifica di chi si è allenato di più e di meno (presenze, percentuale, ore), griglia degli ultimi 12 allenamenti, allenamenti con le presenze da segnare, scheda di ogni ragazzo mese per mese. Nella scheda di ogni allenamento c'è l'elenco di presenti e assenti.
- **Lettura delle foto** dei fogli scritti a mano, sul telefono (ML Kit, senza internet né account): dalla foto prova a ricavare la scaletta, da controllare.
- **Partite Under 15** prese da Calendari Basket: i giorni di partita non contano come allenamenti mancanti; la prossima partita compare in alto.
- **Avviso di nuova versione** dell'app, tema scuro automatico, animazioni.
- **Scheda allenamento** con scaletta, file (anteprima del PDF), modifica, condivisione del riepilogo.
- **Statistiche**: allenamenti e ore per mese, argomenti più allenati e trascurati, esercizi più fatti e minuti per esercizio, media dei voti, giorni di allenamento senza scheda.
- **Statistiche per esercizio** (nella sua pagina): minuti totali e medi, quanti allenamenti della stagione, ogni quanto, giorni della settimana, posizione in scaletta, voto e presenze degli allenamenti in cui c'è, volte per mese, esercizi fatti spesso insieme.
- **Sezioni apribili**: ogni riquadro, ogni mese della cronologia, il riquadro della stagione, ogni esercizio della scaletta e le parti delle statistiche si chiudono e si riaprono toccando il titolo (o la freccetta). In cima c'è «Riduci tutto / Espandi tutto»; l'app ricorda le scelte, e «Riduci tutto» nella scaletta vale anche per gli altri allenamenti.
- **Esporta** per Basket Archive (JSON), tabella CSV, copia di sicurezza e ripristino.

## Formato per Basket Archive
File `archivio-allenamenti-AAAA-MM-GG.json`:

```json
{
  "formato": "archivio-allenamenti",
  "versione": 1,
  "esportato": "2026-11-27T14:00:00.000Z",
  "squadra": "U15 Bulldogs",
  "allenamenti": [
    {
      "id": "a…",
      "data": "2026-11-23",
      "stagione": "2026/27",
      "titolo": "Passaggio (schiacciato)",
      "squadra": "U15 Bulldogs",
      "luogo": "Piazzi",
      "inizio": "17:30",
      "fine": "19:00",
      "durata": 90,
      "atleti": "",
      "obiettivo": "",
      "argomenti": ["Passaggio"],
      "note": "",
      "scaletta": [
        { "ordine": 1, "fase": "Attivazione", "minuti": 15, "inizio": "17:30", "fine": "17:45",
          "titolo": "Attivazione", "descrizione": "…", "varianti": [] }
      ],
      "file": ["20261124 - Passaggio (schiacciato).pdf"]
    }
  ]
}
```

`file` contiene i nomi originali dei file su Drive (cartella `02 - Allenamenti`), così Basket Archive può ricollegarli.

## Struttura
- `app/src/main/java/…` — guscio Android (WebView, scelta file, salvataggio).
- `app/src/main/assets/www/` — l'app vera: `app.js` (schermate), `parser.js` (lettura nomi file e PDF), `vendor/` (pdf.js 3.11).
- `tools/test_parser.js` — prova del lettore PDF: `node tools/test_parser.js`.
- I dati restano solo sul telefono (`archivio.json` nella memoria dell'app); niente login, niente server.
