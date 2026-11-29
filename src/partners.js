const fs = require('node:fs');
const path = require('node:path');
const {
  Events, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags,
  ModalBuilder, TextInputBuilder, TextInputStyle, AttachmentBuilder,
} = require('discord.js');
const { EmbedBuilder } = require('./embed');

// ============================================================
//  PARTNER-SYSTEEM (aanvragen via het ticketmenu: 🤝 Partner)
// ============================================================
const REQUEST_CHANNEL_ID = '1576377596235743403'; // hier komen de aanvragen binnen
const PARTNER_CHANNEL_ID = '1541340214042169384'; // hier komen goedgekeurde partners
const APPROVER_USERS = ['1057307298894196756']; // mogen goedkeuren/afkeuren (gebruikers-ID's)
const APPROVER_ROLES = ['1508113881158123623', '1519379761737109686']; // owner en management
const COLOR = '#FFFFFF';
const BANNER_FILE = 'motion-visuals-banner.png';
const BANNER_PATH = path.join(__dirname, '..', 'assets', BANNER_FILE);
const FILE = path.join(__dirname, '..', 'data', 'partners.json');

// Dit bericht moet de partner in zijn eigen partnerkanaal zetten
const PARTNER_TEXT = `Wij zijn Motion Visuals™, een actieve FiveM Montage Community die zich volledig richt op hoge qualiteit montages, cinematic clips voor verschillende FiveM servers.

✅ Professionele montages & cinematic edits

✅ Snelle levering & goede kwaliteit

✅ Actieve community met editors & creators

✅ Regelmatig giveaway's en drops

Link: https://discord.gg/qZnDp8fMv6

Motion Visuals™`;

const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return { requests: {} }; } };
const save = (d) => { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(d, null, 2)); };

const canApprove = (member) => APPROVER_USERS.includes(member.id)
  || member.roles.cache.some((r) => APPROVER_ROLES.includes(r.id));
function field(id, label, style, max, required, placeholder) {
  const input = new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setMaxLength(max).setRequired(required);
  if (placeholder) input.setPlaceholder(placeholder);
  return new ActionRowBuilder().addComponents(input);
}
const banner = () => new AttachmentBuilder(BANNER_PATH, { name: BANNER_FILE });
const already = (i) => i.reply({ content: 'Deze aanvraag is al afgehandeld.', flags: MessageFlags.Ephemeral });

// ---------- Aanvragen ----------
async function openForm(interaction) {
  const pending = Object.values(load().requests).find((r) => r.userId === interaction.user.id && r.status === 'pending');
  if (pending) {
    return interaction.reply({ content: '⏳ Je hebt al een partneraanvraag lopen. Wacht op de uitslag!', flags: MessageFlags.Ephemeral });
  }
  await interaction.showModal(new ModalBuilder()
    .setCustomId('partner_form')
    .setTitle('🤝 Partner aanvragen')
    .addComponents(
      field('naam', 'Naam van je server', TextInputStyle.Short, 100, true, 'Bijv. Motion Visuals'),
      field('invite', 'Uitnodigingslink (die niet verloopt)', TextInputStyle.Short, 200, true, 'https://discord.gg/...'),
      field('beschrijving', 'Waar gaat je server over?', TextInputStyle.Paragraph, 1000, true, 'Waar gaat je server over?'),
    ));
}

async function submit(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const name = interaction.fields.getTextInputValue('naam').trim();
  const inviteText = interaction.fields.getTextInputValue('invite').trim();
  const description = interaction.fields.getTextInputValue('beschrijving').trim();

  // Uitnodiging controleren
  let invite;
  try {
    invite = await interaction.client.fetchInvite(inviteText, { withCounts: true });
  } catch {
    return interaction.editReply('❌ Die uitnodigingslink werkt niet. Controleer de link en probeer het opnieuw.');
  }
  if (!invite.guild) return interaction.editReply('❌ Dat is geen uitnodiging naar een server.');
  if (invite.guild.id === interaction.guildId) return interaction.editReply('❌ Dat is een uitnodiging naar déze server. 😉');

  const members = invite.memberCount ?? invite.approximateMemberCount ?? null;
  const expires = invite.expiresTimestamp ?? null;
  const req = {
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    userId: interaction.user.id,
    name,
    description,
    inviteUrl: `https://discord.gg/${invite.code}`,
    guildName: invite.guild.name,
    icon: invite.guild.iconURL?.({ size: 256 }) ?? null,
    members,
    status: 'pending',
    createdAt: Date.now(),
  };

  const channel = await interaction.client.channels.fetch(REQUEST_CHANNEL_ID).catch(() => null);
  if (!channel) return interaction.editReply('❌ Er ging iets mis. Probeer het later opnieuw.');

  const embed = new EmbedBuilder()
    .setColor('#FEE75C')
    .setTitle(`🤝  NIEUWE PARTNERAANVRAAG • ${name}`.slice(0, 256))
    .setDescription(description)
    .addFields(
      { name: '👤 Aangevraagd door', value: `${interaction.user}\n\`${interaction.user.id}\``, inline: true },
      { name: '🏠 Echte servernaam', value: req.guildName, inline: true },
      { name: '👥 Leden', value: members != null ? `${members}` : 'Onbekend', inline: true },
      { name: '🔗 Uitnodiging', value: req.inviteUrl, inline: true },
      { name: '⏳ Verloopt', value: expires ? `⚠️ <t:${Math.floor(expires / 1000)}:R>` : '✅ Nooit', inline: true },
    )
    .setTimestamp();
  if (req.icon) embed.setThumbnail(req.icon);

  const msg = await channel.send({
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`partner_accept:${req.id}`).setLabel('Goedkeuren').setEmoji('✅').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`partner_deny:${req.id}`).setLabel('Afkeuren').setEmoji('❌').setStyle(ButtonStyle.Danger),
    )],
    allowedMentions: { parse: [] },
  });
  req.requestMessageId = msg.id;

  const d = load();
  d.requests[req.id] = req;
  save(d);

  await interaction.editReply('✅ Je aanvraag is verstuurd! Je krijgt een DM zodra het team een beslissing heeft genomen.');
  console.log(`[partners] Nieuwe aanvraag van ${interaction.user.tag}: ${name}`);
}

// ---------- Beslissen ----------
async function finishRequestMessage(interaction, req, accepted, reason) {
  const embed = new EmbedBuilder(interaction.message?.embeds[0]?.toJSON()
    ?? (await interaction.client.channels.fetch(REQUEST_CHANNEL_ID).then((c) => c.messages.fetch(req.requestMessageId)).catch(() => null))?.embeds[0]?.toJSON())
    .setColor(accepted ? '#57F287' : '#ED4245')
    .addFields({ name: accepted ? '✅ Goedgekeurd' : '❌ Afgekeurd', value: `door ${interaction.user} <t:${Math.floor(Date.now() / 1000)}:R>${reason ? `\n**Reden:** ${reason.slice(0, 900)}` : ''}` });
  const payload = { embeds: [embed], components: [] };
  if (interaction.isButton()) return interaction.update(payload);
  const channel = await interaction.client.channels.fetch(REQUEST_CHANNEL_ID);
  const msg = await channel.messages.fetch(req.requestMessageId).catch(() => null);
  if (msg) await msg.edit(payload);
  return interaction.reply({ content: '✅ Afgekeurd en de aanvrager heeft een DM gekregen.', flags: MessageFlags.Ephemeral });
}

async function accept(interaction, reqId) {
  const d = load();
  const req = d.requests[reqId];
  if (!req || req.status !== 'pending') return already(interaction);

  const partnerChannel = await interaction.client.channels.fetch(PARTNER_CHANNEL_ID);
  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(`🤝  ${req.name}`)
    .setDescription(req.description)
    .addFields(
      ...(req.members != null ? [{ name: '👥 Leden', value: `${req.members}`, inline: true }] : []),
      { name: '🔗 Joinen', value: req.inviteUrl, inline: true },
    )
    .setImage(`attachment://${BANNER_FILE}`)
    .setFooter({ text: `Partner van ${interaction.guild.name}` })
    .setTimestamp();
  if (req.icon) embed.setThumbnail(req.icon);
  const post = await partnerChannel.send({
    embeds: [embed],
    files: [banner()],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel('Join server').setEmoji('🚀').setStyle(ButtonStyle.Link).setURL(req.inviteUrl),
    )],
  });

  req.status = 'accepted';
  req.handledBy = interaction.user.id;
  req.partnerMessageId = post.id;
  save(d);
  await finishRequestMessage(interaction, req, true);

  const user = await interaction.client.users.fetch(req.userId).catch(() => null);
  const dmFailed = () => console.log(`[partners] Kon ${req.userId} geen DM sturen`);
  const sent = await user?.send({
    embeds: [new EmbedBuilder().setColor('#57F287')
      .setTitle('🎉 Gefeliciteerd, je bent partner!')
      .setDescription([
        `Je partneraanvraag bij **${interaction.guild.name}** is goedgekeurd. **${req.name}** staat nu bij onze partners: ${post.url}`,
        '',
        '**Nu verwachten wij dat jij onderstaand bericht in jouw partnerkanaal zet.** 👇',
      ].join('\n'))
      .setImage(`attachment://${BANNER_FILE}`)],
    files: [banner()],
  }).catch(dmFailed);
  // Het partnerbericht los, als gewone tekst, zodat het makkelijk te kopiëren is
  if (sent) await user.send(PARTNER_TEXT).catch(dmFailed);
  console.log(`[partners] ${req.name} goedgekeurd door ${interaction.user.tag}`);
}

async function askDenyReason(interaction, reqId) {
  const req = load().requests[reqId];
  if (!req || req.status !== 'pending') return already(interaction);
  await interaction.showModal(new ModalBuilder()
    .setCustomId(`partner_denyform:${reqId}`)
    .setTitle('❌ Aanvraag afkeuren')
    .addComponents(field('reden', 'Reden (optioneel, ziet de aanvrager)', TextInputStyle.Paragraph, 500, false, 'Bijv. te weinig leden of past niet bij onze server.')));
}

async function deny(interaction, reqId) {
  const d = load();
  const req = d.requests[reqId];
  if (!req || req.status !== 'pending') return already(interaction);
  const reason = interaction.fields.getTextInputValue('reden').trim();
  req.status = 'denied';
  req.handledBy = interaction.user.id;
  req.reason = reason || null;
  save(d);
  await finishRequestMessage(interaction, req, false, reason);

  const user = await interaction.client.users.fetch(req.userId).catch(() => null);
  await user?.send({
    embeds: [new EmbedBuilder().setColor('#ED4245')
      .setTitle(`Je partneraanvraag bij ${interaction.guild.name} is afgekeurd`)
      .setDescription(`Helaas is **${req.name}** deze keer geen partner geworden.${reason ? `\n\n**Reden:** ${reason}` : ''}\n\nJe mag later opnieuw een aanvraag doen.`)
      .setImage(`attachment://${BANNER_FILE}`)],
    files: [banner()],
  }).catch(() => console.log(`[partners] Kon ${req.userId} geen DM sturen`));
  console.log(`[partners] ${req.name} afgekeurd door ${interaction.user.tag}`);
}

// ---------- Koppelen ----------
module.exports = (client) => {
  client.on(Events.InteractionCreate, async (interaction) => {
    const id = interaction.customId;
    if (!id?.startsWith('partner_')) return;
    try {
      if (interaction.isButton()) {
        if (!canApprove(interaction.member)) {
          return interaction.reply({ content: '❌ Alleen de eigenaar en management kunnen partneraanvragen afhandelen.', flags: MessageFlags.Ephemeral });
        }
        if (id.startsWith('partner_accept:')) return await accept(interaction, id.split(':')[1]);
        if (id.startsWith('partner_deny:')) return await askDenyReason(interaction, id.split(':')[1]);
      } else if (interaction.isModalSubmit()) {
        if (id === 'partner_form') return await submit(interaction);
        if (id.startsWith('partner_denyform:')) {
          if (!canApprove(interaction.member)) return interaction.reply({ content: '❌ Geen toestemming.', flags: MessageFlags.Ephemeral });
          return await deny(interaction, id.split(':')[1]);
        }
      }
    } catch (e) {
      console.error('[partners]', e);
      const m = { content: '❌ Er ging iets mis. Probeer het opnieuw.', flags: MessageFlags.Ephemeral };
      if (interaction.replied || interaction.deferred) interaction.followUp(m).catch(() => {});
      else interaction.reply(m).catch(() => {});
    }
  });
};
module.exports.openForm = openForm;
