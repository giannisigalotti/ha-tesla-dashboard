# Roadmap

## Grafica

### Auto disegnate (stile "disegno")

Lo stile "disegno" usa gli SVG di Model 3 e Model Y in due viste (tre quarti e
dall'alto): colore cambiabile, frunk e bagagliaio che si aprono, sportello e cavo di
ricarica con luce animata. Sono generati da `tools/cars` (`node tools/build_cars.mjs`).
Usati anche quando l'immagine del configuratore Tesla non arriva.

- Vista laterale e posteriore, così la ricarica non riusa la stessa tre quarti.
- Sportello di ricarica e cavo ancora provvisori.
- Più colori e tipi di cerchi.
- Peso: circa 60 KB di disegni nel file della card.

### Icone

- Rifare l'icona "Arieggia/Finestrini", oggi poco chiara.

## Dati

- Tesla Custom: il sensore "online" spento oggi diventa "Non raggiungibile";
  probabilmente va mostrato come "Addormentata".
- Sorgente aggiuntiva opzionale: Bluetooth via ESPHome.

## Pubblicazione

- README in italiano e inglese.
- Repository GitHub privato finché non è provato a casa, poi pubblico e HACS.
