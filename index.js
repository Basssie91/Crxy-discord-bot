require('dotenv').config({ quiet: true });
const {
  Client, Events, GatewayIntentBits, SlashCommandBuilder, PermissionFlagsBits, MessageFlags,
} = require('discord.js');
const tickets = require('./src/tickets');
const recent = require('./src/recent');
const giveaways = require('./src/giveaways');
const todo = require('./src/todo');
const staffRole = require('./src/staffRole');
const serverLogs = require('./src/serverLogs');
const embedCommand = require('./src/embedCommand');
const renew = require('./src/renew');
const partners = require('./src/partners');
const autoRole = require('./src/autoRole');

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('DISCORD_TOKEN ontbreekt. Zet hem in .env of als variabele in je hostingpaneel.');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers, // nodig voor de automatische staff-rol (aanzetten in de Developer Portal!)
    GatewayIntentBits.GuildModeration, // nodig voor de ban/timeout/rollen-logs
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent, // nodig voor de to-do-list (aanzetten in de Developer Portal!)
  ],
});

// Slash-commando's: /restart (beheerders), /recent-crxy en /recent-jg (staff)
const commands = [
  ...recent.commands,
  ...giveaways.commands,
  ...tickets.commands,
  embedCommand.command,
  renew.command,
  new SlashCommandBuilder()
    .setName('restart')
    .setDescription('Herstart de bot')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .toJSON(),
];

tickets(client);
recent(client);
giveaways(client);
todo(client);
staffRole(client);
serverLogs(client);
embedCommand(client);
renew(client);
partners(client);
autoRole(client);

client.once(Events.ClientReady, async (c) => {
  console.log(`✅ Online als ${c.user.tag}`);

  // Commando's per server registreren (direct zichtbaar) en oude globale commando's opruimen.
  await c.application.commands.set([]).catch(() => null);
  for (const guild of c.guilds.cache.values()) {
    await guild.commands.set(commands).catch((err) => console.error(`Commando's registreren mislukt in ${guild.name}:`, err.message));
  }
});

// Ook registreren als de bot later aan een nieuwe server wordt toegevoegd.
client.on(Events.GuildCreate, (guild) => guild.commands.set(commands).catch(() => null));

// Herstart via de Bot-Hosting API (zelfde als de knop "Herstarten" in het paneel).
// Sleutel: omgevingsvariabele BOTHOSTING_API_KEY (bhk_..., recht deployments:power).
const DEPLOYMENT_ID = 'e005e756-67a4-483b-bccb-80db75bfe50d';

async function restartViaBotHosting() {
  const apiKey = process.env.BOTHOSTING_API_KEY;
  const deploymentId = process.env.DEPLOYMENT_ID || DEPLOYMENT_ID;
  if (!apiKey) throw new Error('BOTHOSTING_API_KEY ontbreekt');

  const res = await fetch(`https://bot-hosting.net/api/v1/deployments/${deploymentId}/power`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'restart' }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`);
}

// Wie /restart mag gebruiken: deze gebruikers-ID's of leden met deze rol-ID's.
const RESTART_ALLOWED = ['1508113881158123623', '1057307298894196756'];
const canRestart = (interaction) => RESTART_ALLOWED.includes(interaction.user.id)
  || RESTART_ALLOWED.some((id) => interaction.member?.roles?.cache?.has(id));

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== 'restart') return;

  if (!canRestart(interaction)) {
    await interaction.reply({ content: '❌ Je mag dit commando niet gebruiken.', flags: MessageFlags.Ephemeral }).catch(() => null);
    return;
  }

  // Alleen zichtbaar voor degene die /restart gebruikt
  await interaction.reply({ content: '🔄 Bot wordt herstart...', flags: MessageFlags.Ephemeral }).catch(() => null);
  console.log(`Herstart aangevraagd door ${interaction.user.tag}`);

  try {
    await restartViaBotHosting();
    console.log('Herstart aangevraagd bij Bot-Hosting.');
  } catch (err) {
    console.error(`Herstart via paneel mislukt: ${err.message}`);
    await interaction
      .editReply(`❌ Herstarten mislukt: ${err.message}. Klik zelf op **Herstarten** bij Bot-Hosting.`)
      .catch(() => null);
  }
});

process.on('unhandledRejection', (err) => console.error('Onverwerkte fout:', err));

// Bot-Hosting stuurt bij Herstarten/Stoppen een stopsignaal. De bot draait in de container als
// hoofdproces en negeert dat signaal anders, waardoor herstarten vastloopt. Dus: netjes afsluiten.
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.once(sig, async () => {
    console.log(`${sig} ontvangen, bot wordt afgesloten...`);
    await Promise.race([client.destroy(), new Promise((r) => setTimeout(r, 3000))]).catch(() => null);
    process.exit(0);
  });
}

client.login(token).catch((err) => {
  if (/disallowed intents/i.test(err.message)) {
    console.error('Inloggen mislukt: zet in de Developer Portal bij Bot -> Privileged Gateway Intents de "Server Members Intent" en de "Message Content Intent" aan.');
  } else if (/invalid token/i.test(err.message) || err.code === 'TokenInvalid') {
    console.error('Inloggen mislukt: je DISCORD_TOKEN is ongeldig.');
  } else {
    console.error('Inloggen mislukt:', err.message);
  }
  process.exit(1);
});
