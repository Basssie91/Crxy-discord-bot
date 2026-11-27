require('dotenv').config({ quiet: true });
const {
  Client, Events, GatewayIntentBits, ActivityType, SlashCommandBuilder, PermissionFlagsBits,
} = require('discord.js');

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('DISCORD_TOKEN ontbreekt. Zet hem in .env of als variabele in je hostingpaneel.');
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

// Het enige commando: /restart (alleen voor beheerders)
const commands = [
  new SlashCommandBuilder()
    .setName('restart')
    .setDescription('Herstart de bot')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .toJSON(),
];

client.once(Events.ClientReady, async (c) => {
  console.log(`✅ Online als ${c.user.tag}`);
  c.user.setActivity('Crxy', { type: ActivityType.Watching });

  // Commando's per server registreren (direct zichtbaar) en oude globale commando's opruimen.
  await c.application.commands.set([]).catch(() => null);
  for (const guild of c.guilds.cache.values()) {
    await guild.commands.set(commands).catch((err) => console.error(`Commando's registreren mislukt in ${guild.name}:`, err.message));
  }
});

// Ook registreren als de bot later aan een nieuwe server wordt toegevoegd.
client.on(Events.GuildCreate, (guild) => guild.commands.set(commands).catch(() => null));

// Herstart via de API van het bot-hosting.net-paneel (Pterodactyl).
// Het paneel stopt en start de bot dan zelf, zodat hij altijd weer aan gaat.
async function restartViaPanel() {
  const apiKey = process.env.BOTHOSTING_API_KEY;
  const panelUrl = (process.env.PANEL_URL || 'https://control.bot-hosting.net').replace(/\/+$/, '');
  // P_SERVER_UUID wordt automatisch door het paneel ingesteld; SERVER_ID kan het overschrijven.
  const serverId = process.env.SERVER_ID || process.env.P_SERVER_UUID;

  if (!apiKey) throw new Error('BOTHOSTING_API_KEY is niet ingesteld');
  if (!apiKey.startsWith('ptlc_')) throw new Error('de API-sleutel moet uit het paneel komen (begint met ptlc_)');
  if (!serverId) throw new Error('SERVER_ID is niet ingesteld');

  const res = await fetch(`${panelUrl}/api/client/servers/${serverId}/power`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ signal: 'restart' }),
  });
  if (!res.ok) throw new Error(`het paneel gaf status ${res.status} (${await res.text().catch(() => '')})`);
}

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== 'restart') return;

  await interaction.reply('🔄 Bot wordt herstart...').catch(() => null);
  console.log(`Herstart aangevraagd door ${interaction.user.tag}`);

  try {
    await restartViaPanel();
    console.log('Herstart aangevraagd bij het paneel.');
  } catch (err) {
    console.error(`Herstart via paneel mislukt: ${err.message}`);
    await interaction
      .editReply(`❌ Herstarten mislukt: ${err.message}. Herstart de bot via het paneel.`)
      .catch(() => null);
  }
});

process.on('unhandledRejection', (err) => console.error('Onverwerkte fout:', err));

client.login(token).catch((err) => {
  if (/disallowed intents/i.test(err.message)) {
    console.error('Inloggen mislukt: de bot vraagt om een intent die uit staat in de Developer Portal (Bot -> Privileged Gateway Intents).');
  } else if (/invalid token/i.test(err.message) || err.code === 'TokenInvalid') {
    console.error('Inloggen mislukt: je DISCORD_TOKEN is ongeldig.');
  } else {
    console.error('Inloggen mislukt:', err.message);
  }
  process.exit(1);
});
