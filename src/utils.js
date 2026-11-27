const { EmbedBuilder } = require('discord.js');
const config = require('./config');

/** Stuurt een moderatie-log naar LOG_CHANNEL_ID (als die is ingesteld). */
async function logAction(guild, { action, target, moderator, reason, extra }) {
  if (!config.logChannelId) return;
  const channel = await guild.channels.fetch(config.logChannelId).catch(() => null);
  if (!channel?.isTextBased()) return;

  const embed = new EmbedBuilder()
    .setColor(0xef4444)
    .setTitle(`🔨 ${action}`)
    .addFields(
      { name: 'Gebruiker', value: `${target} (${target.id})`, inline: true },
      { name: 'Moderator', value: `${moderator}`, inline: true },
      { name: 'Reden', value: reason || 'Geen reden opgegeven' },
    )
    .setTimestamp();
  if (extra) embed.addFields({ name: 'Details', value: extra });

  await channel.send({ embeds: [embed] }).catch(() => null);
}

/**
 * Controleert of de moderator en de bot de doelgebruiker mogen aanpakken.
 * Geeft een foutmelding terug, of null als alles in orde is.
 */
function checkHierarchy(interaction, member) {
  if (!member) return null; // gebruiker zit niet (meer) in de server
  if (member.id === interaction.user.id) return 'Je kunt deze actie niet op jezelf uitvoeren.';
  if (member.id === interaction.guild.ownerId) return 'Je kunt de eigenaar van de server niet aanpakken.';
  if (member.id === interaction.client.user.id) return 'Ik ga mezelf niet aanpakken 😅';

  const isOwner = interaction.user.id === interaction.guild.ownerId;
  if (!isOwner && member.roles.highest.position >= interaction.member.roles.highest.position) {
    return 'Deze gebruiker heeft een gelijke of hogere rol dan jij.';
  }
  const me = interaction.guild.members.me;
  if (member.roles.highest.position >= me.roles.highest.position) {
    return 'Mijn rol staat niet hoog genoeg. Zet de bot-rol hoger in de rollenlijst.';
  }
  return null;
}

module.exports = { logAction, checkHierarchy };
