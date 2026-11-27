const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { logAction, checkHierarchy } = require('../../utils');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Ban een gebruiker van de server')
    .addUserOption((o) => o.setName('gebruiker').setDescription('Wie wil je bannen?').setRequired(true))
    .addStringOption((o) => o.setName('reden').setDescription('Waarom?'))
    .addIntegerOption((o) =>
      o.setName('berichten_dagen').setDescription('Berichten van de afgelopen X dagen verwijderen (0-7)').setMinValue(0).setMaxValue(7),
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),
  async execute(interaction) {
    const user = interaction.options.getUser('gebruiker');
    const member = interaction.options.getMember('gebruiker');
    const reason = interaction.options.getString('reden') ?? 'Geen reden opgegeven';
    const days = interaction.options.getInteger('berichten_dagen') ?? 0;

    const error = checkHierarchy(interaction, member);
    if (error) return interaction.reply({ content: `❌ ${error}`, flags: MessageFlags.Ephemeral });

    if (member) await user.send(`Je bent verbannen uit **${interaction.guild.name}**. Reden: ${reason}`).catch(() => null);
    await interaction.guild.members.ban(user, {
      reason: `${interaction.user.tag}: ${reason}`,
      deleteMessageSeconds: days * 24 * 60 * 60,
    });

    await interaction.reply(`🔨 **${user.tag}** is verbannen. Reden: ${reason}`);
    await logAction(interaction.guild, { action: 'Ban', target: user, moderator: interaction.user, reason });
  },
};
