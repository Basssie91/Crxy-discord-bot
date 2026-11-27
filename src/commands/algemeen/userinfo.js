const { SlashCommandBuilder, EmbedBuilder, time } = require('discord.js');
const config = require('../../config');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription('Informatie over een gebruiker')
    .addUserOption((o) => o.setName('gebruiker').setDescription('Wie? (standaard: jijzelf)')),
  async execute(interaction) {
    const user = interaction.options.getUser('gebruiker') ?? interaction.user;
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);

    const embed = new EmbedBuilder()
      .setColor(member?.displayColor || config.color)
      .setTitle(user.tag)
      .setThumbnail(user.displayAvatarURL({ size: 256 }))
      .addFields({ name: 'Account aangemaakt', value: time(user.createdAt, 'R'), inline: true })
      .setFooter({ text: `ID: ${user.id}` });

    if (member) {
      const roles = member.roles.cache
        .filter((r) => r.id !== interaction.guild.id)
        .sort((a, b) => b.position - a.position)
        .map((r) => `${r}`);
      embed.addFields(
        { name: 'Lid sinds', value: time(member.joinedAt, 'R'), inline: true },
        { name: `Rollen (${roles.length})`, value: roles.slice(0, 15).join(' ') || 'Geen' },
      );
    }

    await interaction.reply({ embeds: [embed] });
  },
};
