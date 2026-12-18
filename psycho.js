// GTA-style Mental State meter. Crimes raise it, it cools off over time.
// Your level's emoji shows next to your name (nickname suffix). !psycho [@user] shows the meter.
const fs = require('fs');
const path = require('path');
const { EmbedBuilder, AttachmentBuilder } = require('discord.js');

const LEVELS = [
  { min: 0, key: 'saint', emoji: '😇', name: 'Saint', line: 'Helps grandmas cross the street. Suspicious, honestly.' },
  { min: 3, key: 'chill', emoji: '🙂', name: 'Mostly Harmless', line: '"Borrowed" one lawn flamingo. Feels bad about it. Kind of.' },
  { min: 8, key: 'sketchy', emoji: '😬', name: 'Sketchy', line: 'Wears a trench coat in Florida. In July.' },
  { min: 15, key: 'unhinged', emoji: '🤪', name: 'Unhinged', line: 'Rode a shopping cart down the I-95 on-ramp holding a rotisserie chicken.' },
  { min: 25, key: 'floridaman', emoji: '🌴', name: 'Florida Man', line: 'Made the news twice this week. Both times with a raccoon.' },
  { min: 40, key: 'psychopath', emoji: '🔪', name: 'Psychopath', line: 'Cops see the name and just turn the cruiser around.' },
  { min: 60, key: 'unredeemable', emoji: '👹', name: 'UNREDEEMABLE', line: 'The priest left the confession booth. Miami is not safe.' },
];
const EMOJIS = LEVELS.map((l) => l.emoji);
const MAX = 80; const DECAY_MS = 4 * 3600e3; // -1 every 4 hours of good behavior
const CE = {}; // key -> '<:psy_key:id>'
const ce = (l) => CE[l.key] || l.emoji;
const levelOf = (p) => [...LEVELS].reverse().find((l) => p >= l.min);
const loadJ = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')); } catch { return d; } };
const saveJ = (f, v) => { try { fs.writeFileSync(path.join(__dirname, f), JSON.stringify(v)); } catch (e) { console.error('save', f, e.message); } };
const P = () => { const d = loadJ('psycho.json', {}); d.users ||= {}; return d; };
const cool = (u) => { const steps = Math.floor((Date.now() - (u.at || Date.now())) / DECAY_MS); if (steps > 0) { u.p = Math.max(0, u.p - steps); u.at = (u.at || Date.now()) + steps * DECAY_MS; } };
function art(key) { const f = fs.readdirSync(__dirname).filter((x) => new RegExp(`^psycho_${key}_\\d+\\.jpg$`).test(x)); return f.length ? new AttachmentBuilder(path.join(__dirname, require('./artdeck').next('psycho_' + key, f)), { name: `psycho_${key}.jpg` }) : null; }
const bar = (p) => { const f = Math.min(10, Math.round((Math.min(p, MAX) / MAX) * 10)); return '🟥'.repeat(f) + '⬛'.repeat(10 - f); };
const strip = (n) => { let s = n || ''; for (const e of EMOJIS) s = s.replace(new RegExp(`\\s*${e}\\s*$`, 'u'), ''); return s.trim(); };

async function tag(member, lvl) {
  if (!member || member.id === member.guild.ownerId || !member.manageable) return;
  const cur = member.nickname; const display = member.user.globalName || member.user.username;
  const base = strip(cur || display);
  if (lvl.key === 'saint') { if (cur && cur !== base) await member.setNickname(base === display ? null : base, 'Mental State meter').catch(() => {}); return; }
  const want = `${base.slice(0, 29)} ${lvl.emoji}`;
  if (cur !== want) await member.setNickname(want, 'Mental State meter').catch(() => {});
}

// called from other modules: add(guild, userId, points, why, channel?)
async function add(guild, id, pts, why, channel) {
  const d = P(); const u = (d.users[id] ||= { p: 0, at: Date.now() }); cool(u);
  const before = levelOf(u.p); u.p = Math.min(MAX, u.p + pts); u.at = Date.now(); saveJ('psycho.json', d);
  const after = levelOf(u.p);
  const mem = await guild.members.fetch(id).catch(() => null);
  if (after !== before) {
    await tag(mem, after);
    if (after.min > before.min && channel) {
      const e = new EmbedBuilder().setColor(after.min >= 40 ? 0x7f1d1d : 0xef4444).setTitle(`🧠 MENTAL STATE: ${after.name.toUpperCase()}`)
        .setDescription(`${ce(after)} <@${id}> just went from **${ce(before)} ${before.name}** to **${ce(after)} ${after.name}** after ${why}.\n*${after.line}*\n\n${bar(u.p)}  **${u.p}**/${MAX}`);
      const a = art(after.key); if (a) e.setImage(`attachment://${a.name}`);
      channel.send({ content: `<@${id}>`, embeds: [e], files: a ? [a] : [], allowedMentions: { users: [id] } }).catch(() => {});
    }
  }
}

module.exports = (client) => {
  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    const c = (m.content || '').trim().toLowerCase().split(/\s+/)[0];
    if (c !== '!psycho' && c !== '!mental' && c !== '!mentalstate') return;
    const t = m.mentions.members.first() || m.member;
    const d = P(); const u = d.users[t.id] || { p: 0, at: Date.now() }; cool(u); const l = levelOf(u.p);
    const nx = LEVELS.find((x) => x.min > u.p);
    const e = new EmbedBuilder().setColor(0xef4444).setTitle(`🧠 MENTAL STATE · ${t.displayName}`)
      .setDescription([
        `${ce(l)} **${l.name}**`, `*${l.line}*`, '', `${bar(u.p)}  **${u.p}**/${MAX}`,
        nx ? `${nx.min - u.p} more crime points to ${ce(nx)} **${nx.name}**` : 'Maxed out. There is no coming back.',
        '', LEVELS.map((x) => `${u.p >= x.min ? '▪️' : '▫️'} ${ce(x)} ${x.name}`).join('\n'),
        '', '-# Robbing, shanking, escaping, swatting and racing raise it. Staying out of trouble cools it off (-1 every 4h). Your level\'s emoji shows next to your name.',
      ].join('\n'));
    const a = art(l.key); if (a) e.setImage(`attachment://${a.name}`);
    m.reply({ embeds: [e], files: a ? [a] : [], allowedMentions: { parse: [] } }).catch(() => {});
  });
  // upload the custom Mental State emojis once (psy_e_<key>.png), then use them on the cards
  client.once('ready', async () => {
    for (const g of client.guilds.cache.values()) {
      const em = await g.emojis.fetch().catch(() => null);
      for (const l of LEVELS) {
        const name = `psy_${l.key}`; let e = em?.find((x) => x.name === name);
        const file = path.join(__dirname, `psy_e_${l.key}.png`);
        if (!e && fs.existsSync(file)) e = await g.emojis.create({ attachment: file, name }).catch((err) => { console.error('emoji', name, err.message); return null; });
        if (e) CE[l.key] = `<:${e.name}:${e.id}>`;
      }
    }
    console.log(`Mental State emojis: ${Object.keys(CE).length}/7`);
  });
  // cool-off sweep: lower nickname emojis as people calm down
  setInterval(async () => {
    const d = P(); let ch = false;
    for (const [id, u] of Object.entries(d.users)) {
      const b = levelOf(u.p); cool(u); const a = levelOf(u.p);
      if (a !== b) { ch = true; for (const g of client.guilds.cache.values()) { const mem = await g.members.fetch(id).catch(() => null); if (mem) await tag(mem, a); } }
      if (u.p === 0) { delete d.users[id]; ch = true; }
    }
    if (ch) saveJ('psycho.json', d);
  }, 30 * 60e3);
};
module.exports.add = add;
module.exports.strip = strip;
module.exports.EMOJIS = EMOJIS;
