const { Events, EmbedBuilder } = require('discord.js');
const config = require('../config');

module.exports = {
  name: Events.GuildMemberAdd,
  async execute(member) {
    if (!config.welcomeChannelId) return;
    const channel = await member.guild.channels.fetch(config.welcomeChannelId).catch(() => null);
    if (!channel?.isTextBased()) return;

    const embed = new EmbedBuilder()
      .setColor(config.color)
      .setTitle(`Welkom bij ${member.guild.name}! 👋`)
      .setDescription(`Hey ${member}, leuk dat je er bent! Je bent lid nummer **${member.guild.memberCount}**.`)
      .setThumbnail(member.user.displayAvatarURL())
      .setTimestamp();

    await channel.send({ content: `${member}`, embeds: [embed] }).catch(console.error);
  },
};
