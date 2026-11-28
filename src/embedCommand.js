const fs = require('node:fs');
const path = require('node:path');
const {
  Events, ModalBuilder, LabelBuilder, TextInputBuilder, TextInputStyle, ChannelSelectMenuBuilder, ChannelType,
  SlashCommandBuilder, MessageFlags, AttachmentBuilder,
} = require('discord.js');
const { EmbedBuilder } = require('./embed');

// ============================================================
//  /embed: zelf een embed maken via een formulier
// ============================================================
const ALLOWED = ['1057307298894196756', '1508113881158123623', '1519379761737109686']; // alleen deze mogen het gebruiken (gebruikers- of rol-ID)
const BANNER_FILE = 'motion-visuals-banner.png';
const BANNER_PATH = path.join(__dirname, '..', 'assets', BANNER_FILE);
const LOGO_FILE = 'logo.png'; // zet het logo in assets/logo.png
const LOGO_PATH = path.join(__dirname, '..', 'assets', LOGO_FILE);

const command = new SlashCommandBuilder()
  .setName('embed')
  .setDescription('Maak een embed en stuur hem naar een kanaal')
  .toJSON(); // zichtbaar voor iedereen; de bot controleert zelf wie het mag gebruiken

const canUse = (interaction) => ALLOWED.includes(interaction.user.id)
  || ALLOWED.some((id) => interaction.member?.roles?.cache?.has(id));

function openForm(interaction) {
  return interaction.showModal(new ModalBuilder()
    .setCustomId('embed_modal')
    .setTitle('📝 Embed maken')
    .addLabelComponents(
      new LabelBuilder().setLabel('Titel').setTextInputComponent(
        new TextInputBuilder().setCustomId('titel').setStyle(TextInputStyle.Short).setMaxLength(256).setRequired(true)),
      new LabelBuilder().setLabel('Link (optioneel)').setDescription('Met een link wordt de titel blauw en klikbaar.').setTextInputComponent(
        new TextInputBuilder().setCustomId('link').setStyle(TextInputStyle.Short).setPlaceholder('https://...').setRequired(false)),
      new LabelBuilder().setLabel('Omschrijving (optioneel)').setTextInputComponent(
        new TextInputBuilder().setCustomId('omschrijving').setStyle(TextInputStyle.Paragraph).setMaxLength(4000).setRequired(false)),
      new LabelBuilder().setLabel('Kanaal').setDescription('In welk kanaal moet de embed komen?').setChannelSelectMenuComponent(
        new ChannelSelectMenuBuilder().setCustomId('kanaal')
          .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
          .setMinValues(1).setMaxValues(1).setRequired(true)),
    ));
}

async function sendEmbed(interaction) {
  const title = interaction.fields.getTextInputValue('titel').trim();
  const link = interaction.fields.getTextInputValue('link')?.trim() || '';
  const description = interaction.fields.getTextInputValue('omschrijving')?.trim() || '';
  const picked = interaction.fields.getSelectedChannels('kanaal')?.first();

  if (link && !/^https?:\/\/\S+$/i.test(link)) {
    return interaction.reply({ content: '❌ De link moet beginnen met `https://`.', flags: MessageFlags.Ephemeral });
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const embed = new EmbedBuilder()
    .setColor('#010101') // zwart, net als de ticket-logs
    .setTitle(title)
    .setImage(`attachment://${BANNER_FILE}`);
  if (link) embed.setURL(link);
  const files = [new AttachmentBuilder(BANNER_PATH, { name: BANNER_FILE })];
  if (fs.existsSync(LOGO_PATH)) { // logo rechtsboven, als het bestand er is
    embed.setThumbnail(`attachment://${LOGO_FILE}`);
    files.push(new AttachmentBuilder(LOGO_PATH, { name: LOGO_FILE }));
  }
  if (description) embed.setDescription(description);

  const channel = await interaction.client.channels.fetch(picked.id);
  const msg = await channel.send({
    embeds: [embed],
    files,
    allowedMentions: { parse: [] },
  });
  await interaction.editReply(`✅ Embed geplaatst in ${channel}: ${msg.url}`);
  console.log(`[embed] ${interaction.user.tag} plaatste "${title}" in #${channel.name}`);
}

async function handleInteraction(interaction) {
  try {
    if (interaction.isChatInputCommand() && interaction.commandName === 'embed') {
      if (!canUse(interaction)) {
        return interaction.reply({ content: '❌ Je mag dit commando niet gebruiken.', flags: MessageFlags.Ephemeral });
      }
      await openForm(interaction);
    } else if (interaction.isModalSubmit() && interaction.customId === 'embed_modal') {
      await sendEmbed(interaction);
    }
  } catch (e) {
    console.error('[embed]', e);
    const msg = { content: `❌ Er ging iets mis: ${e.message}`, flags: MessageFlags.Ephemeral };
    try {
      if (interaction.deferred || interaction.replied) await interaction.editReply(msg);
      else await interaction.reply(msg);
    } catch { /* niks */ }
  }
}

module.exports = (client) => client.on(Events.InteractionCreate, handleInteraction);
module.exports.command = command;
