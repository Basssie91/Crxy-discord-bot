const fs = require('node:fs');
const path = require('node:path');
const { Events, AuditLogEvent, ChannelType, PermissionsBitField } = require('discord.js');
const { EmbedBuilder } = require('./embed');
const { sendLog, roleList } = require('./logs');

// ============================================================
//  Logs: rollen, joins/leaves, timeouts en bans
//  Was de bot offline? Dan worden de gemiste meldingen bij het opstarten alsnog gestuurd.
// ============================================================
const STAFF_ROLE_ID = '1506925197880590408';
const STAFF_LEAVE_PING = '1508113881158123623'; // wordt getagd als iemand met de staff-rol vertrekt
const TICKET_CATEGORY_ID = '1575962262860992582'; // kanalen hierin zijn tickets en worden niet gelogd
const DATA_FILE = path.join(__dirname, '..', 'data', 'serverlogs.json');
const MAX_CATCHUP_PAGES = 10; // max. 10 x 100 audit-log-items inhalen

const ts = (ms, style = 'f') => `<t:${Math.floor(ms / 1000)}:${style}>`;
const who = (user, id) => (user ? `${user} (${user.tag})` : `<@${id}>`);
const newer = (a, b) => !b || BigInt(a) > BigInt(b); // is snowflake a nieuwer dan b?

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

// ---------- Opslag: laatst verwerkte audit-log-item en de ledenlijst ----------
// { [guildId]: { lastAudit, members: { [userId]: { j: joinedAt, r: [rolIds] } } } }
let store;
try { store = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { store = {}; }
let saveTimer = null;
function writeNow() {
  clearTimeout(saveTimer);
  saveTimer = null;
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(store));
  } catch (e) { console.warn('[logs] Kon opslag niet bewaren:', e.message); }
}
function save() {
  if (!saveTimer) saveTimer = setTimeout(writeNow, 3000);
}
process.on('exit', () => { if (saveTimer) writeNow(); }); // niks kwijtraken bij afsluiten
const guildStore = (id) => (store[id] ??= { lastAudit: null, members: null });

const memberRoles = (member) => member.roles.cache
  .filter((r) => r.id !== member.guild.id)
  .sort((a, b) => b.position - a.position)
  .map((r) => r.id);

function remember(member) {
  const g = guildStore(member.guild.id);
  if (!g.members || member.user.bot) return;
  g.members[member.id] = { j: member.joinedTimestamp ?? null, r: memberRoles(member) };
  save();
}
function forget(guildId, userId) {
  const g = guildStore(guildId);
  if (g.members?.[userId]) { delete g.members[userId]; save(); }
}


// ---------- Kanaal-logs ----------
const CHANNEL_ACTIONS = new Set([
  AuditLogEvent.ChannelCreate, AuditLogEvent.ChannelUpdate, AuditLogEvent.ChannelDelete,
  AuditLogEvent.ChannelOverwriteCreate, AuditLogEvent.ChannelOverwriteUpdate, AuditLogEvent.ChannelOverwriteDelete,
]);
const changeOf = (entry, key) => entry.changes.find((c) => c.key === key);
const typeName = (t) => ({
  [ChannelType.GuildText]: 'Tekstkanaal', [ChannelType.GuildVoice]: 'Spraakkanaal', [ChannelType.GuildCategory]: 'Categorie',
  [ChannelType.GuildAnnouncement]: 'Aankondigingen', [ChannelType.GuildStageVoice]: 'Stagekanaal',
  [ChannelType.GuildForum]: 'Forum', [ChannelType.GuildMedia]: 'Media',
}[t] ?? 'Kanaal');
const permList = (bits) => {
  const arr = new PermissionsBitField(BigInt(bits ?? 0)).toArray();
  return arr.length ? arr.map((p) => `\`${p}\``).join(', ').slice(0, 1024) : 'Geen';
};

// Is dit een ticketkanaal? (zit in de ticketcategorie, of zat daar toen het verwijderd werd)
function isTicketChannel(entry, guild) {
  const parent = changeOf(entry, 'parent_id');
  const parentId = parent?.old ?? parent?.new ?? guild.channels.cache.get(entry.targetId)?.parentId;
  return parentId === TICKET_CATEGORY_ID || entry.targetId === TICKET_CATEGORY_ID;
}

async function onChannelAudit(entry, guild, executor, extra) {
  if (isTicketChannel(entry, guild)) return;
  const { client } = guild;
  const live = guild.channels.cache.get(entry.targetId);
  const nameCh = changeOf(entry, 'name');
  const name = live?.name ?? nameCh?.new ?? nameCh?.old ?? 'onbekend';
  const channelText = live ? `${live} (\`${live.name}\`)` : `\`${name}\``;
  const embed = new EmbedBuilder().setFooter({ text: `Kanaal-ID: ${entry.targetId}` });
  const door = { name: '🛠️ Door', value: who(executor, entry.executorId), inline: true };

  switch (entry.action) {
    case AuditLogEvent.ChannelCreate: {
      const type = changeOf(entry, 'type')?.new;
      embed.setColor('#57F287').setTitle('📁  Kanaal aangemaakt')
        .addFields({ name: '📌 Kanaal', value: channelText, inline: true }, door);
      if (type !== undefined) embed.addFields({ name: '🧩 Type', value: typeName(type), inline: true });
      break;
    }
    case AuditLogEvent.ChannelDelete: {
      const type = changeOf(entry, 'type')?.old;
      embed.setColor('#ED4245').setTitle('🗑️  Kanaal verwijderd')
        .addFields({ name: '📌 Kanaal', value: `\`${name}\``, inline: true }, door);
      if (type !== undefined) embed.addFields({ name: '🧩 Type', value: typeName(type), inline: true });
      break;
    }
    case AuditLogEvent.ChannelUpdate: {
      const labels = {
        name: 'Naam', topic: 'Onderwerp', nsfw: 'Leeftijdsbeperking', rate_limit_per_user: 'Slowmode (sec)',
        bitrate: 'Bitrate', user_limit: 'Gebruikerslimiet', parent_id: 'Categorie', type: 'Type',
      };
      const fields = entry.changes.filter((c) => labels[c.key]).map((c) => {
        const fmt = (v) => {
          if (v === undefined || v === null || v === '') return '-';
          if (c.key === 'parent_id') return `<#${v}>`;
          return `${v}`.slice(0, 300);
        };
        return { name: `✏️ ${labels[c.key]}`, value: `${fmt(c.old)} ➜ ${fmt(c.new)}` };
      });
      if (!fields.length) return; // alleen positie e.d.: negeren
      embed.setColor('#5865F2').setTitle('🔧  Kanaal aangepast')
        .addFields({ name: '📌 Kanaal', value: channelText, inline: true }, door, ...fields);
      break;
    }
    default: {
      // Machtigingen (overwrites): entry.extra is de rol of het lid
      const ex = entry.extra;
      const isRole = ex?.type === 0 || ex?.constructor?.name === 'Role' || ex?.permissions !== undefined;
      const subject = ex?.id ? (isRole ? `<@&${ex.id}>` : `<@${ex.id}>`) : 'Onbekend';
      const title = {
        [AuditLogEvent.ChannelOverwriteCreate]: '🔐  Machtiging toegevoegd',
        [AuditLogEvent.ChannelOverwriteUpdate]: '🔐  Machtiging aangepast',
        [AuditLogEvent.ChannelOverwriteDelete]: '🔐  Machtiging verwijderd',
      }[entry.action];
      embed.setColor(entry.action === AuditLogEvent.ChannelOverwriteDelete ? '#ED4245' : '#E67E22').setTitle(title)
        .addFields({ name: '📌 Kanaal', value: channelText, inline: true }, { name: '👤 Voor', value: subject, inline: true }, door);
      const allow = changeOf(entry, 'allow');
      const deny = changeOf(entry, 'deny');
      const was = (c) => c?.old;
      if (allow) {
        const before = BigInt(was(allow) ?? 0); const after = BigInt(allow.new ?? 0);
        const added = after & ~before; const removed = before & ~after;
        if (added) embed.addFields({ name: '✅ Nu toegestaan', value: permList(added) });
        if (removed) embed.addFields({ name: '↩️ Niet meer toegestaan', value: permList(removed) });
      }
      if (deny) {
        const before = BigInt(was(deny) ?? 0); const after = BigInt(deny.new ?? 0);
        const added = after & ~before; const removed = before & ~after;
        if (added) embed.addFields({ name: '⛔ Nu geweigerd', value: permList(added) });
        if (removed) embed.addFields({ name: '↩️ Niet meer geweigerd', value: permList(removed) });
      }
    }
  }
  if (entry.reason) embed.addFields({ name: '📝 Reden', value: entry.reason.slice(0, 1024) });
  return sendLog(client, 'channels', embed, extra);
}

// ---------- Audit-log: wie deed wat ----------
const handledAudit = new Set(); // voorkomt dubbele meldingen tijdens het inhalen

async function onAuditLog(entry, guild, missed = false) {
  if (handledAudit.has(entry.id)) return;
  if (handledAudit.size > 1000) handledAudit.clear();
  handledAudit.add(entry.id);
  const g = guildStore(guild.id);
  if (newer(entry.id, g.lastAudit)) { g.lastAudit = entry.id; save(); }

  const { client } = guild;
  const executor = entry.executorId ? await client.users.fetch(entry.executorId).catch(() => null) : null;
  const target = entry.targetId ? await client.users.fetch(entry.targetId).catch(() => null) : null;
  const reason = entry.reason || 'Geen reden opgegeven';
  const extra = missed
    ? { at: entry.createdTimestamp, missed: `Gebeurd ${ts(entry.createdTimestamp)} terwijl de bot offline was` }
    : {};

  if (CHANNEL_ACTIONS.has(entry.action)) return onChannelAudit(entry, guild, executor, extra);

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
      return sendLog(client, 'roles', embed, extra);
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
      // Vergelijken met het moment van de actie, zodat een gemiste (al afgelopen) timeout goed wordt gelogd
      if (until && until > entry.createdTimestamp) {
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
      return sendLog(client, 'moderation', embed, extra);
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
      return sendLog(client, 'moderation', embed, extra);
    }
    default:
  }
}

// Gemiste audit-log-items (sinds het laatst verwerkte) ophalen en alsnog loggen
async function catchUpAudit(guild) {
  const g = guildStore(guild.id);
  if (!g.lastAudit) {
    // Eerste keer: alleen onthouden waar we zijn, niet de hele geschiedenis sturen
    const latest = await guild.fetchAuditLogs({ limit: 1 });
    const first = latest.entries.first();
    g.lastAudit = first?.id ?? '0';
    save();
    return 0;
  }
  const missed = [];
  let after = g.lastAudit;
  for (let page = 0; page < MAX_CATCHUP_PAGES; page++) {
    const logs = await guild.fetchAuditLogs({ limit: 100, after });
    const entries = [...logs.entries.values()].filter((e) => newer(e.id, after));
    if (!entries.length) break;
    missed.push(...entries);
    after = entries.reduce((max, e) => (newer(e.id, max) ? e.id : max), after);
    if (entries.length < 100) break;
  }
  missed.sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
  for (const entry of missed) await onAuditLog(entry, guild, true).catch((e) => console.warn('[logs]', e.message));
  return missed.length;
}

// ---------- Join ----------
async function logJoin(member, missed = false) {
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
    .setFooter({ text: `Gebruikers-ID: ${user.id}` }), missed && member.joinedTimestamp
    ? { at: member.joinedTimestamp, missed: `Gejoind ${ts(member.joinedTimestamp)} terwijl de bot offline was` }
    : {});
}

// ---------- Leave ----------
// roleIds: null = onbekend; missed: vertrokken terwijl de bot offline was
async function logLeave(guild, user, joinedAt, roleIds, missed = false) {
  const wasStaff = roleIds?.includes(STAFF_ROLE_ID);
  const embed = new EmbedBuilder()
    .setColor('#ED4245') // rood
    .setTitle(wasStaff ? '📤  Staff-lid vertrokken' : '📤  Lid vertrokken')
    .setThumbnail(user.displayAvatarURL({ size: 128 }))
    .addFields(
      { name: '👤 Lid', value: `${user} (${user.tag})`, inline: true },
      { name: '📅 Lid sinds', value: joinedAt ? `${ts(joinedAt)} (${ts(joinedAt, 'R')})` : 'Onbekend', inline: true },
      { name: '👥 Aantal leden', value: `${guild.memberCount}`, inline: true },
      { name: `🎭 Rollen${roleIds ? ` (${roleIds.length})` : ''}`, value: roleIds ? roleList(roleIds) : 'Onbekend' },
    )
    .setFooter({ text: `Gebruikers-ID: ${user.id}` });

  await sendLog(guild.client, 'joinLeave', embed, {
    ...(wasStaff ? { content: `<@&${STAFF_LEAVE_PING}> een staff-lid heeft de server verlaten!`, roles: [STAFF_LEAVE_PING] } : {}),
    ...(missed ? { missed: 'Vertrokken terwijl de bot offline was (precieze tijd onbekend)' } : {}),
  });
}

const touchedLive = new Set(); // leden die tijdens het inhalen live joinden/vertrokken

async function onJoin(member) {
  touchedLive.add(`${member.guild.id}:${member.id}`);
  remember(member);
  await logJoin(member);
}

async function onLeave(member) {
  touchedLive.add(`${member.guild.id}:${member.id}`);
  const saved = guildStore(member.guild.id).members?.[member.id];
  const roleIds = member.partial ? (saved?.r ?? null) : memberRoles(member);
  forget(member.guild.id, member.id);
  await logLeave(member.guild, member.user, member.joinedTimestamp ?? saved?.j, roleIds);
}

// Opgeslagen ledenlijst vergelijken met de huidige leden
async function catchUpMembers(guild) {
  const g = guildStore(guild.id);
  const before = g.members ? { ...g.members } : null;
  const members = (await guild.members.fetch()).filter((m) => !m.user.bot);

  // Nieuwe lijst opslaan (live wijzigingen van tijdens het ophalen blijven staan)
  const fresh = {};
  for (const m of members.values()) fresh[m.id] = { j: m.joinedTimestamp ?? null, r: memberRoles(m) };
  for (const key of touchedLive) {
    const [gid, id] = key.split(':');
    if (gid !== guild.id) continue;
    if (g.members?.[id]) fresh[id] = g.members[id];
    else delete fresh[id];
  }
  g.members = fresh;
  save();
  if (!before) return { joined: 0, left: 0 }; // eerste keer: alleen opslaan

  const skip = (id) => touchedLive.has(`${guild.id}:${id}`);
  const joined = members.filter((m) => !before[m.id] && !skip(m.id))
    .sort((a, b) => (a.joinedTimestamp ?? 0) - (b.joinedTimestamp ?? 0));
  const left = Object.entries(before).filter(([id]) => !members.has(id) && !skip(id));

  for (const m of joined.values()) await logJoin(m, true);
  for (const [id, data] of left) {
    const user = await guild.client.users.fetch(id).catch(() => null);
    if (user) await logLeave(guild, user, data.j, data.r, true);
  }
  return { joined: joined.size, left: left.length };
}

async function catchUp(client) {
  for (const guild of client.guilds.cache.values()) {
    try {
      const audit = await catchUpAudit(guild);
      const { joined, left } = await catchUpMembers(guild);
      console.log(`[logs] ${guild.name}: gemist tijdens offline: ${audit} audit-log-items, ${joined} joins, ${left} leaves`);
    } catch (e) {
      console.warn(`[logs] Inhalen mislukt in ${guild.name}:`, e.message);
    }
  }
  touchedLive.clear();
}

module.exports = (client) => {
  client.once(Events.ClientReady, () => catchUp(client));
  client.on(Events.GuildAuditLogEntryCreate, (entry, guild) => onAuditLog(entry, guild).catch((e) => console.warn('[logs]', e.message)));
  client.on(Events.GuildMemberAdd, (m) => onJoin(m).catch((e) => console.warn('[logs]', e.message)));
  client.on(Events.GuildMemberRemove, (m) => onLeave(m).catch((e) => console.warn('[logs]', e.message)));
  client.on(Events.GuildMemberUpdate, (_old, m) => remember(m)); // rollen up-to-date houden voor gemiste leaves
};
module.exports.formatDuration = formatDuration;
