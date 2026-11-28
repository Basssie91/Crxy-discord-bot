const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const {
  Events,  ActionRowBuilder, StringSelectMenuBuilder, MessageFlags,
} = require('discord.js');
const { EmbedBuilder } = require('./embed');

// ============================================================
//  To-do-list: getypte zinnen komen in één embed
// ============================================================
const TODO_CHANNEL_ID = '1575959406288306388';
const ALLOWED = ['1508113881158123623', '1057307298894196756']; // mogen op "Toegevoegd" drukken (gebruikers- of rol-ID)
const COLOR = '#FFFFFF';
const TITLE = '📝  TO-DO-LIST';
const DATA_FILE = path.join(__dirname, '..', 'data', 'todo.json');
const MAX_LENGTH = 200; // max. tekens per punt
const PING_ROLE_ID = '1506925197880590408'; // wordt getagd in het to-do-bericht

// ---------- Opslag (blijft bewaard na een herstart) ----------
function load() {
  try { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { return { panelId: null, items: [] }; }
}
function save() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2));
}
const state = load(); // { panelId, items: [{ id, text, userId, createdAt }] }

const canUse = (interaction) => ALLOWED.includes(interaction.user.id)
  || ALLOWED.some((id) => interaction.member?.roles?.cache?.has(id));

// ---------- Paneel opbouwen ----------
function panelPayload() {
  let list = state.items.map((it, i) => `**${i + 1}.** ${it.text}\n-# ingestuurd door <@${it.userId}>`).join('\n');
  if (list.length > 3800) list = `${list.slice(0, 3800)}\n…`;

  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(TITLE)
    .setDescription(list || '*De lijst is leeg. Typ een zin in dit kanaal om hem toe te voegen.*')
    .setFooter({ text: `${state.items.length} open punt(en) • Typ een zin in dit kanaal om iets toe te voegen` });

  const components = [];
  if (state.items.length) {
    const options = state.items.slice(0, 25).map((it, i) => ({
      label: `${i + 1}. ${it.text}`.slice(0, 100),
      value: it.id,
    }));
    const menu = (id, placeholder) => new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(id)
        .setPlaceholder(placeholder)
        .setMinValues(1)
        .setMaxValues(options.length)
        .addOptions(options),
    );
    components.push(menu('todo_done', '✅ Toegevoegd: kies wat klaar is'));
    components.push(menu('todo_remove', '🗑️ Verwijderen: kies wat niet goed is'));
  }
  return {
    content: `<@&${PING_ROLE_ID}> Hier kun je dingen zetten die je wilt toevoegen. Typ gewoon je idee in dit kanaal! ✍️`,
    embeds: [embed],
    components,
    allowedMentions: { roles: [PING_ROLE_ID] },
  };
}

// Paneel bijwerken, of opnieuw plaatsen als het weg is
async function refreshPanel(client) {
  const channel = await client.channels.fetch(TODO_CHANNEL_ID);
  let panel = state.panelId ? await channel.messages.fetch(state.panelId).catch(() => null) : null;
  if (!panel) {
    const recent = await channel.messages.fetch({ limit: 50 }).catch(() => null);
    panel = recent?.find((m) => m.author.id === client.user.id && m.embeds[0]?.title === TITLE) ?? null;
  }
  if (panel) {
    await panel.edit(panelPayload());
  } else {
    panel = await channel.send(panelPayload());
  }
  if (state.panelId !== panel.id) { state.panelId = panel.id; save(); }
}

// ---------- Nieuwe zin in het kanaal ----------
// Zin opslaan en het bericht weghalen. Geeft true terug als hij op de lijst kwam.
async function addFromMessage(message) {
  const text = message.content.trim().replace(/\s+/g, ' ');
  await message.delete().catch(() => null);
  if (!text) return false;

  if (text.length > MAX_LENGTH) {
    const warn = await message.channel.send(`❌ ${message.author}, je punt is te lang (max. ${MAX_LENGTH} tekens).`);
    setTimeout(() => warn.delete().catch(() => null), 6000);
    return false;
  }

  state.items.push({ id: randomUUID().slice(0, 8), text, userId: message.author.id, createdAt: message.createdTimestamp });
  save();
  console.log(`[todo] ${message.author.tag} voegde toe: ${text}`);
  return true;
}

async function onMessage(message) {
  if (message.channelId !== TODO_CHANNEL_ID || message.author.bot || message.system) return;
  if (!(await addFromMessage(message))) return;
  await refreshPanel(message.client);

  const ok = await message.channel.send({ content: `✅ ${message.author}, je punt staat op de lijst.`, allowedMentions: { users: [message.author.id] } });
  setTimeout(() => ok.delete().catch(() => null), 5000);
}

// Bij het opstarten: zinnen die getypt zijn terwijl de bot offline was alsnog toevoegen
async function catchUp(client) {
  const channel = await client.channels.fetch(TODO_CHANNEL_ID);
  const recent = await channel.messages.fetch({ limit: 100 });
  const missed = [...recent.filter((m) => !m.author.bot && !m.system).values()]
    .sort((a, b) => a.createdTimestamp - b.createdTimestamp);
  let added = 0;
  for (const m of missed) if (await addFromMessage(m)) added++;
  if (added) {
    const note = await channel.send(`✅ ${added} punt(en) die getypt zijn terwijl de bot offline was, staan nu op de lijst.`);
    setTimeout(() => note.delete().catch(() => null), 10000);
    console.log(`[todo] ${added} gemiste punt(en) toegevoegd`);
  }
}

// ---------- "Toegevoegd" of "Verwijderen" gekozen ----------
const ACTIONS = {
  todo_done: {
    title: '✅ Je punt is toegevoegd!',
    text: 'Bedankt voor je idee! 💙',
    log: 'vinkte af',
  },
  todo_remove: {
    title: '🗑️ Je punt is verwijderd',
    text: 'Je punt is niet op de lijst gezet. Heb je vragen? Stel ze gerust aan het team.',
    log: 'verwijderde',
  },
};

async function onChoose(interaction) {
  const action = ACTIONS[interaction.customId];
  if (!canUse(interaction)) {
    return interaction.reply({ content: '❌ Je mag de to-do-list niet aanpassen.', flags: MessageFlags.Ephemeral });
  }
  const chosen = state.items.filter((it) => interaction.values.includes(it.id));
  state.items = state.items.filter((it) => !interaction.values.includes(it.id));
  save();
  await interaction.update(panelPayload());

  for (const it of chosen) {
    const user = await interaction.client.users.fetch(it.userId).catch(() => null);
    await user?.send({
      embeds: [new EmbedBuilder()
        .setColor(COLOR)
        .setTitle(action.title)
        .setDescription(`> ${it.text}\n\n${action.text}`)
        .setFooter({ text: interaction.guild?.name ?? 'To-do-list' })
        .setTimestamp()],
    }).catch(() => console.log(`[todo] Kon ${it.userId} geen DM sturen (DM's staan uit)`));
  }
  console.log(`[todo] ${interaction.user.tag} ${action.log} ${chosen.length} punt(en)`);
}

module.exports = (client) => {
  client.once(Events.ClientReady, async () => {
    await catchUp(client).catch((e) => console.warn('[todo] Kon gemiste punten niet ophalen:', e.message));
    refreshPanel(client).catch((e) => console.warn('[todo] Kon to-do-list niet plaatsen:', e.message));
  });
  client.on(Events.MessageCreate, (m) => onMessage(m).catch((e) => console.error('[todo]', e)));
  client.on(Events.InteractionCreate, async (interaction) => {
    if (!interaction.isStringSelectMenu() || !ACTIONS[interaction.customId]) return;
    try {
      await onChoose(interaction);
    } catch (e) {
      console.error('[todo]', e);
      const msg = { content: '❌ Er ging iets mis. Probeer het opnieuw.', flags: MessageFlags.Ephemeral };
      if (interaction.deferred || interaction.replied) await interaction.followUp(msg).catch(() => null);
      else await interaction.reply(msg).catch(() => null);
    }
  });
};
