// Registreert de slash-commando's bij Discord.
// - Gebeurt automatisch bij het opstarten van de bot (AUTO_DEPLOY=true, standaard).
// - Handmatig kan ook:  npm run deploy
const { REST, Routes } = require('discord.js');
const config = require('./config');
const { loadCommands } = require('./loader');

async function deployCommands(commands = loadCommands()) {
  if (!config.token || !config.clientId) {
    throw new Error('DISCORD_TOKEN en CLIENT_ID zijn verplicht.');
  }
  const body = [...commands.values()].map((c) => c.data.toJSON());
  const rest = new REST().setToken(config.token);

  // Met GUILD_ID worden commando's direct zichtbaar in die ene server.
  // Zonder GUILD_ID worden ze globaal geregistreerd (kan even duren).
  const route = config.guildId
    ? Routes.applicationGuildCommands(config.clientId, config.guildId)
    : Routes.applicationCommands(config.clientId);

  const data = await rest.put(route, { body });
  console.log(`✅ ${data.length} commando('s) geregistreerd${config.guildId ? ' in je server' : ' globaal'}.`);
}

module.exports = { deployCommands };

if (require.main === module) {
  deployCommands().catch((err) => {
    console.error('Registreren mislukt:', err.message ?? err);
    process.exit(1);
  });
}
