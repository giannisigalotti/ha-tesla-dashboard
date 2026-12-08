# Roadmap

## Grafica

### Immagini dell'auto disegnate in SVG (alternativa al configuratore Tesla)

Oggi lo stile "studio" carica l'immagine dell'auto al volo dal configuratore di
Tesla (`static-assets.tesla.com`). Funziona, ma dipende da un servizio non
documentato e le condizioni d'uso di Tesla non lo coprono in modo esplicito.

Obiettivo: un set di immagini **nostro**, in SVG, che ricordi le foto originali
e possa sostituire il configuratore (prima come ripiego, poi se serve come
predefinito).

- **Stessa prospettiva** delle foto di oggi: vista di tre quarti anteriore, auto
  rivolta a sinistra, fiancata sinistra in vista (lato dello sportello di
  ricarica), su sfondo trasparente con ombra a terra.
- **Model 3 e Model Y**, linee generiche (senza distinguere gli anni).
- **Colore cambiabile** da codice (carrozzeria come variabile CSS), almeno i sei
  colori di oggi: bianco, nero, argento, grigio, blu, rosso.
- Riflessi, vetri, fari e cerchi disegnati con sfumature, per avvicinarsi alla
  foto e non a uno schizzo.
- **Stati animabili** come nelle foto originali: frunk, bagagliaio e sportello di
  ricarica aperti, cavo collegato, luci.
- Disegni originali: si possono distribuire con l'integrazione senza problemi di
  licenza.
- Ordine di scelta delle immagini: cartella dell'utente (stile foto), poi SVG
  nostri, poi configuratore Tesla (o il contrario, da decidere quando gli SVG
  saranno pronti). Le posizioni delle etichette (frunk, bagagliaio, sportello)
  vanno tenute uguali, così valgono per entrambe le immagini.

### Stile foto

- Tarare le posizioni dei testi (percentuale, autonomia, "Parcheggiato") con
  screenshot veri: oggi in una colonna stretta si sovrappongono.
- Cavo di ricarica mostrato anche quando l'auto non è in carica: verificare la
  condizione.

### Icone

- Rifare l'icona "Arieggia/Finestrini", oggi poco chiara.

## Dati

- Tesla Custom: il sensore "online" spento oggi diventa "Non raggiungibile";
  probabilmente va mostrato come "Addormentata".
- Sorgente aggiuntiva opzionale: Bluetooth via ESPHome.

## Pubblicazione

- README in italiano e inglese.
- Repository GitHub privato finché non è provato a casa, poi pubblico e HACS.
