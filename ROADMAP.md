# Roadmap

## Grafica

### Auto disegnate (stile "disegno")

Prima versione fatta: lo stile "disegno" ha le stesse viste ed effetti dello
studio, con auto nostre. Ogni auto è un piccolo modello 3D (sezioni lungo la
lunghezza) visto da tre camere: 3/4 anteriore (vista principale), 3/4 posteriore
(ricarica), laterale (comandi). Colore cambiabile, frunk e bagagliaio che si
aprono, sportello e cavo di ricarica con luce animata. Usate anche quando
l'immagine del configuratore Tesla non arriva.

- Rifinire le forme guardandole con Gianni (muso, coda, Model Y più alta).
- Vetri e riflessi più morbidi (oggi si vedono le sfaccettature).
- Peso: circa 110 KB per vista; la card disegna solo la vista a schermo.

### Icone

- Rifare l'icona "Arieggia/Finestrini", oggi poco chiara.

## Dati

- Tesla Custom: il sensore "online" spento oggi diventa "Non raggiungibile";
  probabilmente va mostrato come "Addormentata".
- Sorgente aggiuntiva opzionale: Bluetooth via ESPHome.

## Pubblicazione

- README in italiano e inglese.
- Repository GitHub privato finché non è provato a casa, poi pubblico e HACS.
