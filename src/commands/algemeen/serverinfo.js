const { SlashCommandBuilder, EmbedBuilder, time } = require('discord.js');
const config = require('../../config');

module.exports = {
  data: new SlashCommandBuilder().setName('serverinfo').setDescription('Informatie over deze server'),
  async execute(interaction) {
    const { guild } = interaction;
    const owner = await guild.fetchOwner();

    const embed = new EmbedBuilder()
      .setColor(config.color)
      .setTitle(guild.name)
      .setThumbnail(guild.iconURL())
      .addFields(
        { name: 'Eigenaar', value: `${owner.user}`, inline: true },
        { name: 'Leden', value: `${guild.memberCount}`, inline: true },
        { name: 'Boosts', value: `${guild.premiumSubscriptionCount ?? 0}`, inline: true },
        { name: 'Kanalen', value: `${guild.channels.cache.size}`, inline: true },
        { name: 'Rollen', value: `${guild.roles.cache.size}`, inline: true },
        { name: 'Aangemaakt', value: time(guild.createdAt, 'R'), inline: true },
      )
      .setFooter({ text: `ID: ${guild.id}` });

    await interaction.reply({ embeds: [embed] });
  },
};
