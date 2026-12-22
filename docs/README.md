# CardDemo – video di confronto originale vs modernizzata

`demo.mp4` (1920×1080, ~90 s) mostra affiancate, sugli stessi dati di esempio (`app/data/ASCII`):

- **sinistra – originale**: COBOL/CICS/JCL/VSAM
- **destra – nuova**: Java 21, Spring Boot 3, MongoDB, React (`java-app/`)

| # | Segmento | Originale (sinistra) | Nuova (destra) |
|---|----------|----------------------|----------------|
| 1 | Avvio | compilazione con GnuCOBOL dei programmi `app/cbl` e load dei file VSAM | `docker compose up -d --build --wait` (Mongo, seed, batch, API, frontend) |
| 2 | Sign-on e menu | COSGN00C → COMEN01C | `/signon` → `/menu` |
| 3 | Visualizzazione conto | COACTVWC, conto 00000000001 | `GET /api/accounts/{id}` |
| 4 | Carte | COCRDLIC (F7/F8) → COCRDSLC | `/cards` (F7/F8) → `/cards/view/{n}` |
| 5 | Aggiunta transazione | COTRN02C, conferma `Y` | `POST /api/transactions` |
| 6 | Batch POSTTRAN | CBTRN02C eseguito con GnuCOBOL: 262 transazioni postate, 38 scartate (codice 102) | job Spring Batch POSTTRAN, rejects, saldo del conto aggiornato |
| 7 | Estratti conto | CBSTM03A + CBSTM03B (CREASTMT) | job CREASTMT e visualizzazione dello statement |
| 8 | Esito | `demo/parity_check.py`: 50/50 saldi uguali tra COBOL e Java | suite Playwright E2E: 14/14 superati |

## Cosa è reale e cosa è ricostruito

- **Batch originale: reale.** I programmi COBOL originali, senza modifiche, vengono compilati ed eseguiti con GnuCOBOL 3.1.2 (`java-app/parity/cobol/run-cobol-batch.sh`). Nel video si vede l'output reale di quell'esecuzione (`java-app/demo/transcripts/cobol-batch.log`) e i file prodotti.
- **Schermate online originali: ricostruite.** Sulla VM non c'è una region CICS né un emulatore 3270. Le schermate vengono quindi disegnate dalle mappe BMS originali (`app/bms/*.bms` → `java-app/demo/original/bms-maps.json`), rispettando posizione, lunghezza e colori dei campi. I valori vengono letti direttamente dai file VSAM di esempio (`java-app/demo/original/vsam_screens.py`). Questa parte non esegue la logica CICS.
- **App nuova: reale.** È lo stack Docker Compose in esecuzione, pilotato da Playwright. I log di avvio e l'esito E2E sono output reali ripresi dalla stessa sessione (`java-app/demo/transcripts/`).

## Come rigenerarlo

```bash
cd java-app
docker compose down -v && docker compose up -d --build --wait      # DB pulito
(cd demo && python3 -m http.server 8090 --bind 127.0.0.1 &)          # pagine lato originale
NODE_PATH=e2e/node_modules node demo/record-comparison.cjs /tmp/demo-out
python3 demo/compose-video.py /tmp/demo-out ../docs/demo.mp4
```

Prerequisiti: Node 20 con `npm ci` in `java-app/e2e` e `npx playwright install chromium`, ffmpeg con libx264, Python 3 e GnuCOBOL (solo per rigenerare `transcripts/cobol-batch.log`).
