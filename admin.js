// !clear ALL (must be capital ALL, admins only) wipes a channel. !clear 20 stays in index.js
const { PermissionsBitField, EmbedBuilder, AttachmentBuilder } = require('discord.js');
const fs = require('fs');
const path = require('path');
const GENERAL = '1581325173855092817';
const YT = 'https://www.youtube.com/@jessedalba';
const GOFUNDME = process.env.GOFUNDME_URL || 'https://gofund.me/1fa9c5264';

const isAdmin = (mem) => mem && (mem.id === mem.guild.ownerId || mem.permissions.has(PermissionsBitField.Flags.Administrator));
const isMod = (mem) => mem && (isAdmin(mem) || mem.permissions.has(PermissionsBitField.Flags.ManageMessages));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TWO_WEEKS = 14 * 24 * 3600e3 - 60e3;

module.exports = (client) => {
  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    const raw = (m.content || '').trim();

    if (!/^!clear\b/i.test(raw)) return;
    const arg = raw.split(/\s+/)[1] || '';

    if (arg === 'ALL') {
      if (!isAdmin(m.member)) return m.reply('Only admins can wipe a channel.').catch(() => {});
      const ch = m.channel; let deleted = 0; let old = 0;
      const status = await ch.send('🧹 Clearing this channel... (pinned messages are kept)').catch(() => null);
      for (let round = 0; round < 200; round++) {
        const batch = await ch.messages.fetch({ limit: 100 }).catch(() => null);
        if (!batch) break;
        const targets = batch.filter((x) => !x.pinned && x.id !== status?.id);
        if (!targets.size) break;
        const fresh = targets.filter((x) => Date.now() - x.createdTimestamp < TWO_WEEKS);
        const stale = targets.filter((x) => Date.now() - x.createdTimestamp >= TWO_WEEKS);
        if (fresh.size) { const r = await ch.bulkDelete(fresh, true).catch(() => null); deleted += r ? r.size : 0; }
        for (const x of stale.values()) { await x.delete().then(() => { deleted++; old++; }).catch(() => {}); await sleep(1100); }
        if (!fresh.size && !stale.size) break;
      }
      if (status) await status.edit(`🧹 Cleared **${deleted}** message${deleted === 1 ? '' : 's'}${old ? ` (${old} older than 2 weeks, one at a time)` : ''}. Pinned messages kept.`).catch(() => {});
      if (status) setTimeout(() => status.delete().catch(() => {}), 10000);
      if (ch.id === GENERAL) { // fresh general chat gets an intro
        const e = new EmbedBuilder().setColor(0x22c55e).setTitle('👋 FRESH START IN GENERAL')
          .setDescription([
            'General chat just got wiped clean. New chat, new energy. **Say hello** and tell us where you\'re from 👇',
            '',
            '🎥 **Support the channel:** watch, like and sub on YouTube. Every view helps me pay for building **The Keys**.',
            YT,
            '',
            '🎮 **Help fund The Keys:** every dollar on the GoFundMe goes straight into making the game.',
            GOFUNDME,
            '',
            'New here? `!help` for all the bot commands: casino, robberies, races, fishing, jobs and more.',
          ].join('\n'));
        await ch.send({ content: '@everyone', embeds: [e], allowedMentions: { parse: ['everyone'] } }).catch(() => {});
      }
      return;
    }
    if (arg.toLowerCase() === 'all') return m.reply('To wipe the whole channel it has to be capital letters: `!clear ALL`').catch(() => {});

  });
};

// ---------- PINKY PRISON: !pinky @user 1h reason  (mods) · pink name only, they can still talk · !unpinky @user ----------
const PINK = '🩷 Pinky Prison';
const parseDur = (t) => { const m = (t || '').match(/^(\d+)(m|h|d)$/i); if (!m) return null; return Number(m[1]) * { m: 60e3, h: 3600e3, d: 864e5 }[m[2].toLowerCase()]; };
const hm = (ms) => { const t = Math.ceil(ms / 60000); return t >= 1440 ? `${Math.floor(t / 1440)}d ${Math.floor((t % 1440) / 60)}h` : t >= 60 ? `${Math.floor(t / 60)}h ${t % 60}m` : `${t}m`; };
const pinkArt = () => { const f = fs.readdirSync(__dirname).filter((x) => /^pinky_\d+\.jpg$/.test(x)); return f.length ? new AttachmentBuilder(path.join(__dirname, require('./artdeck').next('pinky', f)), { name: 'pinky.jpg' }) : null; };
module.exports.pinky = (client) => {
  const load = () => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'pinky.json'), 'utf8')); } catch { return {}; } };
  const save = (d) => { try { fs.writeFileSync(path.join(__dirname, 'pinky.json'), JSON.stringify(d)); } catch {} };
  async function role(g) {
    let r = g.roles.cache.find((x) => x.name === PINK); if (!r) r = await g.roles.create({ name: PINK, colors: { primaryColor: 0xff69b4 }, hoist: true, reason: 'pinky prison' }).catch(() => null);
    // pink only shows if this role sits above their other colored roles (staff too): put it right under the bot's top role
    const top = g.members.me?.roles.highest; if (r && top && r.position < top.position - 1) await r.setPosition(top.position - 1).catch((e) => console.error('pinky role position', e.message));
    return r;
  }
  async function free(g, id, note) {
    const d = load(); delete d[id]; save(d);
    const mem = await g.members.fetch(id).catch(() => null); const r = g.roles.cache.find((x) => x.name === PINK);
    if (mem && r) await mem.roles.remove(r).catch(() => {});
    if (note) { const ch = g.channels.cache.find((c) => /general/i.test(c.name)); if (ch) ch.send({ content: note, allowedMentions: { parse: [] } }).catch(() => {}); }
  }
  client.once('ready', () => setInterval(async () => { const d = load(); for (const [id, v] of Object.entries(d)) if (Date.now() >= v.until) { const g = client.guilds.cache.get(v.g); if (g) await free(g, id, `🩷 <@${id}> served their time in **Pinky Prison**. Behave.`); } }, 60000));
  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    const parts = (m.content || '').trim().split(/\s+/); const c = (parts[0] || '').toLowerCase();
    if (c !== '!pinky' && c !== '!unpinky') return;
    if (!isMod(m.member)) return;
    // !pinky <person> <time> [reason] · person = @mention, name or ID · time = 30m / 2h / 1d / 2 hours / plain number = minutes
    const units = /^(m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days)$/i;
    const durOf = (a, b) => { const x = String(a || '').match(/^(\d+)\s*([a-z]*)$/i); if (!x) return null; let u = (x[2] || (units.test(b || '') ? b : '') || 'm').toLowerCase(); u = u[0]; return { ms: Number(x[1]) * ({ m: 60e3, h: 3600e3, d: 864e5 }[u] || 60e3), used: !x[2] && units.test(b || '') ? 2 : 1 }; };
    let t = m.mentions.members.first(); let rest = parts.slice(1).filter((p) => !/^<@!?\d+>$/.test(p));
    if (!t && rest.length) { // no @: match the name (can be several words) before the time
      const ti = rest.findIndex((p) => /^\d+[a-z]*$/i.test(p) && !/^\d{15,}$/.test(p)); const nameWords = ti === -1 ? rest.slice(0, 1) : rest.slice(0, ti); const q = nameWords.join(' ').toLowerCase().replace(/^@/, '');
      if (q) { await m.guild.members.fetch().catch(() => {}); const all = [...m.guild.members.cache.values()].filter((x) => !x.user.bot);
        t = all.find((x) => x.id === q) || all.find((x) => [x.displayName, x.user.username, x.user.globalName].some((n) => (n || '').toLowerCase() === q)) || all.find((x) => [x.displayName, x.user.username, x.user.globalName].some((n) => (n || '').toLowerCase().startsWith(q))) || null;
        if (t) rest = rest.slice(nameWords.length); }
    }
    if (!t || t.user.bot) return m.reply('`!pinky person time` like `!pinky Kevin 2h` or `!pinky @Kevin 30m talking trash` (30m / 2h / 1d) · `!unpinky person`').catch(() => {});
    if (c === '!unpinky') { await free(m.guild, t.id, `🩷 <@${t.id}> was let out of **Pinky Prison** early.`); return m.react('✅').catch(() => {}); }
    if (t.id === m.guild.ownerId) return m.reply('Can\'t put Jesse in Pinky Prison. Nice try.').catch(() => {});
    const dd = rest.length ? durOf(rest[0], rest[1]) : null; const dur = dd ? dd.ms : 3600e3; if (dd) rest = rest.slice(dd.used); const ms = Math.min(Math.max(dur, 60e3), 28 * 864e5);
    const reason = rest.join(' ') || 'being a jackass';
    const r = await role(m.guild); if (r) await t.roles.add(r).catch(() => {});
    const d = load(); d[t.id] = { until: Date.now() + ms, g: m.guild.id, reason }; save(d);
    const e = new EmbedBuilder().setColor(0xff69b4).setTitle('🩷 SENTENCED TO PINKY PRISON')
      .setDescription(`<@${t.id}> is going to **Pinky Prison** for **${hm(ms)}**.\nCharge: ${reason}\n\nPink name until then. Everyone knows what you did. 💅`);
    const a = pinkArt(); if (a) e.setImage('attachment://pinky.jpg');
    m.channel.send({ embeds: [e], files: a ? [a] : [], allowedMentions: { users: [t.id] } }).catch(() => {});
    m.delete().catch(() => {});
  });
};
