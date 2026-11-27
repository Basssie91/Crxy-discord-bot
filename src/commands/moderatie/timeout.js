const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { logAction, checkHierarchy } = require('../../utils');

const DURATIONS = {
  '60s': ['60 seconden', 60e3],
  '5m': ['5 minuten', 5 * 60e3],
  '10m': ['10 minuten', 10 * 60e3],
  '1h': ['1 uur', 60 * 60e3],
  '1d': ['1 dag', 24 * 60 * 60e3],
  '1w': ['1 week', 7 * 24 * 60 * 60e3],
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Geef een lid een time-out (of hef hem op)')
    .addUserOption((o) => o.setName('gebruiker').setDescription('Wie?').setRequired(true))
    .addStringOption((o) =>
      o
        .setName('duur')
        .setDescription('Hoe lang?')
        .setRequired(true)
        .addChoices(
          ...Object.entries(DURATIONS).map(([value, [name]]) => ({ name, value })),
          { name: 'Opheffen', value: 'off' },
        ),
    )
    .addStringOption((o) => o.setName('reden').setDescription('Waarom?'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
  async execute(interaction) {
    const member = interaction.options.getMember('gebruiker');
    const choice = interaction.options.getString('duur');
    const reason = interaction.options.getString('reden') ?? 'Geen reden opgegeven';

    if (!member) return interaction.reply({ content: 'Die gebruiker zit niet in deze server.', flags: MessageFlags.Ephemeral });
    const error = checkHierarchy(interaction, member);
    if (error) return interaction.reply({ content: `❌ ${error}`, flags: MessageFlags.Ephemeral });

    if (choice === 'off') {
      await member.timeout(null, `${interaction.user.tag}: ${reason}`);
      await interaction.reply(`✅ Time-out van **${member.user.tag}** is opgeheven.`);
      return logAction(interaction.guild, { action: 'Time-out opgeheven', target: member.user, moderator: interaction.user, reason });
    }

    const [label, ms] = DURATIONS[choice];
    await member.timeout(ms, `${interaction.user.tag}: ${reason}`);
    await interaction.reply(`🔇 **${member.user.tag}** heeft een time-out van ${label}. Reden: ${reason}`);
    await logAction(interaction.guild, { action: 'Time-out', target: member.user, moderator: interaction.user, reason, extra: `Duur: ${label}` });
  },
};
