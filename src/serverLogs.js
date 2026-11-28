const { Events, AuditLogEvent } = require('discord.js');
const { EmbedBuilder } = require('./embed');
const { sendLog, roleList } = require('./logs');

// ============================================================
//  Logs: rollen, joins/leaves, timeouts en bans
// ============================================================
const STAFF_ROLE_ID = '1506925197880590408';
const STAFF_LEAVE_PING = '1508113881158123623'; // wordt getagd als iemand met de staff-rol vertrekt

const ts = (ms, style = 'f') => `<t:${Math.floor(ms / 1000)}:${style}>`;
const who = (user, id) => (user ? `${user} (${user.tag})` : `<@${id}>`);

// "1 dag 2 uur 5 min"
function formatDuration(ms) {
  const parts = [];
  const units = [['dag', 'dagen', 86400e3], ['uur', 'uur', 3600e3], ['min', 'min', 60e3], ['sec', 'sec', 1e3]];
  for (const [one, many, size] of units) {
    const n = Math.floor(ms / size);
    if (n) { parts.push(`${n} ${n === 1 ? one : many}`); ms -= n * size; }
  }
  return parts.slice(0, 3).join(' ') || '0 sec';
}

// ---------- Audit-log: wie deed wat ----------
async function onAuditLog(entry, guild) {
  const { client } = guild;
  const executor = entry.executorId ? await client.users.fetch(entry.executorId).catch(() => null) : null;
  const target = entry.targetId ? await client.users.fetch(entry.targetId).catch(() => null) : null;
  const reason = entry.reason || 'Geen reden opgegeven';

  switch (entry.action) {
    // Rollen aangepast
    case AuditLogEvent.MemberRoleUpdate: {
      const added = entry.changes.filter((c) => c.key === '$add').flatMap((c) => c.new ?? []).map((r) => r.id);
      const removed = entry.changes.filter((c) => c.key === '$remove').flatMap((c) => c.new ?? []).map((r) => r.id);
      if (!added.length && !removed.length) return;
      const embed = new EmbedBuilder()
        // groen = rol erbij, rood = rol eraf, blauw = allebei tegelijk
        .setColor(added.length && removed.length ? '#5865F2' : added.length ? '#57F287' : '#ED4245')
        .setTitle('🎭  Rollen aangepast')
        .addFields(
          { name: '👤 Aan', value: who(target, entry.targetId), inline: true },
          { name: '🛠️ Door', value: who(executor, entry.executorId), inline: true },
        );
      if (added.length) embed.addFields({ name: '➕ Toegevoegd', value: roleList(added) });
      if (removed.length) embed.addFields({ name: '➖ Verwijderd', value: roleList(removed) });
      if (entry.reason) embed.addFields({ name: '📝 Reden', value: entry.reason.slice(0, 1024) });
      if (target) embed.setThumbnail(target.displayAvatarURL({ size: 128 }));
      return sendLog(client, 'roles', embed);
    }

    // Timeout gegeven of opgeheven
    case AuditLogEvent.MemberUpdate: {
      const change = entry.changes.find((c) => c.key === 'communication_disabled_until');
      if (!change) return;
      const until = change.new ? new Date(change.new).getTime() : null;
      const embed = new EmbedBuilder().addFields(
        { name: '👤 Lid', value: who(target, entry.targetId), inline: true },
        { name: '🛠️ Door', value: who(executor, entry.executorId), inline: true },
      );
      if (until && until > Date.now()) {
        embed.setColor('#E67E22').setTitle('⏳  Timeout gegeven').addFields( // oranje
          { name: '⏱️ Duur', value: formatDuration(until - entry.createdTimestamp), inline: true },
          { name: '🔓 Eindigt', value: `${ts(until)} (${ts(until, 'R')})`, inline: true },
          { name: '📝 Reden', value: reason.slice(0, 1024) },
        );
      } else {
        embed.setColor('#57F287').setTitle('✅  Timeout opgeheven')
          .addFields({ name: '📝 Reden', value: reason.slice(0, 1024) });
      }
      if (target) embed.setThumbnail(target.displayAvatarURL({ size: 128 }));
      embed.setFooter({ text: `Gebruikers-ID: ${entry.targetId}` });
      return sendLog(client, 'moderation', embed);
    }

    // Ban
    case AuditLogEvent.MemberBanAdd:
    case AuditLogEvent.MemberBanRemove: {
      const ban = entry.action === AuditLogEvent.MemberBanAdd;
      const embed = new EmbedBuilder()
        .setColor(ban ? '#ED4245' : '#57F287')
        .setTitle(ban ? '🔨  Lid verbannen' : '✅  Ban opgeheven')
        .addFields(
          { name: '👤 Lid', value: who(target, entry.targetId), inline: true },
          { name: '🛠️ Door', value: who(executor, entry.executorId), inline: true },
          { name: '⏱️ Duur', value: ban ? 'Permanent (tot een unban)' : '-', inline: true },
          { name: '📝 Reden', value: reason.slice(0, 1024) },
        )
        .setFooter({ text: `Gebruikers-ID: ${entry.targetId}` });
      if (target) {
        embed.setThumbnail(target.displayAvatarURL({ size: 128 }))
          .addFields({ name: '📅 Account aangemaakt', value: ts(target.createdTimestamp, 'R'), inline: true });
      }
      return sendLog(client, 'moderation', embed);
    }
    default:
  }
}

// ---------- Join ----------
async function onJoin(member) {
  const { user } = member;
  await sendLog(member.client, 'joinLeave', new EmbedBuilder()
    .setColor('#57F287')
    .setTitle('📥  Lid gejoind')
    .setThumbnail(user.displayAvatarURL({ size: 128 }))
    .addFields(
      { name: '👤 Lid', value: `${user} (${user.tag})`, inline: true },
      { name: '📅 Account aangemaakt', value: `${ts(user.createdTimestamp)} (${ts(user.createdTimestamp, 'R')})`, inline: true },
      { name: '👥 Aantal leden', value: `${member.guild.memberCount}`, inline: true },
    )
    .setFooter({ text: `Gebruikers-ID: ${user.id}` }));
}

// ---------- Leave ----------
async function onLeave(member) {
  const { user } = member;
  const roleIds = member.partial ? null : member.roles.cache
    .filter((r) => r.id !== member.guild.id)
    .sort((a, b) => b.position - a.position)
    .map((r) => r.id);
  const wasStaff = roleIds?.includes(STAFF_ROLE_ID);

  const embed = new EmbedBuilder()
    .setColor('#ED4245') // rood
    .setTitle(wasStaff ? '📤  Staff-lid vertrokken' : '📤  Lid vertrokken')
    .setThumbnail(user.displayAvatarURL({ size: 128 }))
    .addFields(
      { name: '👤 Lid', value: `${user} (${user.tag})`, inline: true },
      { name: '📅 Lid sinds', value: member.joinedTimestamp ? `${ts(member.joinedTimestamp)} (${ts(member.joinedTimestamp, 'R')})` : 'Onbekend', inline: true },
      { name: '👥 Aantal leden', value: `${member.guild.memberCount}`, inline: true },
      { name: `🎭 Rollen${roleIds ? ` (${roleIds.length})` : ''}`, value: roleIds ? roleList(roleIds) : 'Onbekend' },
    )
    .setFooter({ text: `Gebruikers-ID: ${user.id}` });

  await sendLog(member.client, 'joinLeave', embed, wasStaff
    ? { content: `<@&${STAFF_LEAVE_PING}> een staff-lid heeft de server verlaten!`, roles: [STAFF_LEAVE_PING] }
    : {});
}

module.exports = (client) => {
  client.on(Events.GuildAuditLogEntryCreate, (entry, guild) => onAuditLog(entry, guild).catch((e) => console.warn('[logs]', e.message)));
  client.on(Events.GuildMemberAdd, (m) => onJoin(m).catch((e) => console.warn('[logs]', e.message)));
  client.on(Events.GuildMemberRemove, (m) => onLeave(m).catch((e) => console.warn('[logs]', e.message)));
};
module.exports.formatDuration = formatDuration;
