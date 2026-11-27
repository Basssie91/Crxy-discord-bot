const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder().setName('ping').setDescription('Laat de reactietijd van de bot zien'),
  async execute(interaction) {
    const { resource } = await interaction.reply({ content: '🏓 Pingen...', withResponse: true });
    const latency = resource.message.createdTimestamp - interaction.createdTimestamp;
    await interaction.editReply(`🏓 Pong! Bot: **${latency}ms** · API: **${Math.round(interaction.client.ws.ping)}ms**`);
  },
};
