// Registreert de slash-commando's bij Discord. Draai dit opnieuw als je
// een commando toevoegt of de opties ervan wijzigt:  npm run deploy
const { REST, Routes } = require('discord.js');
const config = require('./config');
const { loadCommands } = require('./loader');

if (!config.token || !config.clientId) {
  console.error('DISCORD_TOKEN en CLIENT_ID zijn verplicht in .env.');
  process.exit(1);
}

const body = [...loadCommands().values()].map((c) => c.data.toJSON());
const rest = new REST().setToken(config.token);

(async () => {
  try {
    // Met GUILD_ID worden commando's direct zichtbaar in die ene server.
    // Zonder GUILD_ID worden ze globaal geregistreerd (kan even duren).
    const route = config.guildId
      ? Routes.applicationGuildCommands(config.clientId, config.guildId)
      : Routes.applicationCommands(config.clientId);

    const data = await rest.put(route, { body });
    console.log(`✅ ${data.length} commando('s) geregistreerd${config.guildId ? ' in je server' : ' globaal'}.`);
  } catch (err) {
    console.error('Registreren mislukt:', err);
    process.exit(1);
  }
})();
