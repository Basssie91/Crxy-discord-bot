const fs = require('node:fs');
const path = require('node:path');
const { randomInt } = require('node:crypto');
const {
  Events,  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, LabelBuilder,
  TextInputBuilder, TextInputStyle, StringSelectMenuBuilder, SlashCommandBuilder, MessageFlags,
  AttachmentBuilder, PermissionFlagsBits: P,
} = require('discord.js');
const { EmbedBuilder } = require('./embed');

// ============================================================
//  /giveaway en /end-giveaway
// ============================================================
const GIVEAWAY_CHANNEL_ID = '1541340304882409492'; // hier komen de giveaways
const ALLOWED = ['1508113881158123623', '1057307298894196756']; // wie de commando's mag gebruiken (gebruikers- of rol-ID)
const COLOR = '#FFFFFF';
const BANNER_FILE = 'motion-visuals-banner.png';
const BANNER_PATH = path.join(__dirname, '..', 'assets', BANNER_FILE);
const DATA_FILE = path.join(__dirname, '..', 'data', 'giveaways.json');
const CHECK_EVERY = 15 * 1000; // elke 15 seconden kijken of er een giveaway moet eindigen

const commands = [
  new SlashCommandBuilder().setName('giveaway').setDescription('Start een giveaway')
    .setDefaultMemberPermissions(P.Administrator).toJSON(),
  new SlashCommandBuilder().setName('end-giveaway').setDescription('Stop een giveaway nu en trek de winnaar(s)')
    .setDefaultMemberPermissions(P.Administrator).toJSON(),
];

// ---------- Opslag (blijft bewaard na een herstart) ----------
function load() {
  try { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { return {}; }
}
function save(data) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}
let giveaways = load(); // { [messageId]: { prize, description, winners, endsAt, hostId, channelId, entrants: [], ended } }
const active = () => Object.entries(giveaways).filter(([, g]) => !g.ended);

// ---------- Helpers ----------
const canUse = (interaction) => ALLOWED.includes(interaction.user.id)
  || ALLOWED.some((id) => interaction.member?.roles?.cache?.has(id));

// "1d 2h 30m", "45m", "2u", "1w" -> milliseconden
function parseDuration(text) {
  const units = { s: 1e3, m: 60e3, h: 3600e3, u: 3600e3, d: 86400e3, w: 604800e3 };
  let total = 0;
  const parts = text.toLowerCase().replace(/\s+/g, '').match(/\d+[smhudw]/g);
  if (!parts || parts.join('') !== text.toLowerCase().replace(/\s+/g, '')) return null;
  for (const p of parts) total += parseInt(p, 10) * units[p.slice(-1)];
  return total > 0 ? total : null;
}

function pickWinners(entrants, count) {
  const pool = [...entrants];
  const winners = [];
  while (pool.length && winners.length < count) winners.push(pool.splice(randomInt(pool.length), 1)[0]);
  return winners;
}

function giveawayEmbed(g, ended = false) {
  const ts = Math.floor(g.endsAt / 1000);
  return new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(ended ? '🎉  GIVEAWAY AFGELOPEN' : '🎉  GIVEAWAY')
    .setDescription([
      `## ${g.prize}`,
      g.description || null,
      '',
      ended ? `**Geëindigd** <t:${ts}:R>` : `**Eindigt** <t:${ts}:R> (<t:${ts}:f>)`,
      `**Winnaars** ${g.winners}`,
      `**Deelnemers** ${g.entrants.length}`,
      `**Gehost door** <@${g.hostId}>`,
      '',
      ended ? null : 'Klik op **🎉 Meedoen** om mee te doen!',
    ].filter((x) => x !== null).join('\n'))
    .setImage(`attachment://${BANNER_FILE}`) // banner zit als bijlage bij het giveaway-bericht
    .setTimestamp(g.endsAt);
}

function joinRow(disabled = false) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('giveaway_join').setLabel('Meedoen').setEmoji('🎉')
      .setStyle(ButtonStyle.Secondary).setDisabled(disabled),
  );
}

// ---------- Giveaway starten ----------
function openForm(interaction) {
  return interaction.showModal(new ModalBuilder()
    .setCustomId('giveaway_modal')
    .setTitle('🎉 Giveaway starten')
    .addLabelComponents(
      new LabelBuilder().setLabel('Prijs').setTextInputComponent(
        new TextInputBuilder().setCustomId('prize').setStyle(TextInputStyle.Short).setMaxLength(200).setRequired(true)),
      new LabelBuilder().setLabel('Duur').setDescription('Bijvoorbeeld 30m, 2h, 1d of 1d 12h').setTextInputComponent(
        new TextInputBuilder().setCustomId('duration').setStyle(TextInputStyle.Short).setPlaceholder('1d').setMaxLength(30).setRequired(true)),
      new LabelBuilder().setLabel('Aantal winnaars').setTextInputComponent(
        new TextInputBuilder().setCustomId('winners').setStyle(TextInputStyle.Short).setValue('1').setMaxLength(2).setRequired(true)),
      new LabelBuilder().setLabel('Beschrijving (optioneel)').setTextInputComponent(
        new TextInputBuilder().setCustomId('description').setStyle(TextInputStyle.Paragraph).setMaxLength(1000).setRequired(false)),
    ));
}

async function startGiveaway(interaction) {
  const prize = interaction.fields.getTextInputValue('prize').trim();
  const duration = parseDuration(interaction.fields.getTextInputValue('duration'));
  const winners = parseInt(interaction.fields.getTextInputValue('winners'), 10);
  const description = interaction.fields.getTextInputValue('description')?.trim() || '';

  if (!duration) return interaction.reply({ content: '❌ Ongeldige duur. Gebruik bijvoorbeeld `30m`, `2h`, `1d` of `1d 12h`.', flags: MessageFlags.Ephemeral });
  if (!(winners >= 1 && winners <= 50)) return interaction.reply({ content: '❌ Het aantal winnaars moet tussen 1 en 50 liggen.', flags: MessageFlags.Ephemeral });

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const channel = await interaction.client.channels.fetch(GIVEAWAY_CHANNEL_ID);
  const g = { prize, description, winners, endsAt: Date.now() + duration, hostId: interaction.user.id, channelId: channel.id, entrants: [], ended: false };
  const msg = await channel.send({
    embeds: [giveawayEmbed(g)],
    components: [joinRow()],
    files: [new AttachmentBuilder(BANNER_PATH, { name: BANNER_FILE })],
  });
  giveaways[msg.id] = g;
  save(giveaways);
  await interaction.editReply(`✅ Giveaway gestart: ${msg.url}`);
  console.log(`[giveaway] ${interaction.user.tag} startte "${prize}"`);
}

// ---------- Meedoen / uitstappen ----------
async function toggleJoin(interaction) {
  const g = giveaways[interaction.message.id];
  if (!g || g.ended) return interaction.reply({ content: '❌ Deze giveaway is al afgelopen.', flags: MessageFlags.Ephemeral });

  const i = g.entrants.indexOf(interaction.user.id);
  if (i === -1) g.entrants.push(interaction.user.id);
  else g.entrants.splice(i, 1);
  save(giveaways);

  await interaction.update({ embeds: [giveawayEmbed(g)] });
  await interaction.followUp({
    content: i === -1 ? '🎉 Je doet mee! Veel succes.' : '👋 Je doet niet meer mee. Klik nog een keer om weer mee te doen.',
    flags: MessageFlags.Ephemeral,
  });
}

// ---------- Giveaway beëindigen ----------
async function endGiveaway(client, messageId) {
  const g = giveaways[messageId];
  if (!g || g.ended) return null;
  g.ended = true;
  g.endsAt = Math.min(g.endsAt, Date.now());
  const winners = pickWinners(g.entrants, g.winners);
  g.winnerIds = winners;
  save(giveaways);

  const channel = await client.channels.fetch(g.channelId);
  const original = await channel.messages.fetch(messageId).catch(() => null);
  if (original) await original.edit({ embeds: [giveawayEmbed(g, true)], components: [joinRow(true)] }).catch(() => null);

  const result = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle('🏆  UITSLAG GIVEAWAY')
    .setDescription([
      `## ${g.prize}`,
      '',
      winners.length
        ? `**${winners.length === 1 ? 'Winnaar' : 'Winnaars'}**\n${winners.map((id) => `🎉 <@${id}>`).join('\n')}`
        : '😕 Er deed niemand mee, dus er is geen winnaar.',
      '',
      `**Deelnemers** ${g.entrants.length}`,
      `**Gehost door** <@${g.hostId}>`,
      original ? `\n[Naar de giveaway](${original.url})` : null,
    ].filter((x) => x !== null).join('\n'))
    .setImage(`attachment://${BANNER_FILE}`)
    .setTimestamp();

  await channel.send({
    content: winners.length ? `🎉 Gefeliciteerd ${winners.map((id) => `<@${id}>`).join(' ')}!` : undefined,
    embeds: [result],
    files: [new AttachmentBuilder(BANNER_PATH, { name: BANNER_FILE })],
    allowedMentions: { users: winners },
  });
  console.log(`[giveaway] "${g.prize}" afgelopen, ${winners.length} winnaar(s) uit ${g.entrants.length} deelnemers`);
  return g;
}

async function handleEndCommand(interaction) {
  const list = active();
  if (!list.length) return interaction.reply({ content: 'Er loopt op dit moment geen giveaway.', flags: MessageFlags.Ephemeral });

  if (list.length === 1) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const g = await endGiveaway(interaction.client, list[0][0]);
    return interaction.editReply(`✅ Giveaway **${g.prize}** is gestopt en de uitslag is geplaatst.`);
  }

  // Meerdere giveaways tegelijk: laten kiezen welke
  const menu = new StringSelectMenuBuilder()
    .setCustomId('giveaway_end_select')
    .setPlaceholder('Kies welke giveaway je wilt stoppen')
    .addOptions(list.slice(0, 25).map(([id, g]) => ({
      label: g.prize.slice(0, 100),
      description: `${g.entrants.length} deelnemers`,
      value: id,
    })));
  return interaction.reply({ components: [new ActionRowBuilder().addComponents(menu)], flags: MessageFlags.Ephemeral });
}

// ---------- Interacties afhandelen ----------
async function handleInteraction(interaction) {
  try {
    if (interaction.isChatInputCommand() && ['giveaway', 'end-giveaway'].includes(interaction.commandName)) {
      if (!canUse(interaction)) {
        return interaction.reply({ content: '❌ Je mag dit commando niet gebruiken.', flags: MessageFlags.Ephemeral });
      }
      if (interaction.commandName === 'giveaway') await openForm(interaction);
      else await handleEndCommand(interaction);
    } else if (interaction.isModalSubmit() && interaction.customId === 'giveaway_modal') {
      await startGiveaway(interaction);
    } else if (interaction.isButton() && interaction.customId === 'giveaway_join') {
      await toggleJoin(interaction);
    } else if (interaction.isStringSelectMenu() && interaction.customId === 'giveaway_end_select') {
      if (!canUse(interaction)) return;
      await interaction.update({ content: '⏳ Giveaway wordt gestopt...', components: [] });
      const g = await endGiveaway(interaction.client, interaction.values[0]);
      await interaction.editReply(g ? `✅ Giveaway **${g.prize}** is gestopt en de uitslag is geplaatst.` : 'Die giveaway was al afgelopen.');
    }
  } catch (e) {
    console.error('[giveaway]', e);
    const msg = { content: `❌ Er ging iets mis: ${e.message}`, flags: MessageFlags.Ephemeral };
    try {
      if (interaction.deferred || interaction.replied) await interaction.followUp(msg);
      else await interaction.reply(msg);
    } catch { /* niks */ }
  }
}

module.exports = (client) => {
  client.on(Events.InteractionCreate, handleInteraction);
  // Giveaways automatisch laten eindigen (ook na een herstart)
  client.once(Events.ClientReady, () => {
    setInterval(() => {
      for (const [id, g] of active()) {
        if (g.endsAt <= Date.now()) endGiveaway(client, id).catch((e) => console.error('[giveaway]', e.message));
      }
    }, CHECK_EVERY);
  });
};
module.exports.commands = commands;
module.exports.parseDuration = parseDuration;
