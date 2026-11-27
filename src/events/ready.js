const { Events, ActivityType } = require('discord.js');

module.exports = {
  name: Events.ClientReady,
  once: true,
  execute(client) {
    console.log(`✅ Ingelogd als ${client.user.tag} (${client.commands.size} commando's geladen)`);
    client.user.setActivity('Crxy', { type: ActivityType.Watching });
  },
};
