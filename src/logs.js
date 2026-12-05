const path = require('node:path');
const { AttachmentBuilder } = require('discord.js');

// ============================================================
//  Log-kanalen en een helper om een log-embed te sturen
// ============================================================
const LOG_CHANNELS = {
  roles: '1576232148086685846', // rollen aangepast
  tickets: '1576232182496895067', // tickets geopend/gesloten + transcripts
  joinLeave: '1576232229376622723', // joins en leaves
  moderation: '1576232262482272366', // timeouts en bans
  channels: '1578914501179220159', // kanalen aangemaakt/aangepast/verwijderd, machtigingen
};

const BANNER_FILE = 'motion-visuals-banner.png';
const BANNER_PATH = path.join(__dirname, '..', 'assets', BANNER_FILE);

/**
 * Stuurt een embed naar een log-kanaal, met de serverbanner eronder.
 * @param {import('discord.js').Client} client
 * @param {keyof LOG_CHANNELS} kind
 * @param {import('discord.js').EmbedBuilder} embed
 * @param {{ content?: string, roles?: string[], files?: AttachmentBuilder[], components?: object[], at?: number, missed?: string }} [extra]
 *   at: tijdstip waarop het echt gebeurde; missed: uitleg als het gebeurde terwijl de bot offline was
 */
async function sendLog(client, kind, embed, extra = {}) {
  try {
    const channel = await client.channels.fetch(LOG_CHANNELS[kind]);
    embed.setImage(`attachment://${BANNER_FILE}`).setTimestamp(extra.at ?? Date.now());
    if (extra.missed) embed.addFields({ name: '📴 Gemist', value: extra.missed });
    await channel.send({
      content: extra.content,
      embeds: [embed],
      files: [new AttachmentBuilder(BANNER_PATH, { name: BANNER_FILE }), ...(extra.files ?? [])],
      components: extra.components ?? [],
      allowedMentions: { parse: [], roles: extra.roles ?? [] },
    });
  } catch (e) {
    console.warn(`[logs] Kon ${kind}-log niet sturen:`, e.message);
  }
}

// Rollen als tekst: "@Rol1, @Rol2" (of "Geen")
const roleList = (ids) => (ids.length ? ids.map((id) => `<@&${id}>`).join(', ').slice(0, 1024) : 'Geen');

module.exports = { LOG_CHANNELS, sendLog, roleList };
