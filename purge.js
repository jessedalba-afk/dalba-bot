// Purge: when someone leaves / is kicked / banned, delete everything they posted.
// !purgegone (Jesse only): one-time sweep that deletes messages from everyone no longer in the server.
const { ChannelType, PermissionsBitField } = require('discord.js');

const SKIP = /mod-log|moderator-only/i; // keep mod records
const DAY = 86400e3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function textChannels(g) {
  const me = g.members.me;
  return [...g.channels.cache.values()].filter((c) =>
    (c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement || c.type === ChannelType.GuildVoice) &&
    !SKIP.test(c.name) && c.viewable &&
    c.permissionsFor(me)?.has([PermissionsBitField.Flags.ManageMessages, PermissionsBitField.Flags.ReadMessageHistory]));
}

// Walk a channel's history (newest -> oldest) and delete messages where shouldDelete(msg) is true.
async function sweepChannel(ch, shouldDelete, maxScan = 5000) {
  let before; let scanned = 0; let deleted = 0;
  while (scanned < maxScan) {
    const batch = await ch.messages.fetch({ limit: 100, ...(before ? { before } : {}) }).catch(() => null);
    if (!batch || !batch.size) break;
    scanned += batch.size; before = batch.last().id;
    const hits = [...batch.values()].filter((m) => shouldDelete(m));
    const fresh = hits.filter((m) => Date.now() - m.createdTimestamp < 13.5 * DAY);
    const old = hits.filter((m) => Date.now() - m.createdTimestamp >= 13.5 * DAY);
    if (fresh.length > 1) { const r = await ch.bulkDelete(fresh.map((m) => m.id), true).catch(() => null); deleted += r ? r.size : 0; }
    else if (fresh.length === 1) { if (await fresh[0].delete().then(() => true).catch(() => false)) deleted++; }
    for (const m of old) { if (await m.delete().then(() => true).catch(() => false)) deleted++; await sleep(1100); }
    if (batch.size < 100) break;
  }
  return deleted;
}

async function sweepThreads(ch, shouldDelete) {
  let n = 0;
  const act = await ch.threads?.fetchActive().catch(() => null);
  for (const t of act?.threads?.values() || []) n += await sweepChannel(t, shouldDelete, 2000);
  return n;
}

async function purgeAuthors(g, isGone) {
  const should = (m) => !m.author?.bot && !m.system && isGone(m.author?.id);
  let total = 0;
  for (const ch of textChannels(g)) {
    total += await sweepChannel(ch, should);
    if (ch.type === ChannelType.GuildText) total += await sweepThreads(ch, should);
  }
  return total;
}

module.exports = (client) => {
  const running = new Set();
  async function onGone(g, id, tag) {
    if (!g || !id || running.has(id)) return;
    running.add(id);
    try {
      const n = await purgeAuthors(g, (a) => a === id);
      console.log(`Purge: deleted ${n} messages from ${tag || id} (left/kicked/banned)`);
    } catch (e) { console.error('purge', e.message); } finally { running.delete(id); }
  }
  client.on('guildMemberRemove', (mem) => { onGone(mem.guild, mem.id, mem.user?.tag); });
  client.on('guildBanAdd', (ban) => { onGone(ban.guild, ban.user?.id, ban.user?.tag); });

  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    if ((m.content || '').trim().toLowerCase() !== '!purgegone') return;
    if (m.author.id !== m.guild.ownerId) return;
    await m.reply('🧹 Sweeping every channel for messages from people who left. This can take a while, I\'ll report back here.').catch(() => {});
    try {
      let members = null;
      for (let i = 0; i < 4 && !members; i++) {
        members = await m.guild.members.fetch().catch(async (e) => { const w = Number((e.message.match(/after ([\d.]+)/) || [])[1] || 20); await sleep((w + 2) * 1000); return null; });
      }
      if (!members) { members = m.guild.members.cache; if (members.size < m.guild.memberCount) return m.channel.send('Discord is rate limiting the member list right now. Try `!purgegone` again in a minute.').catch(() => {}); }
      const n = await purgeAuthors(m.guild, (a) => a && !members.has(a));
      m.channel.send(`🧹 Done. Deleted **${n}** messages from people who are no longer in the server.`).catch(() => {});
    } catch (e) { m.channel.send(`Purge hit an error: ${e.message}`).catch(() => {}); }
  });
};
