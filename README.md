# Crxy Discord Bot

Een Discord-bot voor de Crxy-server, gemaakt met [discord.js](https://discord.js.org) v14.

## Commando's

| Categorie | Commando | Wat doet het? |
|-----------|----------|---------------|
| Algemeen  | `/help` | Overzicht van alle commando's |
| Algemeen  | `/ping` | Reactietijd van de bot |
| Algemeen  | `/serverinfo` | Info over de server |
| Algemeen  | `/userinfo [gebruiker]` | Info over een gebruiker |
| Moderatie | `/clear <aantal>` | 1–100 berichten verwijderen |
| Moderatie | `/kick <gebruiker> [reden]` | Lid kicken |
| Moderatie | `/ban <gebruiker> [reden] [berichten_dagen]` | Gebruiker bannen |
| Moderatie | `/unban <gebruiker_id> [reden]` | Ban opheffen |
| Moderatie | `/timeout <gebruiker> <duur> [reden]` | Time-out geven of opheffen |

Daarnaast stuurt de bot een **welkomstbericht** naar nieuwe leden (als `WELCOME_CHANNEL_ID` is ingesteld) en **logt** hij moderatie-acties (als `LOG_CHANNEL_ID` is ingesteld).

## Installatie

### 1. Bot aanmaken in Discord
1. Ga naar de [Discord Developer Portal](https://discord.com/developers/applications) → **New Application**.
2. Kopieer bij **General Information** het **Application ID** (dit is je `CLIENT_ID`).
3. Ga naar **Bot** → **Reset Token** en kopieer de token (dit is je `DISCORD_TOKEN`). Deel deze met niemand!
4. Zet onder **Privileged Gateway Intents** de **Server Members Intent** aan (nodig voor welkomstberichten).
5. Ga naar **OAuth2 → URL Generator**, vink `bot` en `applications.commands` aan, en geef de rechten
   *Kick Members, Ban Members, Moderate Members, Manage Messages, Send Messages, Embed Links, View Channels*.
   Open de gegenereerde link om de bot aan je server toe te voegen.

### 2. Project instellen
Je hebt [Node.js](https://nodejs.org) 18.17 of nieuwer nodig.

```bash
npm install
```

Kopieer `.env.example` naar `.env` en vul de waarden in. (Zet in Discord **Ontwikkelaarsmodus** aan via
Instellingen → Geavanceerd, dan kun je met rechtsklik ID's kopiëren.)

### 3. Commando's registreren en starten
```bash
npm run deploy
```
```bash
npm start
```

Draai `npm run deploy` opnieuw als je een commando toevoegt of wijzigt.

> **Tip:** zet de rol van de bot in de serverinstellingen **boven** de rollen die hij moet kunnen modereren.

## Zelf een commando toevoegen
Maak een nieuw bestand in `src/commands/<categorie>/`, bijvoorbeeld `src/commands/fun/zeg.js`:

```js
const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('zeg')
    .setDescription('Laat de bot iets zeggen')
    .addStringOption((o) => o.setName('tekst').setDescription('Wat?').setRequired(true)),
  async execute(interaction) {
    await interaction.reply(interaction.options.getString('tekst'));
  },
};
```

Daarna `npm run deploy` en de bot herstarten. Nieuwe mappen worden automatisch een categorie in `/help`.

## Projectstructuur
```
src/
├── index.js             # start de bot
├── deploy-commands.js   # registreert slash-commando's
├── config.js            # leest .env
├── loader.js            # laadt alle commando's
├── utils.js             # logging & rol-controles
├── events/              # ready, interactionCreate, guildMemberAdd
└── commands/
    ├── algemeen/
    └── moderatie/
```
