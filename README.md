# Crxy Discord Bot

Een simpele Discord-bot voor Crxy, gemaakt met [discord.js](https://discord.js.org) v14.
De bot gaat online en heeft één commando: `/restart` (alleen voor beheerders).
Voor `/restart` heb je een API-sleutel uit het paneel nodig:
1. Ga naar https://control.bot-hosting.net/account/api (Account → API Credentials).
2. Maak een sleutel aan (begint met `ptlc_`) en zet hem als `BOTHOSTING_API_KEY` in je `.env`.
De server-ID wordt automatisch gevonden. Lukt dat niet, zet dan `SERVER_ID` (de code uit de adresbalk: `.../server/abc12345`).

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
