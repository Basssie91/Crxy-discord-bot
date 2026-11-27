const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('clear')
    .setDescription('Verwijder berichten in dit kanaal')
    .addIntegerOption((o) =>
      o.setName('aantal').setDescription('Hoeveel berichten (1-100)').setRequired(true).setMinValue(1).setMaxValue(100),
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
  async execute(interaction) {
    const amount = interaction.options.getInteger('aantal');
    // true = berichten ouder dan 14 dagen overslaan (Discord staat dat niet toe)
    const deleted = await interaction.channel.bulkDelete(amount, true);
    await interaction.reply({ content: `🧹 ${deleted.size} bericht(en) verwijderd.`, flags: MessageFlags.Ephemeral });
  },
};
