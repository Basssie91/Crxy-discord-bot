// Maakt een HTML-transcript van een ticketkanaal (open het bestand in je browser).
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function fetchAllMessages(channel) {
  const all = [];
  let before;
  for (let i = 0; i < 50; i++) { // max. 5000 berichten
    const batch = await channel.messages.fetch({ limit: 100, before });
    if (!batch.size) break;
    all.push(...batch.values());
    before = batch.last().id;
    if (batch.size < 100) break;
  }
  return all.reverse();
}

async function buildTranscript(channel, info) {
  const messages = await fetchAllMessages(channel);
  const rows = messages.map((m) => {
    const time = new Date(m.createdTimestamp).toLocaleString('nl-NL', { timeZone: 'Europe/Amsterdam' });
    const parts = [];
    if (m.content) parts.push(`<div class="text">${esc(m.content).replace(/\n/g, '<br>')}</div>`);
    for (const e of m.embeds) {
      parts.push(`<div class="embed">${e.title ? `<b>${esc(e.title)}</b><br>` : ''}${esc(e.description ?? '').replace(/\n/g, '<br>')}${
        e.fields.map((f) => `<br><b>${esc(f.name)}:</b> ${esc(f.value)}`).join('')}</div>`);
    }
    for (const a of m.attachments.values()) parts.push(`<div class="file">📎 <a href="${esc(a.url)}">${esc(a.name)}</a></div>`);
    return `<div class="msg"><img src="${esc(m.author.displayAvatarURL({ size: 64 }))}"><div><div class="head"><span class="name">${
      esc(m.member?.displayName ?? m.author.username)}</span>${m.author.bot ? ' <span class="bot">BOT</span>' : ''} <span class="time">${esc(time)}</span></div>${parts.join('')}</div></div>`;
  }).join('\n');

  const html = `<!doctype html><html lang="nl"><head><meta charset="utf-8"><title>Transcript ${esc(channel.name)}</title>
<style>body{background:#313338;color:#dbdee1;font-family:system-ui,sans-serif;margin:0;padding:24px}
.info{background:#2b2d31;border-radius:8px;padding:16px;margin-bottom:20px}.info b{color:#fff}
.msg{display:flex;gap:12px;padding:8px 0}.msg img{width:40px;height:40px;border-radius:50%}
.name{color:#fff;font-weight:600}.time{color:#949ba4;font-size:12px}.bot{background:#5865f2;color:#fff;font-size:10px;padding:1px 4px;border-radius:3px}
.text{white-space:normal;word-break:break-word}.embed{border-left:4px solid #fff;background:#2b2d31;padding:8px 12px;margin-top:4px;border-radius:4px}
a{color:#00a8fc}</style></head><body>
<div class="info"><h2>🧾 Transcript #${esc(channel.name)}</h2>
<b>Soort:</b> ${esc(info.type)}<br><b>Geopend door:</b> ${esc(info.opener)}<br><b>Gesloten door:</b> ${esc(info.closer)}<br>
<b>Reden:</b> ${esc(info.reason)}<br><b>Berichten:</b> ${messages.length}</div>
${rows}
</body></html>`;
  return { html, count: messages.length };
}

module.exports = { buildTranscript };
