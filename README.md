# Crxy Discord Bot

Een simpele Discord-bot voor Crxy, gemaakt met [discord.js](https://discord.js.org) v14.
De bot gaat online (zonder status) en heeft deze commando's (alleen voor beheerders):
- `/restart`: herstart de bot.
- `/ticketpaneel`: plaatst het ticketpaneel (met banner en uitklapmenu) in het kanaal waar je het typt.
  Keuzes: Montage Crxy.nl, Montage Jg_0455, Thumbnail en Vragen. Tickets komen in de categorie `🎫 TICKETS`
  en zijn zichtbaar voor de maker en de rol `1506925197880590408` (instellen in `src/tickets.js`).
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
