const path = require('node:path');
const {
  Events, ChannelType, PermissionFlagsBits: P,  ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle, MessageFlags, AttachmentBuilder, StringSelectMenuBuilder,
  SlashCommandBuilder, ContainerBuilder, SectionBuilder, TextDisplayBuilder, ThumbnailBuilder,
  MediaGalleryBuilder, MediaGalleryItemBuilder,
} = require('discord.js');
const { EmbedBuilder } = require('./embed');
const { sendLog } = require('./logs');
const { buildTranscript } = require('./transcript');

// ============================================================
//  TICKET-INSTELLINGEN
// ============================================================
const STAFF_ROLE_ID = '1506925197880590408'; // deze rol ziet alle tickets
const PANEL_CHANNEL_ID = '1541367105092591697'; // hier staat het ticketpaneel
const CATEGORY_ID = '1575962262860992582'; // alle tickets komen in deze categorie
const COLOR = '#FFFFFF';
const BANNER_FILE = 'motion-visuals-banner.png';
const BANNER_PATH = path.join(__dirname, '..', 'assets', BANNER_FILE);

// Alle soorten tickets (de ID staat in het kanaal, dus niet zomaar veranderen)
const TYPES = [
  { id: 'vragen',         label: 'Vragen',          emoji: '❓', description: 'Heb je een vraag? Wij helpen je graag.' },
  { id: 'montage-crxy',   label: 'Montage Crxy.nl', emoji: '🎬', description: 'Een montage voor Crxy.nl aanvragen.', short: 'Crxy.nl' },
  { id: 'montage-jg',     label: 'Montage Jg_0455', emoji: '🎞️', description: 'Een montage voor Jg_0455 aanvragen.', short: 'Jg_0455' },
  { id: 'montage-jelmer', label: 'Montage Jelmer',  emoji: '🎥', description: 'Een montage voor Jelmer aanvragen.', short: 'Jelmer' },
  { id: 'thumbnail',      label: 'Thumbnail',       emoji: '🖼️', description: 'Een thumbnail laten maken.' },
  { id: 'partner',        label: 'Partner',         emoji: '🤝', description: 'Partner worden met jouw server? Vul het formulier in.' },
];
const MONTAGES = TYPES.filter((t) => t.id.startsWith('montage-'));
// Wat er in het ticketmenu staat (volgorde). "Montage" vraagt daarna voor wie.
const MENU = [
  TYPES[0],
  { id: 'montage', label: 'Montage', emoji: '🎬', description: 'Een montage aanvragen voor Crxy.nl, Jg_0455 of Jelmer.' },
  ...TYPES.filter((t) => ['thumbnail', 'partner'].includes(t.id)),
];
const typeById = (id) => TYPES.find((t) => t.id === id);

// ---------- Categorie ----------
async function getCategory(guild) {
  await guild.channels.fetch();
  const category = guild.channels.cache.get(CATEGORY_ID);
  if (category?.type !== ChannelType.GuildCategory) {
    throw new Error(`Ticketcategorie ${CATEGORY_ID} niet gevonden`);
  }
  return category;
}

// ---------- Paneel ----------
// Eén vak met alles erin: tekst, banner én het keuzemenu (kan niet met een gewone embed)
function panelContainer(guild) {
  const intro = new TextDisplayBuilder().setContent([
    `**${guild.name}**`,
    '## 🎫  SUPPORT TICKETS',
    'Wil je een montage of thumbnail aanvragen, heb je een vraag of wil je partner worden? Kies hieronder een onderwerp in het menu.',
    'Je krijgt een **privé kanaal** waar alleen jij en het team bij kunnen.',
  ].join('\n'));
  const container = new ContainerBuilder().setAccentColor(parseInt(COLOR.slice(1), 16));

  const icon = guild.iconURL({ size: 128 });
  if (icon) container.addSectionComponents(new SectionBuilder().addTextDisplayComponents(intro).setThumbnailAccessory(new ThumbnailBuilder().setURL(icon)));
  else container.addTextDisplayComponents(intro);

  return container
    .addTextDisplayComponents(new TextDisplayBuilder().setContent('**📌 Let op**\n• Eén ticket per onderwerp tegelijk\n• Wees duidelijk en geduldig\n• Misbruik = geen tickets meer'))
    .addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${BANNER_FILE}`)))
    .addActionRowComponents(new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('ticket_select')
        .setPlaceholder('🎫 Kies een onderwerp…')
        .addOptions(MENU.map((t) => ({ label: t.label, value: t.id, description: t.description, emoji: t.emoji }))),
    ))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${guild.name} • Support • Gemaakt door Basssie91`));
}

async function postPanel(channel) {
  const { guild } = channel;
  const payload = {
    components: [panelContainer(guild)],
    files: [new AttachmentBuilder(BANNER_PATH, { name: BANNER_FILE })],
    flags: MessageFlags.IsComponentsV2,
  };

  // Oud paneel van de bot in dit kanaal bijwerken in plaats van een tweede plaatsen
  const recent = await channel.messages.fetch({ limit: 50 });
  const old = recent.find((m) => m.author.id === guild.members.me.id && JSON.stringify(m.components).includes('"ticket_select"'));
  if (old?.flags.has(MessageFlags.IsComponentsV2)) {
    await old.edit({ ...payload, attachments: [] });
    return 'bijgewerkt';
  }
  // Nog het oude paneel (gewone embed): eerst het nieuwe plaatsen, dan het oude weghalen
  await channel.send(payload);
  if (old) await old.delete().catch((e) => console.warn('[tickets] Kon het oude paneel niet verwijderen:', e.message));
  return old ? 'vervangen' : 'geplaatst';
}

// ---------- Ticket openen ----------
async function openModal(interaction, type) {
  await interaction.showModal(new ModalBuilder()
    .setCustomId(`ticket_modal:${type.id}`)
    .setTitle(`${type.label} ticket`.slice(0, 45))
    .addComponents(new ActionRowBuilder().addComponents(
      new TextInputBuilder()
        .setCustomId('reden')
        .setLabel('Waar gaat je ticket over?')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Beschrijf zo duidelijk mogelijk wat je wilt of wat je vraag is...')
        .setMinLength(5)
        .setMaxLength(1000)
        .setRequired(true),
    )));
}

async function createTicket(interaction, type) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const { guild, user } = interaction;
  const reason = interaction.fields.getTextInputValue('reden');
  const category = await getCategory(guild);

  const tag = `ticket:${type.id}:${user.id}`;
  const existing = guild.channels.cache.find((c) => c.parentId === category.id && c.topic?.includes(tag));
  if (existing) return interaction.editReply(`Je hebt al een open **${type.label}** ticket: ${existing}`);

  const safeName = user.username.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20) || 'lid';
  const channel = await guild.channels.create({
    name: `${type.id}-${safeName}`,
    type: ChannelType.GuildText,
    parent: category.id,
    topic: `${type.emoji} ${type.label} ticket van ${user.tag} | ${tag}`,
    permissionOverwrites: [
      { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
      { id: guild.members.me.id, allow: [P.ViewChannel, P.SendMessages, P.ManageChannels, P.ReadMessageHistory, P.EmbedLinks, P.AttachFiles] },
      { id: user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks] },
      { id: STAFF_ROLE_ID, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks, P.ManageMessages] },
    ],
  });

  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setAuthor({ name: guild.name, iconURL: guild.iconURL({ size: 64 }) ?? undefined })
    .setTitle(`${type.emoji}  ${type.label} ticket`)
    .setDescription([
      `Hey ${user}, bedankt voor je ticket! 👋`,
      '',
      '**⏳ Wat kun je verwachten?**',
      'Het team helpt je zo snel mogelijk. Beschrijf je aanvraag zo duidelijk mogelijk, eventueel met voorbeelden of screenshots.',
    ].join('\n'))
    .addFields(
      { name: '👤 Van', value: `${user}`, inline: true },
      { name: '🕒 Geopend', value: `<t:${Math.floor(Date.now() / 1000)}:t>`, inline: true },
      { name: '📝 Onderwerp', value: reason.slice(0, 1024) },
    )
    .setThumbnail(user.displayAvatarURL({ size: 128 }))
    .setFooter({ text: '🙋 Oppakken (team) • ✅ Afgerond (team) • 🔒 Sluiten' });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket_claim').setLabel('Oppakken').setEmoji('🙋').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('ticket_done').setLabel('Afgerond').setEmoji('✅').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('ticket_close').setLabel('Sluiten').setEmoji('🔒').setStyle(ButtonStyle.Danger),
  );

  await channel.send({
    content: `${user} <@&${STAFF_ROLE_ID}>`,
    embeds: [embed],
    components: [row],
    allowedMentions: { users: [user.id], roles: [STAFF_ROLE_ID] },
  });
  await interaction.editReply(`✅ Je ticket is aangemaakt: ${channel}`);
  console.log(`[tickets] ${user.tag} opende een ${type.label} ticket`);

  await sendLog(interaction.client, 'tickets', new EmbedBuilder()
    .setColor('#010101') // zwart (#000000 ziet Discord als 'geen kleur')
    .setTitle('🎫  Ticket geopend')
    .addFields(
      { name: '🏷️ Soort', value: `${type.emoji} ${type.label}`, inline: true },
      { name: '👤 Geopend door', value: `${user} (${user.tag})`, inline: true },
      { name: '💬 Kanaal', value: `[#${channel.name}](${channel.url})`, inline: true },
      { name: '📝 Onderwerp', value: reason.slice(0, 1024) },
    )
    .setThumbnail(user.displayAvatarURL({ size: 128 })), {
    // Knop met de link naar het ticket
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel('Naar ticket').setEmoji('🎫').setStyle(ButtonStyle.Link).setURL(channel.url),
    )],
  });
}

// ---------- Helpers ----------
function ticketInfo(channel) {
  const m = channel?.topic?.match(/ticket:([a-z0-9-]+):(\d+)/);
  return m ? { type: typeById(m[1]), userId: m[2] } : null;
}
// Vaste namen voor bepaalde staff (anders de servernaam)
const STAFF_NAMES = {
  '1252606373653647401': 'Jelmer',
  '1129723940630171708': 'Crxy',
  '1324460712722174034': 'JG',
};
const staffName = (member) => STAFF_NAMES[member.id] ?? member.displayName;
const CLAIM_FIELD = '🙋 Opgepakt door';
const isTeam = (member) => member.roles.cache.has(STAFF_ROLE_ID) || member.permissions.has(P.Administrator);

// ---------- Knoppen in een ticket ----------
// Status-icoon voor de kanaalnaam: ⏳ = opgepakt, ✅ = afgerond.
// Let op: Discord staat maar 2 naamswijzigingen per 10 minuten per kanaal toe; daarna wacht de bot even.
function setStatusIcon(channel, icon, reason) {
  const base = channel.name.replace(/^(⏳|✅)+/u, '');
  const name = `${icon}${base}`.slice(0, 100);
  if (name !== channel.name) channel.setName(name, reason).catch(() => {});
}

// Knop in het ticketbericht aanpassen (uitzetten + nieuw label), op basis van de knop-ID
function updateButton(message, customId, label) {
  return message.components.map((r) => {
    const row = ActionRowBuilder.from(r);
    for (const btn of row.components) {
      if (btn.data.custom_id === customId) btn.setDisabled(true).setLabel(label.slice(0, 80));
    }
    return row;
  });
}

// Wie het ticket heeft, bewaren we in een veld van het ticketbericht
function setClaimer(embed, userId) {
  const fields = (embed.data.fields ?? []).filter((f) => f.name !== CLAIM_FIELD);
  fields.push({ name: CLAIM_FIELD, value: `<@${userId}>`, inline: true });
  return embed.setFields(fields);
}

async function transfer(interaction) {
  const reply = (content) => interaction.reply({ content, flags: MessageFlags.Ephemeral });
  const info = ticketInfo(interaction.channel);
  if (!info) return reply('❌ Dit commando werkt alleen in een ticket.');
  if (!isTeam(interaction.member)) return reply('❌ Alleen staff kan dit commando gebruiken.');

  const target = interaction.options.getMember('staff');
  if (!target || target.user.bot || !isTeam(target)) return reply('❌ Je kunt een ticket alleen aan een staff-lid overzetten.');
  if (target.id === interaction.user.id) return reply('❌ Je kunt het ticket niet naar jezelf overzetten.');

  // Het ticketbericht (het eerste bericht in het kanaal) zoeken
  const first = (await interaction.channel.messages.fetch({ after: '0', limit: 1 })).first();
  const claimed = first?.components.some((r) => r.components.some((b) => b.customId === 'ticket_claim' && b.disabled));
  const claimerId = first?.embeds[0]?.fields.find((f) => f.name === CLAIM_FIELD)?.value.match(/\d+/)?.[0];
  if (!first || !claimed) return reply('❌ Dit ticket is nog niet opgepakt. Gebruik eerst 🙋 **Oppakken**.');
  if (claimerId && claimerId !== interaction.user.id && !MANAGERS.includes(interaction.user.id) && !interaction.member.permissions.has(P.Administrator)) {
    return reply(`❌ Alleen <@${claimerId}> kan dit ticket overzetten.`);
  }

  const embeds = first.embeds.map((e, i) => (i === 0 ? setClaimer(new EmbedBuilder(e.toJSON()), target.id) : e));
  await first.edit({ embeds, components: updateButton(first, 'ticket_claim', `Opgepakt door ${staffName(target)}`) });

  await interaction.reply({
    content: `🔁 ${interaction.user} heeft dit ticket overgezet naar ${target}.`,
    allowedMentions: { users: [target.id] },
  });
  console.log(`[tickets] ${interaction.user.tag} zette ${interaction.channel.name} over naar ${target.user.tag}`);

  await sendLog(interaction.client, 'tickets', new EmbedBuilder()
    .setColor('#E67E22')
    .setTitle('🔁  Ticket overgezet')
    .addFields(
      { name: '🏷️ Soort', value: info.type ? `${info.type.emoji} ${info.type.label}` : 'Onbekend', inline: true },
      { name: '👤 Van', value: `${interaction.user} (${interaction.user.tag})`, inline: true },
      { name: '🙋 Naar', value: `${target} (${target.user.tag})`, inline: true },
      { name: '💬 Kanaal', value: `${interaction.channel}`, inline: true },
    ));
}

async function claim(interaction) {
  if (!ticketInfo(interaction.channel)) return;
  if (!isTeam(interaction.member)) {
    return interaction.reply({ content: '❌ Alleen staff kan een ticket oppakken.', flags: MessageFlags.Ephemeral });
  }
  // Ticketbericht oranje maken
  const embeds = interaction.message.embeds.map((e, i) => (i === 0 ? setClaimer(new EmbedBuilder(e.toJSON()).setColor('#E67E22'), interaction.user.id) : e));
  await interaction.update({ embeds, components: updateButton(interaction.message, 'ticket_claim', `Opgepakt door ${staffName(interaction.member)}`) });
  if (!interaction.channel.name.startsWith('✅')) setStatusIcon(interaction.channel, '⏳', 'Ticket opgepakt');
  await interaction.channel.send(`⏳ ${interaction.user} heeft dit ticket opgepakt en helpt je verder.`);

  // Log in het ticket-logkanaal
  const info = ticketInfo(interaction.channel);
  await sendLog(interaction.client, 'tickets', new EmbedBuilder()
    .setColor('#E67E22') // oranje
    .setTitle('⏳  Ticket opgepakt')
    .addFields(
      { name: '🏷️ Soort', value: info.type ? `${info.type.emoji} ${info.type.label}` : 'Onbekend', inline: true },
      { name: '👤 Geopend door', value: `<@${info.userId}>`, inline: true },
      { name: '🙋 Opgepakt door', value: `${interaction.user} (${interaction.user.tag})`, inline: true },
      { name: '💬 Kanaal', value: `${interaction.channel}`, inline: true },
    ));
}

async function done(interaction) {
  if (!ticketInfo(interaction.channel)) return;
  if (!isTeam(interaction.member)) {
    return interaction.reply({ content: '❌ Alleen staff kan een ticket afronden.', flags: MessageFlags.Ephemeral });
  }
  let components = updateButton(interaction.message, 'ticket_done', `Afgerond door ${staffName(interaction.member)}`);
  // Nog niet opgepakt? Dan de Oppakken-knop ook uitzetten.
  components = components.map((row) => {
    for (const btn of row.components) {
      if (btn.data.custom_id === 'ticket_claim' && !btn.data.disabled) btn.setDisabled(true);
    }
    return row;
  });
  await interaction.update({ components });
  setStatusIcon(interaction.channel, '✅', 'Ticket afgerond');
  await interaction.channel.send(`✅ ${interaction.user} heeft dit ticket afgerond. Je kunt het ticket nu sluiten met 🔒 **Sluiten**.`);
}

async function askClose(interaction) {
  const info = ticketInfo(interaction.channel);
  if (!info) return;
  if (interaction.user.id !== info.userId && !isTeam(interaction.member)) {
    return interaction.reply({ content: 'Je kunt dit ticket niet sluiten.', flags: MessageFlags.Ephemeral });
  }
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket_close_yes').setLabel('Ja, sluiten').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('ticket_close_no').setLabel('Annuleren').setStyle(ButtonStyle.Secondary),
  );
  await interaction.reply({ content: 'Weet je zeker dat je dit ticket wilt sluiten?', components: [row], flags: MessageFlags.Ephemeral });
}

// Na "Ja, sluiten": om een reden vragen
function askCloseReason(interaction) {
  return interaction.showModal(new ModalBuilder()
    .setCustomId('ticket_close_modal')
    .setTitle('🔒 Ticket sluiten')
    .addComponents(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId('reden').setLabel('Waarom sluit je dit ticket?')
        .setPlaceholder('Bijv. Vraag beantwoord').setStyle(TextInputStyle.Short)
        .setMinLength(2).setMaxLength(200).setRequired(true),
    )));
}

async function doClose(interaction) {
  const reason = interaction.fields.getTextInputValue('reden').trim();
  const { channel, user } = interaction;
  const closing = { content: '🔒 Ticket wordt gesloten...', components: [] };
  if (interaction.isFromMessage?.()) await interaction.update(closing);
  else await interaction.reply({ ...closing, flags: MessageFlags.Ephemeral });
  await closeTicket(interaction.client, channel, user, reason);
}

async function closeTicket(client, channel, user, reason) {
  await channel.send({
    embeds: [new EmbedBuilder().setColor('#ED4245').setDescription(`🔒 Ticket gesloten door ${user}.\n**Reden:** ${reason}\n\nHet kanaal wordt over 5 seconden verwijderd.`)],
    allowedMentions: { parse: [] },
  });
  console.log(`[tickets] ${user.tag} sloot ${channel.name} (${reason})`);

  // Transcript maken en naar het ticket-logkanaal sturen
  try {
    const info = ticketInfo(channel);
    const opener = info ? await client.users.fetch(info.userId).catch(() => null) : null;
    const typeLabel = info?.type ? `${info.type.emoji} ${info.type.label}` : 'Onbekend';
    const { html, count } = await buildTranscript(channel, {
      type: typeLabel, opener: opener?.tag ?? 'Onbekend', closer: user.tag, reason,
    });
    await sendLog(client, 'tickets', new EmbedBuilder()
      .setColor('#010101') // zwart (#000000 ziet Discord als 'geen kleur')
      .setTitle('🔒  Ticket gesloten')
      .addFields(
        { name: '🏷️ Soort', value: typeLabel, inline: true },
        { name: '👤 Geopend door', value: opener ? `${opener} (${opener.tag})` : 'Onbekend', inline: true },
        { name: '🔒 Gesloten door', value: `${user} (${user.tag})`, inline: true },
        { name: '🕒 Geopend', value: `<t:${Math.floor(channel.createdTimestamp / 1000)}:f>`, inline: true },
        { name: '💬 Berichten', value: `${count}`, inline: true },
        { name: '📄 Kanaal', value: channel.name, inline: true },
        { name: '📝 Reden van sluiten', value: reason.slice(0, 1024) },
      )
      .setDescription('📄 **Wil je het transcript lezen?** Download het hier ⬇️\nOpen het bestand daarna in je browser om het hele gesprek te lezen.'), {
      files: [new AttachmentBuilder(Buffer.from(html, 'utf8'), { name: `transcript-${channel.name}.html` })],
    });

    // Ook de opener een DM sturen met het transcript
    await opener?.send({
      embeds: [new EmbedBuilder()
        .setColor('#010101')
        .setTitle('🔒  Je ticket is gesloten')
        .setDescription([
          `Je ticket **${typeLabel}** in **${channel.guild.name}** is gesloten door ${user}.`,
          `**Reden:** ${reason.slice(0, 500)}`,
          '',
          '📄 **Wil je het transcript lezen?** Download het hier ⬇️',
          'Open het bestand daarna in je browser om het hele gesprek te lezen.',
        ].join('\n'))
        .setFooter({ text: channel.guild.name })
        .setTimestamp()],
      files: [new AttachmentBuilder(Buffer.from(html, 'utf8'), { name: `transcript-${channel.name}.html` })],
    }).catch(() => console.log(`[tickets] Kon ${opener.tag} geen transcript-DM sturen (DM's staan uit)`));
  } catch (e) {
    console.warn('[tickets] Kon transcript niet maken:', e.message);
  }

  setTimeout(() => channel.delete('Ticket gesloten').catch(() => {}), 5000);
}

// ---------- /add en /remove: iemand aan een ticket toevoegen of eruit halen ----------
const MANAGERS = ['1057307298894196756']; // mogen /add en /remove ook gebruiken (naast de staff-rol)
const USER_PERMS = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks];

const commands = [
  new SlashCommandBuilder().setName('add').setDescription('Voeg iemand toe aan dit ticket')
    .addUserOption((o) => o.setName('lid').setDescription('Wie wil je toevoegen?').setRequired(true)).toJSON(),
  new SlashCommandBuilder().setName('remove').setDescription('Haal iemand uit dit ticket')
    .addUserOption((o) => o.setName('lid').setDescription('Wie wil je eruit halen?').setRequired(true)).toJSON(),
  new SlashCommandBuilder().setName('overzetten').setDescription('Zet dit ticket over naar een andere staff')
    .addUserOption((o) => o.setName('staff').setDescription('Naar wie wil je het ticket overzetten?').setRequired(true)).toJSON(),
];

const canManage = (member) => member.roles.cache.has(STAFF_ROLE_ID) || MANAGERS.includes(member.id);
// Hoe "hoog" iemand is: de eigenaar van de server is altijd het hoogst
const rank = (member) => (member.id === member.guild.ownerId ? Infinity : member.roles.highest.position);

async function addOrRemove(interaction) {
  const add = interaction.commandName === 'add';
  const reply = (content) => interaction.reply({ content, flags: MessageFlags.Ephemeral });
  const info = ticketInfo(interaction.channel);
  if (!info) return reply('❌ Dit commando werkt alleen in een ticket.');
  if (!canManage(interaction.member)) return reply('❌ Alleen staff kan dit commando gebruiken.');

  const target = interaction.options.getMember('lid');
  if (!target) return reply('❌ Die persoon zit niet in de server.');
  if (target.user.bot) return reply('❌ Je kunt geen bots toevoegen of eruit halen.');
  const { channel } = interaction;

  if (add) {
    if (channel.permissionsFor(target).has(P.ViewChannel)) return reply(`${target} zit al in dit ticket.`);
    await channel.permissionOverwrites.edit(target.id, Object.fromEntries(USER_PERMS.map((p) => [p, true])), { reason: `Toegevoegd door ${interaction.user.tag}` });
  } else {
    // MANAGERS mogen iedereen eruit halen, zonder beperkingen
    if (!MANAGERS.includes(interaction.user.id)) {
      if (target.id === info.userId) return reply('❌ Je kunt degene die het ticket opende er niet uit halen. Sluit het ticket dan.');
      if (target.id === interaction.user.id) return reply('❌ Je kunt jezelf niet uit het ticket halen.');
      if (rank(target) > rank(interaction.member)) return reply(`❌ Je kunt ${target} er niet uit halen: die staat hoger dan jij.`);
    }
    if (!channel.permissionsFor(target).has(P.ViewChannel)) return reply(`${target} zit niet in dit ticket.`);
    // Een eigen "verbod" voor dit lid gaat ook boven de staff-rol
    await channel.permissionOverwrites.edit(target.id, { ViewChannel: false }, { reason: `Uit ticket gehaald door ${interaction.user.tag}` });
  }

  await interaction.reply({
    content: add ? `➕ ${interaction.user} heeft ${target} toegevoegd aan dit ticket.` : `➖ ${interaction.user} heeft ${target} uit dit ticket gehaald.`,
    allowedMentions: { users: add ? [target.id] : [] },
  });
  console.log(`[tickets] ${interaction.user.tag} ${add ? 'voegde' : 'haalde'} ${target.user.tag} ${add ? 'toe aan' : 'uit'} ${channel.name}`);

  await sendLog(interaction.client, 'tickets', new EmbedBuilder()
    .setColor(add ? '#57F287' : '#ED4245')
    .setTitle(add ? '➕  Lid toegevoegd aan ticket' : '➖  Lid uit ticket gehaald')
    .addFields(
      { name: '👤 Lid', value: `${target} (${target.user.tag})`, inline: true },
      { name: '🛠️ Door', value: `${interaction.user} (${interaction.user.tag})`, inline: true },
      { name: '💬 Kanaal', value: `${channel}`, inline: true },
    )
    .setThumbnail(target.displayAvatarURL({ size: 128 })));
}


// ---------- Staff-leden taggen zonder staff-rol: 1x niks, 2x waarschuwing, 3x ticket dicht ----------
const tagCounts = new Map(); // kanaal-ID -> { gebruikers-ID: aantal }
const TAG_REASON = 'Te vaak getagged';

async function onTicketMessage(message) {
  if (message.author.bot || !message.guild || message.channel.parentId !== CATEGORY_ID) return;
  // Alleen echte tags van staff-leden tellen (een reply-ping zonder @ in de tekst telt niet)
  const tagged = message.mentions.members?.filter((m) => m.id !== message.author.id && !m.user.bot
    && m.roles.cache.has(STAFF_ROLE_ID) && (message.content.includes(`<@${m.id}>`) || message.content.includes(`<@!${m.id}>`)));
  if (!tagged?.size) return;
  const member = message.member ?? await message.guild.members.fetch(message.author.id).catch(() => null);
  if (!member || isTeam(member)) return;

  const perChannel = tagCounts.get(message.channel.id) ?? {};
  const count = (perChannel[member.id] = (perChannel[member.id] ?? 0) + 1);
  tagCounts.set(message.channel.id, perChannel);

  if (count === 2) {
    await message.channel.send({
      content: `${member}`,
      embeds: [new EmbedBuilder().setColor('#E67E22').setTitle('⚠️  Waarschuwing')
        .setDescription('Tag de staff niet steeds. Je ticket wordt zo snel mogelijk bekeken.\n**Nog één keer taggen en het ticket wordt gesloten.**')],
      allowedMentions: { users: [member.id] },
    });
  } else if (count >= 3) {
    tagCounts.delete(message.channel.id);
    await closeTicket(message.client, message.channel, message.client.user, TAG_REASON);
  }
}

// ---------- Ticketmaker heeft de server verlaten: melding in het ticket + @staff ----------
const LEFT_TITLE = '👋  Ticketmaker is vertrokken';

const openTickets = (guild) => guild.channels.cache.filter((c) => c.parentId === CATEGORY_ID && ticketInfo(c));

async function sendLeftNotice(channel, user) {
  await channel.send({
    content: `<@&${STAFF_ROLE_ID}>`,
    embeds: [new EmbedBuilder()
      .setColor('#ED4245')
      .setTitle(LEFT_TITLE)
      .setDescription(`${user}${user.tag ? ` (${user.tag})` : ''} heeft de server verlaten.\nDit ticket kan gesloten worden met 🔒 **Sluiten**.`)],
    allowedMentions: { roles: [STAFF_ROLE_ID] },
  });
  console.log(`[tickets] Maker van ${channel.name} heeft de server verlaten, staff getagd`);
}

async function onMemberLeave(member) {
  for (const channel of openTickets(member.guild).values()) {
    if (ticketInfo(channel).userId !== member.id) continue;
    await sendLeftNotice(channel, member.user).catch((e) => console.warn(`[tickets] Melding in ${channel.name} mislukt:`, e.message));
  }
}

// Bij het opstarten: tickets zoeken waarvan de maker al weg is. Staat de melding er al, dan niet nog een keer.
async function checkLeftOpeners(guild) {
  for (const channel of openTickets(guild).values()) {
    try {
      const { userId } = ticketInfo(channel);
      const gone = await guild.members.fetch({ user: userId, force: true }).then(() => false, (e) => {
        if (e.code === 10007 || e.code === 10013) return true; // onbekend lid / onbekende gebruiker
        throw e;
      });
      if (!gone) continue;
      const messages = await channel.messages.fetch({ limit: 100 });
      if (messages.some((m) => m.author.id === guild.client.user.id && m.embeds.some((e) => e.title === LEFT_TITLE))) continue;
      const user = await guild.client.users.fetch(userId).catch(() => `<@${userId}>`);
      await sendLeftNotice(channel, user);
    } catch (e) {
      console.warn(`[tickets] Kon ${channel.name} niet controleren op vertrokken maker:`, e.message);
    }
  }
}

// ---------- Interacties afhandelen ----------
async function handleInteraction(interaction) {
  try {
    if (interaction.isChatInputCommand() && interaction.commandName === 'overzetten') {
      await transfer(interaction);
    } else if (interaction.isChatInputCommand() && ['add', 'remove'].includes(interaction.commandName)) {
      await addOrRemove(interaction);
    } else if (interaction.isStringSelectMenu() && interaction.customId === 'ticket_select') {
      const choice = interaction.values[0];
      const type = typeById(choice);
      if (choice === 'montage') {
        // Eerst kiezen voor wie de montage is
        await interaction.reply({
          content: '🎬 Voor wie wil je een montage aanvragen?',
          components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
            .setCustomId('ticket_montage')
            .setPlaceholder('Kies voor wie…')
            .addOptions(MONTAGES.map((t) => ({ label: t.short, value: t.id, description: t.description, emoji: t.emoji }))))],
          flags: MessageFlags.Ephemeral,
        });
      } else if (type?.id === 'partner') await require('./partners').openForm(interaction); // geen ticket, maar het partnerformulier
      else if (type) await openModal(interaction, type);
      // Menu weer leeg maken, zodat je opnieuw kunt kiezen
      interaction.message.edit({ components: [panelContainer(interaction.guild)], flags: MessageFlags.IsComponentsV2 }).catch(() => {});
    } else if (interaction.isStringSelectMenu() && interaction.customId === 'ticket_montage') {
      const type = MONTAGES.find((t) => t.id === interaction.values[0]);
      if (type) await openModal(interaction, type);
    } else if (interaction.isModalSubmit() && interaction.customId.startsWith('ticket_modal:')) {
      const type = typeById(interaction.customId.split(':')[1]);
      if (type) await createTicket(interaction, type);
    } else if (interaction.isModalSubmit() && interaction.customId === 'ticket_close_modal') {
      await doClose(interaction);
    } else if (interaction.isButton()) {
      const id = interaction.customId;
      if (id === 'ticket_claim') await claim(interaction);
      else if (id === 'ticket_done') await done(interaction);
      else if (id === 'ticket_close') await askClose(interaction);
      else if (id === 'ticket_close_yes') await askCloseReason(interaction);
      else if (id === 'ticket_close_no') await interaction.update({ content: 'Oké, het ticket blijft open.', components: [] });
    }
  } catch (e) {
    console.error('[tickets]', e);
    const msg = { content: '❌ Er ging iets mis met het ticket. Probeer het opnieuw.', flags: MessageFlags.Ephemeral };
    try {
      if (interaction.deferred || interaction.replied) await interaction.editReply(msg);
      else await interaction.reply(msg);
    } catch { /* niks */ }
  }
}

module.exports = (client) => {
  client.on(Events.MessageCreate, (m) => onTicketMessage(m).catch((e) => console.warn('[tickets]', e.message)));
  client.on(Events.GuildMemberRemove, (m) => onMemberLeave(m).catch((e) => console.warn('[tickets]', e.message)));
  // Bij elke (her)start: controleren of het ticketpaneel er nog staat. Zo niet, opnieuw plaatsen.
  client.once(Events.ClientReady, async () => {
    try {
      const channel = await client.channels.fetch(PANEL_CHANNEL_ID);
      await getCategory(channel.guild).catch((e) => console.warn(`[tickets] ${e.message}`));
      const result = await postPanel(channel);
      console.log(`[tickets] Ticketpaneel ${result} in #${channel.name}`);
    } catch (e) {
      console.warn(`[tickets] Kon ticketpaneel niet plaatsen in kanaal ${PANEL_CHANNEL_ID}:`, e.message);
    }
    // Ook kijken of er tickets open staan van mensen die al weg zijn
    const guild = client.channels.cache.get(CATEGORY_ID)?.guild;
    if (guild) await checkLeftOpeners(guild).catch((e) => console.warn('[tickets]', e.message));
  });
  client.on(Events.InteractionCreate, handleInteraction);
};
module.exports.commands = commands;
