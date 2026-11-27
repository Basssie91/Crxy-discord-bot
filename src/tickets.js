const path = require('node:path');
const {
  Events, ChannelType, PermissionFlagsBits: P, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle, MessageFlags, AttachmentBuilder, StringSelectMenuBuilder,
  SlashCommandBuilder,
} = require('discord.js');

// ============================================================
//  TICKET-INSTELLINGEN
// ============================================================
const STAFF_ROLE_ID = '1506925197880590408'; // deze rol ziet alle tickets
const CATEGORY_NAME = '🎫 TICKETS';
const COLOR = '#FFFFFF';
const BANNER_FILE = 'motion-visuals-banner.png';
const BANNER_PATH = path.join(__dirname, '..', 'assets', BANNER_FILE);

const TYPES = [
  { id: 'montage-crxy', label: 'Montage Crxy.nl', emoji: '🎬', description: 'Een montage voor Crxy.nl aanvragen.' },
  { id: 'montage-jg',   label: 'Montage Jg_0455', emoji: '🎞️', description: 'Een montage voor Jg_0455 aanvragen.' },
  { id: 'thumbnail',    label: 'Thumbnail',       emoji: '🖼️', description: 'Een thumbnail laten maken.' },
  { id: 'vragen',       label: 'Vragen',          emoji: '❓', description: 'Heb je een vraag? Wij helpen je graag.' },
];
const typeById = (id) => TYPES.find((t) => t.id === id);

// ---------- Slash-commando om het paneel te plaatsen ----------
const command = new SlashCommandBuilder()
  .setName('ticketpaneel')
  .setDescription('Plaats het ticketpaneel in dit kanaal')
  .setDefaultMemberPermissions(P.Administrator)
  .toJSON();

// ---------- Categorie ----------
async function getCategory(guild) {
  await guild.channels.fetch();
  const existing = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && c.name === CATEGORY_NAME);
  if (existing) return existing;
  return guild.channels.create({
    name: CATEGORY_NAME,
    type: ChannelType.GuildCategory,
    permissionOverwrites: [
      { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
      { id: guild.members.me.id, allow: [P.ViewChannel, P.ManageChannels] },
      { id: STAFF_ROLE_ID, allow: [P.ViewChannel] },
    ],
  });
}

// ---------- Paneel ----------
async function postPanel(channel) {
  const { guild } = channel;
  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setAuthor({ name: guild.name, iconURL: guild.iconURL({ size: 128 }) ?? undefined })
    .setTitle('🎫  SUPPORT TICKETS')
    .setDescription([
      'Wil je een montage of thumbnail aanvragen, of heb je een vraag? Kies hieronder een onderwerp in het menu.',
      'Je krijgt een **privé kanaal** waar alleen jij en het team bij kunnen.',
    ].join('\n'))
    .addFields({ name: '📌 Let op', value: '• Eén ticket per onderwerp tegelijk\n• Wees duidelijk en geduldig\n• Misbruik = geen tickets meer' })
    .setImage(`attachment://${BANNER_FILE}`)
    .setFooter({ text: `${guild.name} • Support` });

  const row = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId('ticket_select')
      .setPlaceholder('🎫 Kies een onderwerp…')
      .addOptions(TYPES.map((t) => ({ label: t.label, value: t.id, description: t.description, emoji: t.emoji }))),
  );

  const payload = {
    embeds: [embed],
    components: [row],
    files: [new AttachmentBuilder(BANNER_PATH, { name: BANNER_FILE })],
    attachments: [],
  };

  // Oud paneel van de bot in dit kanaal bijwerken in plaats van een tweede plaatsen
  const recent = await channel.messages.fetch({ limit: 50 }).catch(() => null);
  const old = recent?.find((m) => m.author.id === guild.members.me.id && m.embeds.some((e) => e.title?.includes('SUPPORT TICKETS')));
  if (old) {
    await old.edit(payload);
    return 'bijgewerkt';
  }
  await channel.send(payload);
  return 'geplaatst';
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
    .setFooter({ text: '🙋 Oppakken (team) • 🔒 Sluiten' });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket_claim').setLabel('Oppakken').setEmoji('🙋').setStyle(ButtonStyle.Secondary),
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
}

// ---------- Helpers ----------
function ticketInfo(channel) {
  const m = channel?.topic?.match(/ticket:([a-z0-9-]+):(\d+)/);
  return m ? { type: typeById(m[1]), userId: m[2] } : null;
}
const isTeam = (member) => member.roles.cache.has(STAFF_ROLE_ID) || member.permissions.has(P.Administrator);

// ---------- Knoppen in een ticket ----------
async function claim(interaction) {
  if (!ticketInfo(interaction.channel)) return;
  if (!isTeam(interaction.member)) {
    return interaction.reply({ content: 'Alleen het team kan een ticket oppakken.', flags: MessageFlags.Ephemeral });
  }
  const row = ActionRowBuilder.from(interaction.message.components[0]);
  row.components[0].setDisabled(true).setLabel(`Opgepakt door ${interaction.member.displayName}`.slice(0, 80));
  await interaction.update({ components: [row] });
  if (!interaction.channel.name.startsWith('✅')) {
    interaction.channel.setName(`✅${interaction.channel.name}`.slice(0, 100), 'Ticket opgepakt').catch(() => {});
  }
  await interaction.channel.send(`🙋 ${interaction.user} heeft dit ticket opgepakt en helpt je verder.`);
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

async function doClose(interaction) {
  await interaction.update({ content: '🔒 Ticket wordt gesloten...', components: [] });
  await interaction.channel.send({
    embeds: [new EmbedBuilder().setColor('#ED4245').setDescription(`🔒 Ticket gesloten door ${interaction.user}. Het kanaal wordt over 5 seconden verwijderd.`)],
    allowedMentions: { parse: [] },
  });
  console.log(`[tickets] ${interaction.user.tag} sloot ${interaction.channel.name}`);
  setTimeout(() => interaction.channel.delete('Ticket gesloten').catch(() => {}), 5000);
}

// ---------- Interacties afhandelen ----------
async function handleInteraction(interaction) {
  try {
    if (interaction.isChatInputCommand() && interaction.commandName === 'ticketpaneel') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      await getCategory(interaction.guild);
      const result = await postPanel(interaction.channel);
      await interaction.editReply(`✅ Ticketpaneel ${result}.`);
    } else if (interaction.isStringSelectMenu() && interaction.customId === 'ticket_select') {
      const type = typeById(interaction.values[0]);
      if (type) await openModal(interaction, type);
      // Menu weer leeg maken, zodat je opnieuw kunt kiezen
      interaction.message.edit({ components: interaction.message.components }).catch(() => {});
    } else if (interaction.isModalSubmit() && interaction.customId.startsWith('ticket_modal:')) {
      const type = typeById(interaction.customId.split(':')[1]);
      if (type) await createTicket(interaction, type);
    } else if (interaction.isButton()) {
      const id = interaction.customId;
      if (id === 'ticket_claim') await claim(interaction);
      else if (id === 'ticket_close') await askClose(interaction);
      else if (id === 'ticket_close_yes') await doClose(interaction);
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

module.exports = (client) => client.on(Events.InteractionCreate, handleInteraction);
module.exports.command = command;
