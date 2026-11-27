require('dotenv').config({ quiet: true });
const { Client, Events, GatewayIntentBits, ActivityType } = require('discord.js');

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('DISCORD_TOKEN ontbreekt. Zet hem in .env of als variabele in je hostingpaneel.');
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, async (c) => {
  console.log(`✅ Online als ${c.user.tag}`);
  c.user.setActivity('Crxy', { type: ActivityType.Watching });

  // Oude slash-commando's opruimen, zodat ze niet meer in Discord verschijnen.
  await c.application.commands.set([]).catch(() => null);
  for (const guild of c.guilds.cache.values()) {
    await guild.commands.set([]).catch(() => null);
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
