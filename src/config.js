require('dotenv').config({ quiet: true });

const config = {
  token: process.env.DISCORD_TOKEN,
  clientId: process.env.CLIENT_ID,
  guildId: process.env.GUILD_ID,
  welcomeChannelId: process.env.WELCOME_CHANNEL_ID || null,
  logChannelId: process.env.LOG_CHANNEL_ID || null,
  // Commando's automatisch registreren bij opstarten (handig op bothosting)
  autoDeploy: (process.env.AUTO_DEPLOY ?? 'true').toLowerCase() !== 'false',
  // Voor /restart via het hostingpaneel (Pterodactyl)
  bothostingApiKey: process.env.BOTHOSTING_API_KEY || null,
  panelUrl: process.env.PANEL_URL || null,
  serverId: process.env.SERVER_ID || null,
  color: 0x8b5cf6,
};

module.exports = config;
