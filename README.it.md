# Tesla Dashboard

[![hacs_badge](https://img.shields.io/badge/HACS-Default-41BDF5.svg)](https://hacs.xyz)
[![Validate](https://github.com/giannisigalotti/ha-tesla-dashboard/actions/workflows/validate.yml/badge.svg)](https://github.com/giannisigalotti/ha-tesla-dashboard/actions/workflows/validate.yml)
[![Tests](https://github.com/giannisigalotti/ha-tesla-dashboard/actions/workflows/tests.yml/badge.svg)](https://github.com/giannisigalotti/ha-tesla-dashboard/actions/workflows/tests.yml)

🇬🇧 *[Read in English](README.md)*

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

Il modo più rapido, con qualsiasi versione, è questo pulsante: apre il
repository nel tuo Home Assistant.

[![Apri il repository nel Marketplace del tuo Home Assistant.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=giannisigalotti&repository=ha-tesla-dashboard&category=integration)

### Home Assistant 2026.11 o successivo: Marketplace

HACS è ora integrato in Home Assistant e si chiama Marketplace.

1. *Impostazioni → Marketplace* e cerca **Tesla Dashboard**.
2. Apri la pagina **Tesla Dashboard** e scegli *Install*. Di solito un'integrazione è
   pronta senza riavvio; se serve, lo segnala *Impostazioni → Sistema → Riparazioni*.

### Home Assistant 2026.10 o precedente: HACS (installato a parte)

1. In HACS cerca **Tesla Dashboard**.
2. Installa **Tesla Dashboard** e riavvia Home Assistant.

### Manuale

Copia `custom_components/tesla_dashboard` nella cartella `custom_components` di
Home Assistant e riavvia.

## Configurazione

*Impostazioni → Dispositivi e servizi → Aggiungi integrazione → Tesla Dashboard*:

1. scegli l'auto e l'integrazione da cui leggere i dati (una voce per auto);
2. scegli l'aspetto: modello (Model 3 o Model Y), colore e stile.

L'aspetto si cambia in qualsiasi momento dalle opzioni della voce.

**Cambiare la fonte dei dati.** Se la stessa auto è in più integrazioni Tesla (stessa auto o
stesso VIN), puoi cambiare quella da cui viene letta senza toglierla: sulla voce dell'auto
apri *⋮ → Riconfigura* e scegli *Dati da*. Lo storico delle posizioni, gli ultimi valori
noti e le card che puntano all'auto restano come sono; le card e le sections che non
indicano `source` seguono la nuova fonte. Serve per esempio a passare da Tesla Custom
Integration (solo lettura) a Tesla Fleet, Teslemetry o Tessie per avere i comandi. Se
l'auto è vista da una sola integrazione, aggiungila prima a un'altra.

**Posizione da un altro localizzatore, facoltativo.** Le fonti non sono uguali sulla
posizione: Tesla Fleet la aggiorna circa ogni 10 minuti mentre guidi, Tesla Custom
Integration con TeslaMate circa ogni secondo. Nelle opzioni dell'auto (*Posizione da*) si
può scegliere qualsiasi `device_tracker` con coordinate: vale solo per la mappa e lo storico
delle posizioni, tutto il resto resta sulla fonte dei dati, anche quando una card indica
`source`. Vuoto significa il localizzatore della fonte dei dati. Finché quello scelto non ha
una posizione (rimosso, non disponibile, senza coordinate) si usa quello della fonte dei
dati. Va bene anche un telefono, ma segue la persona, anche lontano dall'auto. Un
localizzatore che smette di aggiornarsi tenendo l'ultima posizione non viene riconosciuto.

**ESPHome (Bluetooth), facoltativo.** Se hai un dispositivo
[esphome-tesla-ble](https://github.com/yoziru/esphome-tesla-ble), indicalo nelle opzioni
dell'auto (*Dispositivo ESPHome*): compare tra le sorgenti dei comandi della card e delle
strategy e fornisce limite e corrente di ricarica, aggiornamento dati e lo stato di
sportello, portiere e batteria. Non sostituisce le altre integrazioni: non ha serratura,
clima o aperture.

### Stili

| Stile | Cosa mostra |
|---|---|
| Automatico / 3D (predefinito) | L'auto disegnata dal tuo browser da un modello 3D incluso nell'integrazione (Model 3 2024+, Model 3 2017–2023, Model Y 2020–2024; colore a scelta; frunk e bagagliaio aperti diventano arancioni; col cavo collegato accanto all'auto compaiono la colonnina e il cavo). Il browser fa un'immagine ferma una volta sola e la tiene, quindi poi non consuma nulla. Con l'opzione *3D interattivo* puoi girare attorno all'auto della vista principale e di Ricarica col dito o col mouse (disegna solo mentre la tocchi); è spenta di norma perché può essere pesante sui dispositivi meno recenti. Se il browser non sa fare il 3D, compare il disegno. |
| Studio | L'auto del configuratore Tesla, caricata dal tuo browser al momento (non viene copiata né salvata); se non arriva, il disegno. |
| Disegno | Auto disegnate da questa integrazione (Model 3 e Model Y, colore a scelta, frunk e bagagliaio che si aprono, cavo di ricarica animato). Non è più nei menu: è quello che la card mostra quando gli altri stili non si possono mostrare; card e auto che lo usano già lo tengono. |

Le immagini dello stile Studio provengono dal sito Tesla e restano soggette alle sue
condizioni: si caricano solo se scegli questo stile.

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
| `style` | `auto`, `studio`, `3d` o `drawing` (se manca, vale quello scelto nelle opzioni dell'auto) |
| `model_3d` | Modello 3D: `model3_highland`, `model3_classic` o `modely_classic` (se manca, quello del disegno dell'auto) |
| `interior_3d` | Colore degli interni nel 3D: `black` (neri) o `white` (bianchi); se manca, quello del modello |
| `interactive_3d` | `true`: si gira attorno all'auto della vista principale e di Ricarica (spento di norma) |
| `view` | `charge`, `controls` o `climate`: la card mostra solo quella vista |
| `source` | Integrazione da cui leggere i dati, se la stessa auto è vista da più integrazioni (Fleet, Tesla Custom...; riconosciuta dal VIN). Senza, quella scelta per l'auto (vedi *Cambiare la fonte dei dati*) |
| `commands` | Integrazione da cui prendere i comandi, anche l'ESPHome collegato all'auto |
| `buttons` | I pulsanti dell'auto, uno per uno (vedi *Pulsanti*) |
| `custom_buttons` | Pulsanti tuoi (vedi *Pulsanti*) |

### Pulsanti

Ogni pulsante dell'auto si può nascondere, cambiare di icona, nome o comando, e può chiedere
conferma prima di partire. Sblocco, apertura di frunk, bagagliaio e finestrini, lampeggio,
clacson e avvio senza chiave chiedono conferma di default; `confirm: false` la toglie. La
domanda compare dentro la card. Con `custom_buttons` si aggiungono pulsanti tuoi: nella vista
principale (al massimo sei tondi in tutto) e nella vista comandi, con qualsiasi azione di
Home Assistant. Tutto si imposta anche dall'editor grafico.

```yaml
buttons:
  lock: lock.altra_serratura     # solo un'altra entità, come prima
  frunk:
    hide: true                   # sparisce da tutte le viste
  honk:
    icon: mdi:bullhorn
    name: Clacson
    confirm: false               # nessuna domanda
  trunk:
    confirm_text: Apro il bagagliaio adesso?
  charge_port_door:
    tap_action:                  # al posto del comando del pulsante
      action: perform-action
      perform_action: script.apri_sportello
custom_buttons:
  - name: Cancello
    icon: mdi:gate
    entity: cover.cancello       # facoltativa: acceso quando è aperto
    show: [main, controls]       # se manca, tutte e due
    confirm: true
    confirm_text: Apro il cancello?
    tap_action:
      action: perform-action
      perform_action: cover.open_cover
      target:
        entity_id: cover.cancello
```

Senza `tap_action` un pulsante personalizzato accende e spegne la sua `entity`.

Nella vista ricarica c'è il pulsante **Avvia ricarica / Ferma ricarica**, sull'interruttore di
ricarica dell'integrazione che dà i comandi. Compare quando il cavo è collegato o l'auto sta
caricando.

**Pressione delle gomme**: nella vista comandi, attorno all'auto vista dall'alto (stili `3d` e `drawing`)
oppure con il pulsante *Gomme* (stile `studio`). La vista principale avvisa se una gomma è sotto
2,6 bar. In bar dove le distanze sono in km, altrimenti in psi. Con Tesla Fleet e Teslemetry i
quattro sensori di pressione sono disattivati in partenza: vanno abilitati in Home Assistant.

Toccare il disegno apre le informazioni dell'entità; i comandi (serratura, clima,
frunk, bagagliaio, sportello di ricarica, limite e corrente di ricarica, sedili,
lampeggio, clacson) usano le entità dell'integrazione scelta.

In alto a destra nella vista principale ci sono due icone: *Aggiorna dati* (la freccia
circolare) e, quando la sorgente ha un pulsante di sveglia a parte (Tesla Custom Integration
ed ESPHome), *Sveglia l'auto* (le Zzz barrate, evidenziata quando l'auto dorme). Con
Tesla Fleet, Teslemetry e Tessie l'icona di aggiornamento è già il comando di sveglia,
perché non ne hanno un altro; appena l'auto risponde, la card chiede a Home Assistant di
leggerla subito (altrimenti Tesla Fleet aggiorna solo ogni 10 minuti). Con Tesla
Custom Integration anche *Aggiorna dati* sveglia l'auto. Se la card legge i dati da Tesla
Custom Integration mentre il comando arriva da un'altra (`commands`), viene premuto anche il
pulsante di aggiornamento di Tesla Custom.

**Dopo un riavvio con l'auto spenta.** Tesla Fleet e Teslemetry possono ripartire vuote (Tessie
no: legge l'ultimo stato conservato dal servizio Tessie): quasi
tutti i sensori restano *sconosciuto* finché l'auto non è sveglia durante un aggiornamento.
L'integrazione conserva l'ultimo valore reale delle entità dell'auto (in `.storage`, accanto
allo storico delle posizioni; si cancellano con l'auto) e la card li mostra, con l'orario
*Ultimi dati* in arancione accanto allo stato, finché l'auto non risponde. I valori che dicono
cosa sta facendo l'auto adesso (online, addormentata, marcia, velocità) non vengono mai presi
da quelli vecchi, e un valore viene salvato solo dopo che l'auto ha risposto (prima Tesla
Fleet dichiara valori inventati, come un frunk *aperto*).

### Comandi con Tesla Custom Integration

Tesla Custom Integration configurata con il normale accesso Tesla (Owner API) può solo
**leggere** l'auto (e svegliarla): dal 2024 Tesla rifiuta i suoi comandi su Model 3,
Model Y e Model S/X recenti, perché non sono firmati con una chiave abbinata all'auto. Nel
log di Home Assistant compaiono come `TeslaException`.

Per i comandi usa **Tesla Fleet**, **Teslemetry** o **Tessie**, che li firmano con la loro
*chiave virtuale*. Abbinala auto per auto con il link indicato dall'integrazione (per Tesla
Fleet `https://tesla.com/_ak/<dominio della tua app>`, aperto sul telefono con l'app Tesla),
poi appoggia la key card in auto. Nella card imposta `commands` (*Comandi da* nell'editor)
su quell'integrazione; Tesla Custom può restare per i dati. Un'entità di Tesla Custom
indicata in `buttons` vince su `commands`.

### Inviare una destinazione all'auto

L'azione `tesla_dashboard.navigate` invia un luogo al navigatore dell'auto:

```yaml
action: tesla_dashboard.navigate
data:
  device_id: <l'auto>
  latitude: 45.4642
  longitude: 9.19
  mode: next_stop
```

`mode` dice cosa fare del viaggio già impostato: `replace` lo sostituisce (predefinito),
`next_stop` aggiunge il luogo come prossima tappa, `last_stop` come ultima.
**Tessie** può solo sostituire il viaggio. Funziona con **Tesla Fleet** (da Home Assistant
2026.11), **Teslemetry** e **Tessie** e può svegliare l'auto. Se l'auto è in più
integrazioni si usa quella scelta, oppure un'altra se quella non è attiva o non può farlo.
Un comando non riuscito non viene inviato di nuovo.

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

## Mappa con intervallo di data e ora

La parte `map` della dashboard e delle section è una card a sé,
`custom:tesla-dashboard-map-card`: posizione e percorso dell'auto, con i pulsanti *Oggi*
(il predefinito), *Ieri*, *24 ore* e *7 giorni*, le frecce per il giorno precedente e successivo e due campi data-ora (*Dal* / *Al*) per
qualsiasi altro intervallo. Il recorder di Home Assistant cancella gli stati vecchi (`purge_keep_days`) e non sa
diradarli, quindi l'integrazione tiene uno **storico delle posizioni suo**, molto più
piccolo: salva una posizione solo quando l'auto si è spostata di almeno 25 m (o ha cambiato
luogo, per esempio casa / fuori), così un anno di guida pesa circa 10 MB per auto. Si
conserva per **365 giorni** di default; si cambia con *Giorni di storico delle posizioni*
nelle opzioni dell'auto (`0` lo spegne e cancella i punti salvati). Parte
dall'aggiornamento: le posizioni che il recorder ha ancora vengono importate una volta, quelle
più vecchie non si recuperano. Con lo storico spento la card legge il recorder. Il file sta in
`.storage` (`tesla_dashboard_<id della voce>_track.db`). Usata da sola:

```yaml
type: custom:tesla-dashboard-map-card
vehicle: <id della voce>   # facoltativo con una sola auto
collapsed: true            # facoltativo: true (predefinito) parte chiusa, false parte aperta
default_zoom: 15           # facoltativo
title: Posizione           # facoltativo
```

La mappa parte **chiusa**, come un titolo con una freccia che la apre e la chiude, e non
carica niente finché non la apri. Nella strategy della dashboard e nelle section,
`map_collapsed: false` (*Mappa chiusa all'apertura* negli editor) la fa partire aperta.

## Limiti

- Le auto sono lette, non configurate: se un'entità manca nell'integrazione di origine,
  il relativo pulsante non compare.
- Modelli disegnati: Model 3 e Model Y.
- Tesla Custom Integration legge soltanto l'auto: per i comandi servono Tesla Fleet,
  Teslemetry o Tessie (vedi *Comandi con Tesla Custom Integration*).

## Altre integrazioni
Le altre integrazioni per Home Assistant dello stesso autore sono elencate nel [profilo GitHub](https://github.com/giannisigalotti).

## Licenza

[MIT](LICENSE) per il codice. I modelli 3D delle auto hanno la loro licenza (CC BY 4.0) e
three.js la sua licenza MIT: vedi [Crediti](#crediti).

## Crediti

I modelli 3D delle auto vengono da [Garage for Tesla](https://github.com/diogopires21-alt/garage-for-tesla)
di Diogo Pires, che li ha preparati per il web. I modelli originali sono su Sketchfab:

- Model 3 (2024+): ["2024 Tesla Model 3"](https://sketchfab.com/3d-models/2024-tesla-model-3-fd22be415215453693d67e33aa7812d0) di **RBLXSupercars**, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Model 3 (2017–2023): ["Tesla M3 model"](https://sketchfab.com/3d-models/tesla-m3-model-3a602469d7874d1397efa67182198705) di **wintrez**, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Model Y (2020–2024): ["Tesla Model Y 2021"](https://sketchfab.com/3d-models/tesla-model-y-2021-c0a86cac582d4b33aba0fb1b1912d970) di **763468712**, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Motore 3D: [three.js](https://threejs.org) (MIT).

Dettagli e modifiche fatte a ciascun modello: [`frontend/3d/LICENSES.md`](custom_components/tesla_dashboard/frontend/3d/LICENSES.md).
"Tesla", "Model 3" e "Model Y" sono marchi di Tesla, Inc.; questo progetto non è affiliato a Tesla.
