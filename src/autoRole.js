const { Events } = require('discord.js');

// ============================================================
//  Automatische rol: iedereen die joint krijgt deze rol
//  Bij het opstarten krijgt iedereen die hem nog mist hem alsnog (bijv. gejoind terwijl de bot offline was)
// ============================================================
const JOIN_ROLE_ID = '1483927192432803932';

async function give(member) {
  if (member.user.bot || member.roles.cache.has(JOIN_ROLE_ID)) return false;
  try {
    await member.roles.add(JOIN_ROLE_ID, 'Automatische rol bij joinen');
    return true;
  } catch (e) {
    console.warn(`[autorol] Kon ${member.user.tag} de rol niet geven: ${e.message}`);
    return false;
  }
}

async function checkAll(client) {
  for (const guild of client.guilds.cache.values()) {
    if (!guild.roles.cache.has(JOIN_ROLE_ID)) continue;
    const members = await guild.members.fetch();
    let given = 0;
    for (const member of members.values()) if (await give(member)) given++;
    console.log(`[autorol] ${guild.name}: ${given} leden kregen de rol alsnog`);
  }
}

module.exports = (client) => {
  client.once(Events.ClientReady, () => {
    checkAll(client).catch((e) => console.warn('[autorol] Controle bij opstarten mislukt:', e.message));
  });
  client.on(Events.GuildMemberAdd, async (member) => {
    if (await give(member)) console.log(`[autorol] ${member.user.tag} kreeg de rol`);
  });
};
