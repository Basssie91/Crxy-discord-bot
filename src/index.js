const fs = require('node:fs');
const path = require('node:path');
const { Client, GatewayIntentBits } = require('discord.js');
const config = require('./config');
const { loadCommands } = require('./loader');
const { deployCommands } = require('./deploy-commands');

if (!config.token) {
  console.error('DISCORD_TOKEN ontbreekt. Zet hem in een .env-bestand (zie .env.example) of als omgevingsvariabele in je hostingpaneel.');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers, // nodig voor welkomstberichten
  ],
});

client.commands = loadCommands();

// Events laden uit src/events
const eventsDir = path.join(__dirname, 'events');
for (const file of fs.readdirSync(eventsDir).filter((f) => f.endsWith('.js'))) {
  const event = require(path.join(eventsDir, file));
  const handler = (...args) => event.execute(...args, client);
  if (event.once) client.once(event.name, handler);
  else client.on(event.name, handler);
}

process.on('unhandledRejection', (err) => console.error('Onverwerkte fout:', err));

(async () => {
  if (config.autoDeploy) {
    // Fouten hierbij stoppen de bot niet; hij start gewoon door.
    await deployCommands(client.commands).catch((err) =>
      console.error('Automatisch registreren van commando\'s mislukt:', err.message ?? err),
    );
  }
  await client.login(config.token);
})().catch((err) => {
  console.error('Inloggen mislukt. Klopt je DISCORD_TOKEN?', err.message ?? err);
  process.exit(1);
});
