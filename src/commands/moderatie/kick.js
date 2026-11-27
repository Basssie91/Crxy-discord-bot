const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { logAction, checkHierarchy } = require('../../utils');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Kick een lid uit de server')
    .addUserOption((o) => o.setName('gebruiker').setDescription('Wie wil je kicken?').setRequired(true))
    .addStringOption((o) => o.setName('reden').setDescription('Waarom?'))
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers),
  async execute(interaction) {
    const member = interaction.options.getMember('gebruiker');
    const reason = interaction.options.getString('reden') ?? 'Geen reden opgegeven';

    if (!member) return interaction.reply({ content: 'Die gebruiker zit niet in deze server.', flags: MessageFlags.Ephemeral });
    const error = checkHierarchy(interaction, member);
    if (error) return interaction.reply({ content: `❌ ${error}`, flags: MessageFlags.Ephemeral });

    await member.send(`Je bent gekickt uit **${interaction.guild.name}**. Reden: ${reason}`).catch(() => null);
    await member.kick(`${interaction.user.tag}: ${reason}`);

    await interaction.reply(`👢 **${member.user.tag}** is gekickt. Reden: ${reason}`);
    await logAction(interaction.guild, { action: 'Kick', target: member.user, moderator: interaction.user, reason });
  },
};
