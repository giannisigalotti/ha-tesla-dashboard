# Roadmap

## Grafica

### Auto disegnate (stile "disegno")

Prima versione fatta: lo stile "disegno" ha le stesse viste ed effetti dello
studio, con auto nostre. Ogni auto è un piccolo modello 3D (sezioni lungo la
lunghezza) visto da tre camere: 3/4 anteriore (vista principale), 3/4 posteriore
(ricarica), laterale (comandi). Colore cambiabile, frunk e bagagliaio che si
aprono, sportello e cavo di ricarica con luce animata. Usate anche quando
l'immagine del configuratore Tesla non arriva.

Seconda passata fatta: profilo della Model 3 misurato sulla vista laterale del
configuratore, camera 3/4 come la sua foto, finestrini con montanti neri e
tetto, fari più grandi, presa d'aria bassa, cerchi a cinque doppie razze,
ruote che si vedono solo dentro il passaruota, portellone della Model Y senza
i montanti.

- Model Y: il configuratore non ha la vista laterale, le forme sono stimate
  dalla 3/4 (cofano più alto e tondo, fiancata più massiccia).
- Terza passata fatta: finestrini trasparenti (si vedono i vetri del lato
  opposto e i sedili), lunotto più stretto del tetto con fascia di separazione,
  riflessi senza bande. Resta da fare il cruscotto dietro il parabrezza e
  qualche sfaccettatura sul portellone e sulla coda.
- Muso della Model 3 ancora troppo a punta; coda della Model Y pesante.
- Peso: circa 100 KB per vista; la card disegna solo la vista a schermo.

### Icone

- Rifare l'icona "Arieggia/Finestrini", oggi poco chiara.

## Dati

- Tesla Custom: il sensore "online" spento oggi diventa "Non raggiungibile";
  probabilmente va mostrato come "Addormentata".
- Sorgente aggiuntiva opzionale: Bluetooth via ESPHome.

## Pubblicazione

- README in italiano e inglese.
- Repository GitHub privato finché non è provato a casa, poi pubblico e HACS.
