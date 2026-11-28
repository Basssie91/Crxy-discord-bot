const path = require('node:path');
const {
  Events, AttachmentBuilder,  ModalBuilder, LabelBuilder, TextInputBuilder, TextInputStyle, UserSelectMenuBuilder,
  SlashCommandBuilder, MessageFlags, PermissionFlagsBits: P,
} = require('discord.js');
const { EmbedBuilder } = require('./embed');

// ============================================================
//  /recent-crxy, /recent-jg en /recent-jelmer: een recente edit posten
// ============================================================
const RECENT_CHANNEL_ID = '1541326418687033454'; // hier komen de embeds
const STAFF_ROLE_ID = '1506925197880590408'; // wie de commando's mag gebruiken (plus beheerders)
const ALLOWED = ['1508113881158123623', '1057307298894196756']; // mogen het ook (gebruikers- of rol-ID)
const COLOR = '#FFFFFF';

const EDITORS = {
  'recent-crxy': { name: 'Crxy', madeBy: '1129723940630171708', banner: 'crxy-recent-banner.png' },
  'recent-jg': { name: 'Jg_0455', madeBy: '1324460712722174034', banner: 'jg-recent-banner.png' },
  'recent-jelmer': { name: 'Jelmer', madeBy: '1252606373653647401', banner: 'jelmer-recent-banner.png' },
};

const commands = Object.entries(EDITORS).map(([name, e]) => new SlashCommandBuilder()
  .setName(name)
  .setDescription(`Post een recente edit van ${e.name}`)
  .toJSON());

// YouTube-video-ID uit een link halen (watch, youtu.be, shorts, embed, live)
function youtubeId(url) {
  const m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/i);
  return m ? m[1] : null;
}

// Beste beschikbare thumbnail kiezen (maxres bestaat niet bij elke video)
async function youtubeThumbnail(id) {
  const maxres = `https://img.youtube.com/vi/${id}/maxresdefault.jpg`;
  try {
    const res = await fetch(maxres, { method: 'HEAD', signal: AbortSignal.timeout(5000) });
    if (res.ok) return maxres;
  } catch { /* val terug op hqdefault */ }
  return `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
}

const isTeam = (member) => member.roles.cache.has(STAFF_ROLE_ID) || member.permissions.has(P.Administrator)
  || ALLOWED.includes(member.id) || ALLOWED.some((id) => member.roles.cache.has(id));

function openForm(interaction) {
  const modal = new ModalBuilder()
    .setCustomId(`recent_modal:${interaction.commandName}`)
    .setTitle(`Recente edit ${EDITORS[interaction.commandName].name}`.slice(0, 45))
    .addLabelComponents(
      new LabelBuilder()
        .setLabel('Titel van de edit')
        .setTextInputComponent(new TextInputBuilder()
          .setCustomId('titel').setStyle(TextInputStyle.Short).setMaxLength(200).setRequired(true)),
      new LabelBuilder()
        .setLabel('Made for')
        .setDescription('Voor wie is de edit gemaakt?')
        .setUserSelectMenuComponent(new UserSelectMenuBuilder()
          .setCustomId('madefor').setMinValues(1).setMaxValues(1).setRequired(true)),
      new LabelBuilder()
        .setLabel('Link (YouTube)')
        .setDescription('De thumbnail van de video wordt automatisch toegevoegd.')
        .setTextInputComponent(new TextInputBuilder()
          .setCustomId('url').setStyle(TextInputStyle.Short).setPlaceholder('https://youtu.be/...').setRequired(true)),
    );
  return interaction.showModal(modal);
}

async function postRecent(interaction) {
  const editor = EDITORS[interaction.customId.split(':')[1]];
  if (!editor) return;
  const title = interaction.fields.getTextInputValue('titel').trim();
  const url = interaction.fields.getTextInputValue('url').trim();
  const madeFor = interaction.fields.getSelectedUsers('madefor')?.first();

  if (!/^https?:\/\//i.test(url)) {
    return interaction.reply({ content: '❌ De link moet beginnen met `https://`.', flags: MessageFlags.Ephemeral });
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(title)
    .setURL(url)
    // Onder elkaar, in de beschrijving: dat oogt rustiger dan losse velden
    .setDescription([
      `**Made for:** ${madeFor ? `${madeFor}` : 'Onbekend'}`,
      `**Made by:** <@${editor.madeBy}>`,
    ].join('\n'))
    .setTimestamp();

  const id = youtubeId(url);
  if (id) embed.setImage(await youtubeThumbnail(id));

  const channel = await interaction.client.channels.fetch(RECENT_CHANNEL_ID);
  const msg = await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
  // Banner als apart bericht onder de embed
  await channel.send({ files: [new AttachmentBuilder(path.join(__dirname, '..', 'assets', editor.banner), { name: editor.banner })] });
  await interaction.editReply(`✅ Geplaatst in ${channel}: ${msg.url}${id ? '' : '\n⚠️ Geen YouTube-link herkend, dus geen thumbnail.'}`);
  console.log(`[recent] ${interaction.user.tag} plaatste "${title}" (${editor.name})`);
}

async function handleInteraction(interaction) {
  try {
    if (interaction.isChatInputCommand() && EDITORS[interaction.commandName]) {
      if (!isTeam(interaction.member)) {
        return interaction.reply({ content: '❌ Alleen staff kan dit commando gebruiken.', flags: MessageFlags.Ephemeral });
      }
      await openForm(interaction);
    } else if (interaction.isModalSubmit() && interaction.customId.startsWith('recent_modal:')) {
      await postRecent(interaction);
    }
  } catch (e) {
    console.error('[recent]', e);
    const msg = { content: `❌ Er ging iets mis: ${e.message}`, flags: MessageFlags.Ephemeral };
    try {
      if (interaction.deferred || interaction.replied) await interaction.editReply(msg);
      else await interaction.reply(msg);
    } catch { /* niks */ }
  }
}

module.exports = (client) => client.on(Events.InteractionCreate, handleInteraction);
module.exports.commands = commands;
