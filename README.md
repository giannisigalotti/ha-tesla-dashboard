# Tesla Dashboard

[![hacs_badge](https://img.shields.io/badge/HACS-Custom-41BDF5.svg)](https://hacs.xyz)
[![Validate](https://github.com/giannisigalotti/ha-tesla-dashboard/actions/workflows/validate.yml/badge.svg)](https://github.com/giannisigalotti/ha-tesla-dashboard/actions/workflows/validate.yml)
[![Tests](https://github.com/giannisigalotti/ha-tesla-dashboard/actions/workflows/tests.yml/badge.svg)](https://github.com/giannisigalotti/ha-tesla-dashboard/actions/workflows/tests.yml)

*[English below](#english)*

Una dashboard per la tua Tesla, nello stile dell'app, **pronta senza assemblare
nulla**: batteria, autonomia, ricarica, serratura, frunk e bagagliaio, sportello di
ricarica, clima e sedili riscaldati, con l'auto disegnata nel suo colore.

L'integrazione non ha credenziali proprie: **legge le auto che hai già configurato**
con una di queste integrazioni, ne riconosce le entità e le offre alla card.

> Integrazione non ufficiale, non affiliata a Tesla, Inc. Tesla, Model 3 e Model Y
> sono marchi dei rispettivi proprietari.

## Cosa serve

Una (o più) di queste integrazioni, già configurata con la tua auto:

- [Tesla Fleet](https://www.home-assistant.io/integrations/tesla_fleet/)
- [Teslemetry](https://www.home-assistant.io/integrations/teslemetry/)
- [Tessie](https://www.home-assistant.io/integrations/tessie/)
- [Tesla Custom Integration](https://github.com/alandtse/tesla) (HACS)

Home Assistant 2025.11 o successivo.

## Installazione

### HACS

1. HACS → menu ⋮ → *Repository personalizzati* → aggiungi
   `https://github.com/giannisigalotti/ha-tesla-dashboard`, categoria *Integrazione*.
2. Installa **Tesla Dashboard** e riavvia Home Assistant.

### Manuale

Copia `custom_components/tesla_dashboard` nella cartella `custom_components` di
Home Assistant e riavvia.

## Configurazione

*Impostazioni → Dispositivi e servizi → Aggiungi integrazione → Tesla Dashboard*:

1. scegli l'auto e l'integrazione da cui leggere i dati (una voce per auto);
2. scegli l'aspetto: modello (Model 3 o Model Y), colore e stile.

Si cambiano in qualsiasi momento dalle opzioni della voce.

**ESPHome (Bluetooth), facoltativo.** Se hai un dispositivo
[esphome-tesla-ble](https://github.com/yoziru/esphome-tesla-ble), indicalo nelle opzioni
dell'auto (*Dispositivo ESPHome*): compare tra le sorgenti dei comandi della card e delle
strategy e fornisce limite e corrente di ricarica, aggiornamento dati e lo stato di
sportello, portiere e batteria. Non sostituisce le altre integrazioni: non ha serratura,
clima o aperture.

### Stili

| Stile | Cosa mostra |
|---|---|
| Automatico / Studio | L'auto del configuratore Tesla, caricata dal tuo browser al momento (non viene copiata né salvata); se non arriva, il disegno. |
| Disegno | Auto disegnate da questa integrazione (Model 3 e Model Y, colore a scelta, frunk e bagagliaio che si aprono, cavo di ricarica animato). Nessuna immagine esterna. |

Le immagini dello stile Studio provengono dal sito Tesla e restano soggette alle sue
condizioni: se preferisci non caricarle, usa lo stile Disegno.

## La card

```yaml
type: custom:tesla-dashboard-card
vehicle: <id della voce>   # facoltativo con una sola auto
```

Quattro viste: principale, ricarica, comandi e clima (con i sedili riscaldati sull'auto
vista dall'alto). Opzioni dell'editor grafico:

| Opzione | Significato |
|---|---|
| `vehicle`, `name` | Auto e titolo |
| `style` | `auto`, `studio` o `drawing` (se manca, vale quello scelto nelle opzioni dell'auto) |
| `view` | `charge`, `controls` o `climate`: la card mostra solo quella vista |
| `source` | Integrazione da cui leggere i dati, se la stessa auto è vista da più integrazioni (Fleet, Tesla Custom...; riconosciuta dal VIN) |
| `commands` | Integrazione da cui prendere i comandi, anche l'ESPHome collegato all'auto |
| `buttons` | Entità di ogni pulsante, modificabile una per una |

Toccare il disegno apre le informazioni dell'entità; i comandi (serratura, clima,
frunk, bagagliaio, sportello di ricarica, limite e corrente di ricarica, sedili,
lampeggio, clacson) usano le entità dell'integrazione scelta.

## Dashboard e sections

La strategy `custom:tesla-dashboard` crea da sola la dashboard, una section per auto
con titolo, card e mappa. Ha un editor grafico; in YAML:

```yaml
strategy:
  type: custom:tesla-dashboard
  title: Le mie Tesla
  vehicles: []                 # tutte, oppure id/nomi delle auto
  style: drawing               # facoltativo
  source: tesla_custom         # da quale integrazione leggere i dati (facoltativo)
  commands: esphome            # da quale prendere i comandi (facoltativo)
  columns: 2                   # larghezza delle section, 1-4
  parts:                       # cosa c'è nella section, nell'ordine
    - [heading, card]
    - [charge, climate, map]   # una lista di liste = più section per auto
```

Parti disponibili: `heading`, `card`, `charge`, `controls`, `climate`, `map` (la mappa
compare se l'auto ha una posizione). La stessa strategy funziona anche per una singola
vista (`strategy: { type: custom:tesla-dashboard }` dentro una vista).

In una vista a sections, *Aggiungi section → Tesla Dashboard* aggiunge la section di
una sola auto: scegli l'auto, lo stile, le parti (trascinandole per cambiare l'ordine),
la sorgente dei comandi e gli override dei pulsanti.

## Limiti

- Le auto sono lette, non configurate: se un'entità manca nell'integrazione di origine,
  il relativo pulsante non compare.
- Modelli disegnati: Model 3 e Model Y.

---

<a id="english"></a>

# Tesla Dashboard (English)

A ready-made dashboard for your Tesla in the style of the app: battery, range,
charging, lock, frunk and trunk, charge port, climate and heated seats, with the car
drawn in its colour. Nothing to assemble.

It has **no credentials of its own**: it reads the cars you have already set up with
Tesla Fleet, Teslemetry, Tessie or the Tesla Custom Integration (HACS), sorts their
entities by role and hands them to the card.

> Unofficial integration, not affiliated with Tesla, Inc. Tesla, Model 3 and Model Y
> are trademarks of their respective owners.

## Requirements

One or more of Tesla Fleet, Teslemetry, Tessie or Tesla Custom Integration, already
set up with your car. Home Assistant 2025.11 or later.

## Installation

**HACS:** menu ⋮ → *Custom repositories* → add
`https://github.com/giannisigalotti/ha-tesla-dashboard`, category *Integration*, then
install **Tesla Dashboard** and restart Home Assistant.

**Manual:** copy `custom_components/tesla_dashboard` into your `custom_components`
folder and restart.

## Setup

*Settings → Devices & services → Add integration → Tesla Dashboard*: pick the car and
the integration to read it from (one entry per car), then the look: model, colour and
style. Change them any time from the entry options.

**ESPHome (Bluetooth), optional.** If you have an
[esphome-tesla-ble](https://github.com/yoziru/esphome-tesla-ble) device, pick it in the
car options (*ESPHome device*): it becomes one more source for the commands of the card
and strategies (charge limit and current, data refresh, charge flap, doors, battery). It
does not replace the other integrations: it has no lock, climate or openings.

### Styles

- **Automatic / Studio**: the car from Tesla's configurator, loaded by your browser on
  the fly (nothing is copied or stored); drawn when it cannot be loaded. These pictures
  come from Tesla's website and stay subject to its terms: use the Drawing style if you
  prefer not to load them.
- **Drawing**: cars drawn by this integration (Model 3 and Model Y, any colour, frunk
  and trunk that open, animated charging cable). No external pictures.

## The card

```yaml
type: custom:tesla-dashboard-card
vehicle: <entry id>   # optional with a single car
```

Four views (main, charge, controls, climate with the heated seats on the car seen from
above). Options of the visual editor: `vehicle`, `name`, `style` (`auto`, `studio`,
`drawing`), `view` (`charge`, `controls` or `climate` to pin the card to one view),
`source` (the integration the data is read from when several see the same car),
`commands` (source integration of the commands, ESPHome included; the same car seen by two integrations is
matched by VIN) and `buttons` (the entity behind every button).

## Dashboard and sections

`custom:tesla-dashboard` builds a whole dashboard, a section per car with title, card and
map, and has a visual editor. YAML options: `title`, `vehicles`, `style`, `source`, `commands`,
`columns` (1-4) and `parts`: what each section holds, in order (`heading`, `card`,
`charge`, `controls`, `climate`, `map`); a list of lists makes several sections per car.
In a sections view, *Add section → Tesla Dashboard* adds the section of a single car.

## Limits

Cars are read, not configured: a button only shows when the source integration has the
entity. Drawn models: Model 3 and Model Y.

## License

[MIT](LICENSE)
