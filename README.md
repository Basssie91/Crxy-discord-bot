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
| Beheer    | `/restart` | Bot herstarten (alleen beheerders) |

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

### 3. Starten
```bash
npm start
```

Bij het opstarten registreert de bot zijn slash-commando's automatisch bij Discord. Wil je dat niet,
zet dan `AUTO_DEPLOY=false` en gebruik `npm run deploy` om ze handmatig te registreren.

## Bothosting
De bot werkt op de meeste hostingdiensten (Pterodactyl-panelen zoals bot-hosting, Railway, Render, een VPS, ...).

**Wat de host nodig heeft:**
- **Node.js 18.17 of nieuwer** (aangeraden: 22). Kies in je paneel een Node.js/discord.js-egg of -image.
- **Startbestand:** `index.js` (in de hoofdmap), of startcommando `npm start`.
- **Pakketten:** de host installeert ze uit `package.json` (`npm install`). Upload de map `node_modules` niet mee.
- **Instellingen:** upload een ingevuld `.env`-bestand naar de hoofdmap, of zet `DISCORD_TOKEN`, `CLIENT_ID`,
  `GUILD_ID` (en eventueel de andere waarden uit `.env.example`) als omgevingsvariabelen/startup-variabelen in je paneel.

**Pterodactyl-paneel (bijv. bot-hosting):**
1. Upload alle bestanden **behalve** `node_modules` (of koppel je GitHub-repository als het paneel dat kan).
2. Zet bij **Startup** het startbestand (*Main file*/*JS file*) op `index.js`.
3. Upload je `.env` naar de hoofdmap (`/home/container`).
4. Klik op **Start**. De pakketten worden automatisch geïnstalleerd en de commando's worden geregistreerd.

**`/restart` instellen (Pterodactyl):**
1. Klik in het paneel rechtsboven op je **account** → **API Credentials**.
2. Vul een omschrijving in (bijv. `Crxy bot`), laat *Allowed IPs* leeg en klik op **Create**.
3. Kopieer de sleutel (begint met `ptlc_`) meteen: je ziet hem maar één keer.
4. Zet in `.env` (of de variabelen van je paneel):
   - `BOTHOSTING_API_KEY` = die sleutel
   - `PANEL_URL` = het adres van je paneel, bijv. `https://control.voorbeeld.net`
   - `SERVER_ID` = de code uit de adresbalk als je je server open hebt: `.../server/`**`abc12345`**

Zonder deze sleutel werkt `/restart` ook: de bot sluit zichzelf dan af en het paneel start hem
automatisch opnieuw op (als crash-detectie aanstaat).

**Railway / Heroku-achtige hosts:** gebruiken het meegeleverde `Procfile` (`worker: npm start`).
Zet de variabelen in het dashboard van de host. Het is een *worker*, dus er is geen webpoort nodig.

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

Daarna de bot herstarten (de commando's worden automatisch opnieuw geregistreerd). Nieuwe mappen worden automatisch een categorie in `/help`.

## Projectstructuur
```
index.js                 # startbestand voor hosting (start src/index.js)
Procfile                 # voor Railway/Heroku-achtige hosts
src/
├── index.js             # start de bot
├── deploy-commands.js   # registreert slash-commando's (automatisch of via npm run deploy)
├── config.js            # leest .env
├── loader.js            # laadt alle commando's
├── utils.js             # logging & rol-controles
├── events/              # ready, interactionCreate, guildMemberAdd
└── commands/
    ├── algemeen/
    └── moderatie/
```
