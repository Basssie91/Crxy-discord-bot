const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const config = require('../../config');

module.exports = {
  data: new SlashCommandBuilder().setName('help').setDescription('Overzicht van alle commando\'s'),
  async execute(interaction) {
    const byCategory = {};
    for (const cmd of interaction.client.commands.values()) {
      (byCategory[cmd.category] ??= []).push(`\`/${cmd.data.name}\` – ${cmd.data.description}`);
    }

    const embed = new EmbedBuilder()
      .setColor(config.color)
      .setTitle('📖 Crxy Bot – commando\'s')
      .addFields(
        Object.entries(byCategory).map(([cat, lines]) => ({
          name: cat.charAt(0).toUpperCase() + cat.slice(1),
          value: lines.join('\n'),
        })),
      );

    await interaction.reply({ embeds: [embed] });
  },
};
