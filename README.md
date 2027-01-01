# Crxy Discord Bot

Een simpele Discord-bot voor Crxy, gemaakt met [discord.js](https://discord.js.org) v14.
De bot gaat online (zonder status) en heeft deze commando's:
- `/embed` (alleen `1057307298894196756`, `1508113881158123623` en `1519379761737109686`): formulier met titel, link (maakt de titel
  klikbaar), omschrijving en kanaal. Plaatst een embed met zwarte rand en de serverbanner.
- `/verlengen` (alleen `1057307298894196756` en `1129723940630171708`): status van het verlengen bij Bot-Hosting,
  met knoppen Verlengen / Ik heb verlengd / Herinnering nu sturen. 3 dagen na "Ik heb verlengd" krijgt alleen `1129723940630171708` een
  herinnering-DM (daarna elke 12 uur), met logo en banner.
- `/restart`: herstart de bot (alleen voor `1508113881158123623` en `1057307298894196756`; het antwoord ziet alleen jij).
- `/recent-crxy`, `/recent-jg` en `/recent-jelmer` (staff, `1508113881158123623` en `1057307298894196756`): opent een formulier (titel, made for, YouTube-link) en post een embed
  met de thumbnail van de video in kanaal `1541326418687033454`. "Made by" wordt automatisch ingevuld,
  en daaronder komt de Crxy-, JG- of Jelmer-banner als apart bericht.
- `/giveaway` (alleen `1508113881158123623` en `1057307298894196756`): formulier (prijs, duur, aantal winnaars, beschrijving). De giveaway komt
  in kanaal `1541340304882409492` met een 🎉 Meedoen-knop en eindigt automatisch. De uitslag komt in een embed met banner.
- `/end-giveaway` (alleen `1508113881158123623` en `1057307298894196756`): stopt een lopende giveaway meteen en trekt de winnaar(s) uit de huidige deelnemers.
  Giveaways worden opgeslagen in `data/giveaways.json`, dus ze lopen gewoon door na een herstart.

**To-do-list:** in kanaal `1575959406288306388` staat een embed. Elke zin die iemand daar typt komt erin.
Alleen `1508113881158123623` en `1057307298894196756` kunnen via het menu **✅ Toegevoegd** punten afvinken of via **🗑️ Verwijderen**
punten weghalen die niet goed zijn; de inzender krijgt in beide gevallen een DM. Vereist de **Message Content Intent** in de Developer Portal.

**Automatische staff-rol:** wie rol `1508113881158123623`, `1519379761737109686` of `1569373066260381747` heeft,
krijgt automatisch de staff-rol `1506925197880590408` (gecontroleerd bij elke start en zodra iemand een rol krijgt).
Wie de staff-rol heeft zonder een van die drie rollen, raakt hem kwijt (ook bij opstarten).
Vereist de **Server Members Intent** en de permissie **Rollen beheren** (bot-rol boven de staff-rol).

**Logs** (elk in een embed met de serverbanner):
- `1576232148086685846`: rollen aangepast (aan wie, door wie, welke rollen).
- `1576232182496895067`: tickets geopend en gesloten (met reden) + HTML-transcript.
- `1576232229376622723`: joins en leaves (met rollen). Vertrekt iemand met de staff-rol, dan wordt `1508113881158123623` getagd.
- `1576232262482272366`: timeouts en bans (aan wie, door wie, duur, reden).
De bot heeft hiervoor de permissie **Auditlog bekijken** nodig.

**Ticketsysteem:** bij elke (her)start controleert de bot of het ticketpaneel (met banner en uitklapmenu)
nog in kanaal `1541367105092591697` staat, en plaatst het opnieuw als het weg is.
- Keuzes: Montage Crxy.nl, Montage Jg_0455, Montage Jelmer, Thumbnail en Vragen.
- Tickets komen in de categorie `1575962262860992582` en zijn zichtbaar voor de maker en de rol `1506925197880590408`.
- Knoppen in een ticket: **🙋 Oppakken** (staff, kanaalnaam krijgt ⏳), **✅ Afgerond** (staff, kanaalnaam krijgt ✅)
  en **🔒 Sluiten** (de maker van het ticket of staff, met verplichte reden).
- Verlaat de maker van een ticket de server, dan komt er een melding in het ticket met een @staff-tag.
  Bij het opstarten worden open tickets hier ook op gecontroleerd (maximaal één melding per ticket).
- Instellingen staan bovenaan `src/tickets.js`.

Alle instellingen staan in de **omgeving van bot-hosting.net** (geen `.env` nodig op de host):
- `DISCORD_TOKEN`: de token van de bot.
- `BOTHOSTING_API_KEY`: sleutel van https://bot-hosting.net/developer (begint met `bhk_`, recht `deployments:power`), voor `/restart`.

## Starten
1. Maak een bot aan in de [Discord Developer Portal](https://discord.com/developers/applications) en kopieer bij **Bot** de token.
2. Alleen als je de bot op je eigen computer draait: kopieer `.env.example` naar `.env` en vul de waarden in.
3. Start de bot:

```bash
npm install
npm start
```

## Bothosting (bot-hosting.net)
- Kies een **Node.js**-server (versie 18.17 of nieuwer).
- Startbestand: `index.js`.
- Upload alles behalve `node_modules`. Zet de instellingen hierboven in de omgeving van bot-hosting.net.
