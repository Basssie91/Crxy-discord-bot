const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const config = require('../../config');

/** Vraagt het Pterodactyl-paneel van de host om de server te herstarten. */
async function restartViaPanel() {
  const url = `${config.panelUrl.replace(/\/+$/, '')}/api/client/servers/${config.serverId}/power`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.bothostingApiKey}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ signal: 'restart' }),
  });
  if (!res.ok) throw new Error(`Paneel gaf status ${res.status} terug`);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('restart')
    .setDescription('Herstart de bot')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  async execute(interaction) {
    const viaPanel = Boolean(config.bothostingApiKey && config.panelUrl && config.serverId);

    if (!viaPanel) {
      // Zonder API-sleutel: de bot sluit zichzelf af. Panelen met crash-detectie
      // (zoals Pterodactyl) starten hem dan automatisch opnieuw op.
      await interaction.reply('🔄 Bot wordt herstart...');
      console.log(`Herstart aangevraagd door ${interaction.user.tag} (zonder API-sleutel).`);
      await interaction.client.destroy();
      process.exit(1);
    }

    await interaction.reply('🔄 Bot wordt herstart via het hostingpaneel...');
    console.log(`Herstart aangevraagd door ${interaction.user.tag}.`);
    try {
      await restartViaPanel();
    } catch (err) {
      console.error('Herstart via paneel mislukt:', err.message);
      await interaction.editReply(`❌ Herstarten mislukt: ${err.message}. Klopt BOTHOSTING_API_KEY, PANEL_URL en SERVER_ID?`);
    }
  },
};
