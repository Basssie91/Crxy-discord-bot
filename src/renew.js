const fs = require('node:fs');
const path = require('node:path');
const {
  Events, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, AttachmentBuilder, SlashCommandBuilder,
  PermissionFlagsBits: P,
} = require('discord.js');
const { EmbedBuilder } = require('./embed');

// ============================================================
//  /verlengen + herinnering om de gratis server bij Bot-Hosting te verlengen
//  (overgenomen uit management-bot)
// ============================================================
const OWNERS = ['1057307298894196756', '1129723940630171708']; // mogen /verlengen gebruiken
const REMIND = ['1129723940630171708']; // krijgen de herinnering in hun DM
const RENEW_URL = 'https://bot-hosting.net/a/billings';
const FIRST_AFTER = 3 * 24 * 60 * 60 * 1000; // 3 dagen na "Ik heb verlengd"
const REPEAT = 12 * 60 * 60 * 1000; // daarna elke 12 uur tot iemand op de knop klikt
const FILE = path.join(__dirname, '..', 'data', 'renewal.json');
const ASSETS = path.join(__dirname, '..', 'assets');
const BANNER_FILE = 'motion-visuals-banner.png';
const LOGO_FILE = 'logo.png';

const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return null; } };
const save = (v) => { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(v)); };
let state = load() ?? { lastRenewed: Date.now(), lastReminder: 0, nextAt: Date.now() + FIRST_AFTER };
if (!load()) save(state);

const ts = (ms, f = 'f') => `<t:${Math.floor(ms / 1000)}:${f}>`;
const nextReminder = () => Math.max(state.nextAt, state.lastReminder ? state.lastReminder + REPEAT : 0);
const isOwner = (id) => OWNERS.includes(id);

const command = new SlashCommandBuilder()
  .setName('verlengen')
  .setDescription('Verlengen bij Bot-Hosting en de teller opnieuw starten')
  .setDefaultMemberPermissions(P.Administrator)
  .toJSON();

// Logo (rechtsboven) en banner (onderaan) toevoegen aan een embed
function withBranding(embed) {
  const files = [new AttachmentBuilder(path.join(ASSETS, BANNER_FILE), { name: BANNER_FILE })];
  embed.setImage(`attachment://${BANNER_FILE}`);
  if (fs.existsSync(path.join(ASSETS, LOGO_FILE))) {
    embed.setThumbnail(`attachment://${LOGO_FILE}`);
    files.push(new AttachmentBuilder(path.join(ASSETS, LOGO_FILE), { name: LOGO_FILE }));
  }
  return { embeds: [embed], files };
}

const buttons = (withTest) => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setLabel('Verlengen').setEmoji('🔗').setStyle(ButtonStyle.Link).setURL(RENEW_URL),
  new ButtonBuilder().setCustomId('renew_done').setLabel('Ik heb verlengd').setEmoji('✅').setStyle(ButtonStyle.Success),
  ...(withTest ? [new ButtonBuilder().setCustomId('renew_test').setLabel('Herinnering nu sturen').setEmoji('📨').setStyle(ButtonStyle.Secondary)] : []),
);

// De herinnering-DM naar iedereen in REMIND
async function sendReminder(client) {
  let sent = 0;
  for (const id of REMIND) {
    const embed = new EmbedBuilder()
      .setColor('#FEE75C')
      .setTitle('🔔  Vergeet niet te verlengen!')
      .setDescription([
        'De gratis server van de **Motion Visuals-bot** bij **Bot-Hosting** moet verlengd worden, anders gaat de bot offline.',
        '',
        `Laatst verlengd: ${ts(state.lastRenewed)} (${ts(state.lastRenewed, 'R')})`,
        '',
        '1. Klik op **Verlengen** hieronder',
        '2. Klik op **Renew free plan** → **Renew for 4 days**',
        '3. Klik daarna hier op **✅ Ik heb verlengd**',
      ].join('\n'))
      .setTimestamp();
    try {
      const user = await client.users.fetch(id);
      await user.send({ ...withBranding(embed), components: [buttons(false)] });
      sent++;
    } catch (e) {
      console.warn(`[verlengen] Kon ${id} geen DM sturen:`, e.message);
    }
  }
  if (!sent) throw new Error('niemand kon een DM krijgen');
  return sent;
}

async function remind(client) {
  if (Date.now() < nextReminder()) return;
  try {
    await sendReminder(client);
    state.lastReminder = Date.now();
    save(state);
    console.log('[verlengen] Herinnering gestuurd');
  } catch (e) {
    console.warn('[verlengen] Kon herinnering niet sturen:', e.message);
  }
}

// /verlengen: status + knoppen (alleen zichtbaar voor jezelf)
function showStatus(interaction) {
  const next = nextReminder();
  const embed = new EmbedBuilder()
    .setColor('#010101')
    .setTitle('📅  Verlengen bij Bot-Hosting')
    .setDescription([
      `✅ Laatst verlengd: ${ts(state.lastRenewed)} (${ts(state.lastRenewed, 'R')})`,
      `🔔 Volgende herinnering: ${ts(next)} (${ts(next, 'R')})`,
      '',
      '1. Klik op **Verlengen** en kies **Renew free plan** → **Renew for 4 days**',
      '2. Klik daarna op **✅ Ik heb verlengd**: de teller begint dan opnieuw op 3 dagen',
    ].join('\n'));
  return interaction.reply({ ...withBranding(embed), components: [buttons(true)], flags: MessageFlags.Ephemeral });
}

async function handleInteraction(interaction) {
  if (interaction.isChatInputCommand() && interaction.commandName === 'verlengen') {
    if (!isOwner(interaction.user.id)) {
      return interaction.reply({ content: '❌ Alleen de eigenaar kan dit gebruiken.', flags: MessageFlags.Ephemeral });
    }
    return showStatus(interaction);
  }
  if (!interaction.isButton() || !['renew_done', 'renew_test'].includes(interaction.customId)) return;
  if (!isOwner(interaction.user.id)) {
    return interaction.reply({ content: '❌ Dit is niet voor jou.', flags: MessageFlags.Ephemeral });
  }

  if (interaction.customId === 'renew_test') {
    const ok = await sendReminder(interaction.client).then(() => true).catch(() => false);
    return interaction.reply({
      content: ok ? '📨 Herinnering gestuurd! De teller is niet veranderd.' : '❌ Kon geen DM sturen. Staan de DM\'s open?',
      flags: MessageFlags.Ephemeral,
    });
  }

  // "Ik heb verlengd": teller opnieuw starten
  state = { lastRenewed: Date.now(), lastReminder: 0, nextAt: Date.now() + FIRST_AFTER };
  save(state);
  const embed = new EmbedBuilder()
    .setColor('#57F287')
    .setTitle('✅  Verlengd!')
    .setDescription(`Top, bedankt ${interaction.user}! De volgende herinnering komt ${ts(state.nextAt)} (${ts(state.nextAt, 'R')}).`);
  await interaction.update({ ...withBranding(embed), components: [], attachments: [] });
  console.log(`[verlengen] Verlenging bevestigd door ${interaction.user.tag}`);
}

module.exports = (client) => {
  client.once(Events.ClientReady, () => {
    remind(client);
    setInterval(() => remind(client), 10 * 60 * 1000).unref();
    console.log(`[verlengen] Volgende herinnering rond ${new Date(nextReminder()).toLocaleString('nl-NL', { timeZone: 'Europe/Amsterdam' })}`);
  });
  client.on(Events.InteractionCreate, (i) => handleInteraction(i).catch((e) => {
    console.error('[verlengen]', e);
    if (!i.replied && !i.deferred) i.reply({ content: '❌ Er ging iets mis.', flags: MessageFlags.Ephemeral }).catch(() => {});
  }));
};
module.exports.command = command;
