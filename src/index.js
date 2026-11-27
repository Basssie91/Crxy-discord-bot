const fs = require('node:fs');
const path = require('node:path');
const { Client, GatewayIntentBits } = require('discord.js');
const config = require('./config');
const { loadCommands } = require('./loader');

if (!config.token) {
  console.error('DISCORD_TOKEN ontbreekt. Maak een .env-bestand aan (zie .env.example).');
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

client.login(config.token);
