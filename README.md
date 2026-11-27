# Crxy Discord Bot

Een simpele Discord-bot voor Crxy, gemaakt met [discord.js](https://discord.js.org) v14.
De bot gaat online en heeft één commando: `/restart` (alleen voor beheerders).
De bot sluit zich dan af en bot-hosting.net start hem automatisch opnieuw op.

## Starten
1. Maak een bot aan in de [Discord Developer Portal](https://discord.com/developers/applications) en kopieer bij **Bot** de token.
2. Kopieer `.env.example` naar `.env` en vul `DISCORD_TOKEN` in.
3. Start de bot:

```bash
npm install
npm start
```

## Bothosting (bot-hosting.net)
- Kies een **Node.js**-server (versie 18.17 of nieuwer).
- Startbestand: `index.js`.
- Upload alles behalve `node_modules`, en upload je `.env` (of zet `DISCORD_TOKEN` als variabele in het paneel).
