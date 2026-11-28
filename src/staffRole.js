const { Events } = require('discord.js');

// ============================================================
//  Iedereen met een van deze rollen krijgt automatisch de staff-rol
// ============================================================
const STAFF_ROLE_ID = '1506925197880590408';
const SOURCE_ROLE_IDS = ['1508113881158123623', '1519379761737109686', '1569373066260381747'];

const needsStaff = (member) => !member.user.bot
  && !member.roles.cache.has(STAFF_ROLE_ID)
  && SOURCE_ROLE_IDS.some((id) => member.roles.cache.has(id));

async function giveStaff(member) {
  try {
    await member.roles.add(STAFF_ROLE_ID, 'Heeft een rol die bij staff hoort');
    console.log(`[staffrol] ${member.user.tag} kreeg de staff-rol`);
  } catch (e) {
    console.warn(`[staffrol] Kon ${member.user.tag} de staff-rol niet geven: ${e.message}`);
  }
}

// Bij het opstarten: alle leden controleren
async function checkAll(client) {
  for (const guild of client.guilds.cache.values()) {
    if (!guild.roles.cache.has(STAFF_ROLE_ID)) continue;
    const members = await guild.members.fetch();
    const missing = members.filter(needsStaff);
    for (const member of missing.values()) await giveStaff(member);
    console.log(`[staffrol] ${guild.name}: ${missing.size} lid/leden kregen de staff-rol erbij`);
  }
}

module.exports = (client) => {
  client.once(Events.ClientReady, () => {
    checkAll(client).catch((e) => console.warn('[staffrol] Controle bij opstarten mislukt:', e.message));
  });
  // Krijgt iemand later een van de rollen: meteen de staff-rol erbij
  client.on(Events.GuildMemberUpdate, (oldMember, newMember) => {
    if (needsStaff(newMember)) giveStaff(newMember);
  });
};
