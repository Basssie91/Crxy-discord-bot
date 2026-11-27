const { Events, MessageFlags } = require('discord.js');

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction, client) {
    if (!interaction.isChatInputCommand()) return;

    const command = client.commands.get(interaction.commandName);
    if (!command) return;

    try {
      await command.execute(interaction);
    } catch (err) {
      console.error(`Fout in /${interaction.commandName}:`, err);
      const reply = { content: '❌ Er ging iets mis bij het uitvoeren van dit commando.', flags: MessageFlags.Ephemeral };
      if (interaction.replied || interaction.deferred) await interaction.followUp(reply).catch(() => null);
      else await interaction.reply(reply).catch(() => null);
    }
  },
};
