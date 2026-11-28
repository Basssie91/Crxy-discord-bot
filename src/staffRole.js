const { Events } = require('discord.js');

// ============================================================
//  Iedereen met een van deze rollen krijgt automatisch de staff-rol
// ============================================================
const STAFF_ROLE_ID = '1506925197880590408';
const SOURCE_ROLE_IDS = ['1508113881158123623', '1519379761737109686', '1569373066260381747'];

const hasSource = (member) => SOURCE_ROLE_IDS.some((id) => member.roles.cache.has(id));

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

async function removeStaff(member) {
  try {
    await member.roles.remove(STAFF_ROLE_ID, 'Heeft geen rol meer die bij staff hoort');
    console.log(`[staffrol] ${member.user.tag} is de staff-rol kwijt (geen staff-rollen meer)`);
  } catch (e) {
    console.warn(`[staffrol] Kon de staff-rol niet weghalen bij ${member.user.tag}: ${e.message}`);
  }
}

// Bij het opstarten: alle leden controleren (staff-rol geven én weghalen)
async function checkAll(client) {
  for (const guild of client.guilds.cache.values()) {
    if (!guild.roles.cache.has(STAFF_ROLE_ID)) continue;
    const members = await guild.members.fetch();
    const missing = members.filter(needsStaff);
    const extra = members.filter((m) => !m.user.bot && m.roles.cache.has(STAFF_ROLE_ID) && !hasSource(m));
    for (const member of missing.values()) await giveStaff(member);
    for (const member of extra.values()) await removeStaff(member);
    console.log(`[staffrol] ${guild.name}: ${missing.size} kregen de staff-rol, ${extra.size} raakten hem kwijt`);
  }
}

module.exports = (client) => {
  client.once(Events.ClientReady, () => {
    checkAll(client).catch((e) => console.warn('[staffrol] Controle bij opstarten mislukt:', e.message));
  });
  client.on(Events.GuildMemberUpdate, (oldMember, newMember) => {
    // Krijgt iemand een van de rollen: meteen de staff-rol erbij
    if (needsStaff(newMember)) return giveStaff(newMember);
    // Heeft iemand de staff-rol maar geen van die rollen (meer): staff-rol weghalen
    if (!newMember.user.bot && newMember.roles.cache.has(STAFF_ROLE_ID) && !hasSource(newMember)) removeStaff(newMember);
  });
};
