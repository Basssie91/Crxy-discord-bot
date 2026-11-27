const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { logAction } = require('../../utils');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Hef een ban op')
    .addStringOption((o) => o.setName('gebruiker_id').setDescription('Het ID van de gebruiker').setRequired(true))
    .addStringOption((o) => o.setName('reden').setDescription('Waarom?'))
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),
  async execute(interaction) {
    const id = interaction.options.getString('gebruiker_id').trim();
    const reason = interaction.options.getString('reden') ?? 'Geen reden opgegeven';

    const user = await interaction.guild.members.unban(id, `${interaction.user.tag}: ${reason}`).catch(() => null);
    if (!user) return interaction.reply({ content: '❌ Geen ban gevonden voor dat ID.', flags: MessageFlags.Ephemeral });

    await interaction.reply(`✅ Ban van **${user.tag}** is opgeheven.`);
    await logAction(interaction.guild, { action: 'Unban', target: user, moderator: interaction.user, reason });
  },
};
