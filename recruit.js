// Recruit game: $200 for every person you invite who sticks around 24h (alt accounts don't count),
// rank-up bonuses + roles, weekly Top Recruiter prize, and the new member gets a $100 welcome bonus.
const fs = require('fs');
const path = require('path');
const { EmbedBuilder, AttachmentBuilder } = require('discord.js');

const GENERAL = '1581325173855092817';
const PAY = 200; const NEWBIE = 100; const HOLD = 24 * 3600e3; const MIN_AGE = 7 * 864e5; const WEEKLY = 2000;
const RANKS = [
  { n: 1, name: '🪪 Recruiter', bonus: 0 },
  { n: 3, name: '📣 Promoter', bonus: 500 },
  { n: 5, name: '🏍️ Road Captain', bonus: 1000 },
  { n: 10, name: '👑 Nation Builder', bonus: 2500 },
  { n: 25, name: '🔑 Keys Legend', bonus: 10000 },
];
const loadJ = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')); } catch { return d; } };
const saveJ = (f, v) => { try { fs.writeFileSync(path.join(__dirname, f), JSON.stringify(v)); } catch (e) { console.error('save', f, e.message); } };
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const R = () => { const d = loadJ('recruit.json', {}); d.pending ||= {}; d.users ||= {}; d.week ||= {}; return d; };
const pay = (id, n) => { const E = loadJ('econ.json', { users: {} }); ((E.users ||= {})[id] ||= { cash: 100, lastWork: 0, lastDaily: 0, lastHeist: 0, won: 0, lost: 0 }).cash += n; saveJ('econ.json', E); };
const decks = {};
function art(kind) {
  const files = fs.readdirSync(__dirname).filter((f) => new RegExp(`^${kind}_\\d+\\.jpg$`).test(f));
  if (!files.length) return null;
  const f = require('./artdeck').next(kind, files); return new AttachmentBuilder(path.join(__dirname, f), { name: f });
}
const withArt = (e, kind) => { const a = art(kind); if (a) e.setImage(`attachment://${a.name}`); return { embeds: [e], files: a ? [a] : [] }; };
const rankOf = (n) => [...RANKS].reverse().find((r) => n >= r.n) || null;
const nextRank = (n) => RANKS.find((r) => n < r.n) || null;
function et() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false, weekday: 'short' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24, wd: p.weekday };
}

// Recruit posts live in their own channel in a RECRUITING section at the bottom of the server
const recCh = (g) => g.channels.cache.find((c) => c.type === 0 && /recruit/i.test(c.name)) || g.channels.cache.get(GENERAL);
module.exports = (client) => {
  client.once('ready', async () => {
    for (const g of client.guilds.cache.values()) {
      try {
        await g.channels.fetch();
        if (g.channels.cache.some((c) => c.type === 0 && /recruit/i.test(c.name))) continue;
        const maxPos = Math.max(0, ...g.channels.cache.filter((c) => c.type === 4).map((c) => c.position));
        const cat = g.channels.cache.find((c) => c.type === 4 && /recruit/i.test(c.name)) || await g.channels.create({ name: '🤝 RECRUITING', type: 4, position: maxPos + 1, reason: 'Recruit section' });
        await cat.setPosition(maxPos + 1).catch(() => {});
        const ch = await g.channels.create({ name: '🤝・recruits', type: 0, parent: cat.id, topic: 'Who brought who into Dalba Nation. $200 for every friend you bring who stays 24h. Type !recruit in general to get your link.', reason: 'Recruit posts',
          permissionOverwrites: [{ id: g.roles.everyone.id, deny: ['SendMessages'], allow: ['ViewChannel', 'ReadMessageHistory', 'AddReactions'] }, { id: client.user.id, allow: ['SendMessages', 'EmbedLinks', 'AttachFiles', 'ViewChannel'] }] });
        console.log('Created recruits channel', ch.id);
      } catch (e) { console.error('recruit channel', e.message); }
    }
  });
  async function setRankRole(g, id, rank) {
    const mem = await g.members.fetch(id).catch(() => null); if (!mem) return;
    for (const r of RANKS) {
      let role = g.roles.cache.find((x) => x.name === r.name);
      if (r === rank && !role) role = await g.roles.create({ name: r.name, color: 0xf97316, hoist: false, reason: 'recruit ranks' }).catch(() => null);
      if (!role) continue;
      if (r === rank) await mem.roles.add(role).catch(() => {}); else if (mem.roles.cache.has(role.id)) await mem.roles.remove(role).catch(() => {});
    }
  }

  client.on('recruited', async (member, inviterId) => {
    const d = R();
    const alt = Date.now() - member.user.createdTimestamp < MIN_AGE;
    d.pending[member.id] = { by: inviterId, at: Date.now(), g: member.guild.id, alt };
    saveJ('recruit.json', d);
    const inv = await client.users.fetch(inviterId).catch(() => null);
    if (inv) inv.send(alt
      ? `📨 **${member.user.username}** joined Dalba Nation with your link, but their account is brand new so it won't count (alt protection).`
      : `📨 **${member.user.username}** joined Dalba Nation with your invite! If they stay **24 hours** you get **${money(PAY)}**. 🤝`).catch(() => {});
    if (!alt && inviterId !== member.id) { // instant shoutout in general
      const ch = recCh(member.guild);
      const e = new EmbedBuilder().setColor(0x22c55e).setTitle('📣 RECRUITER IN ACTION')
        .setDescription(`Big respect to <@${inviterId}> for bringing <@${member.id}> into Dalba Nation! 🙌
If they stick around for 24 hours, <@${inviterId}> gets **${money(PAY)}** and <@${member.id}> gets a **${money(NEWBIE)}** welcome bonus.

Say hi to <@${member.id}> 👋
-# Want paid too? \`!recruit\` gets your invite link.`);
      if (ch) ch.send({ content: `<@${inviterId}> <@${member.id}>`, ...withArt(e, 'recruit'), allowedMentions: { users: [inviterId, member.id] } }).catch(() => {});
    }
  });
  client.on('guildMemberRemove', (member) => {
    const d = R(); const p = d.pending[member.id];
    if (p) { delete d.pending[member.id]; saveJ('recruit.json', d); client.users.fetch(p.by).then((u) => u.send(`😬 **${member.user.username}** left before 24 hours. That recruit didn't count.`)).catch(() => {}); }
  });

  async function verify() {
    const d = R(); const now = Date.now(); let changed = false;
    for (const [mid, p] of Object.entries(d.pending)) {
      if (now - p.at < HOLD) continue;
      delete d.pending[mid]; changed = true;
      if (p.alt) continue;
      const g = client.guilds.cache.get(p.g); if (!g) continue;
      const mem = await g.members.fetch(mid).catch(() => null); if (!mem) continue;
      const u = (d.users[p.by] ||= { n: 0, earned: 0 }); u.n++; d.week[p.by] = (d.week[p.by] || 0) + 1;
      let total = PAY; const before = rankOf(u.n - 1); const now2 = rankOf(u.n); let rankTxt = '';
      if (now2 && now2 !== before) { total += now2.bonus; rankTxt = `\n🎖️ **RANK UP: ${now2.name}**${now2.bonus ? ` · +${money(now2.bonus)} bonus` : ''}`; setRankRole(g, p.by, now2); }
      u.earned += total; pay(p.by, total); pay(mid, NEWBIE);
      const nx = nextRank(u.n);
      const ch = recCh(g);
      const e = new EmbedBuilder().setColor(0xf97316).setTitle(rankTxt ? `🎖️ RANK UP · ${now2.name}` : '🤝 NEW RECRUIT')
        .setDescription(`<@${p.by}> recruited <@${mid}> and they stuck around!\n**+${money(total)}** to <@${p.by}> · **+${money(NEWBIE)}** welcome bonus to <@${mid}>${rankTxt}\n\nRecruits: **${u.n}**${nx ? ` · ${nx.n - u.n} more to **${nx.name}**${nx.bonus ? ` (+${money(nx.bonus)})` : ''}` : ''}\n-# \`!recruit\` to get paid for inviting friends`);
      if (ch) ch.send({ content: `<@${p.by}> <@${mid}>`, ...withArt(e, rankTxt ? 'recruit_rank' : 'recruit'), allowedMentions: { users: [p.by, mid] } }).catch(() => {});
    }
    // Weekly Top Recruiter, Sunday 1pm ET
    const t = et();
    if (t.wd === 'Sun' && t.hour >= 13 && d.lastWeekly !== t.date) {
      d.lastWeekly = t.date; changed = true;
      const top = Object.entries(d.week).sort((a, b) => b[1] - a[1])[0];
      const g = client.guilds.cache.first(); const ch = g ? recCh(g) : null;
      if (top && top[1] > 0) { pay(top[0], WEEKLY); if (ch) ch.send({ content: `<@${top[0]}>`, ...withArt(new EmbedBuilder().setColor(0xfacc15).setTitle('🏆 TOP RECRUITER OF THE WEEK').setDescription(`<@${top[0]}> brought in **${top[1]}** ${top[1] === 1 ? 'person' : 'people'} and wins **${money(WEEKLY)}**!\nNew week starts now. \`!recruit\` to get in on it.`), 'recruit_top'), allowedMentions: { users: [top[0]] } }).catch(() => {}); }
      d.week = {};
    }
    if (changed) saveJ('recruit.json', d);
  }

  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    const c = (m.content || '').trim().toLowerCase().split(/\s+/)[0];
    if (c !== '!recruit' && c !== '!recruiting') return;
    const who = m.mentions.users.first() || m.author;
    const d = R(); const u = d.users[who.id] || { n: 0, earned: 0 }; const rk = rankOf(u.n); const nx = nextRank(u.n);
    const pend = Object.values(d.pending).filter((p) => p.by === who.id && !p.alt).length;
    const bar = nx ? (() => { const prev = rk ? rk.n : 0; const f = Math.round(((u.n - prev) / (nx.n - prev)) * 10); return '🟧'.repeat(f) + '⬛'.repeat(10 - f); })() : '🟧'.repeat(10);
    const e = new EmbedBuilder().setColor(0xf97316).setTitle(`🤝 RECRUIT FOR THE NATION · ${who.username}`)
      .setDescription([
        `**${money(PAY)}** for every person you invite who stays 24 hours. They get **${money(NEWBIE)}** too.`,
        `Top recruiter every Sunday wins **${money(WEEKLY)}**.`,
        '',
        `Rank: **${rk ? rk.name : 'None yet'}** · Recruits: **${u.n}** · Earned: **${money(u.earned)}**${pend ? ` · ⏳ ${pend} pending` : ''}`,
        nx ? `${bar}  ${nx.n - u.n} more to **${nx.name}**${nx.bonus ? ` (+${money(nx.bonus)} bonus)` : ''}` : `${bar} MAX RANK`,
        '',
        RANKS.map((r) => `${u.n >= r.n ? '✅' : '▫️'} **${r.n}** · ${r.name}${r.bonus ? ` · +${money(r.bonus)}` : ''}`).join('\n'),
        '',
        '**How:** right-click the server name → **Invite People** → copy YOUR link and send it to friends. It has to be your own link to count. Brand new accounts don\'t count.',
      ].join('\n'));
    return m.reply({ ...withArt(e, 'recruit'), allowedMentions: { parse: [] } }).catch(() => {});
  });


  // live Hall of Recruiters board in the recruiters channel
  async function board() {
    for (const g of client.guilds.cache.values()) {
      const ch = g.channels.cache.find((c) => c.isTextBased?.() && /recruit/i.test(c.name)); if (!ch) continue;
      const d = R(); const rows = Object.entries(d.users).filter(([, u]) => u.n > 0).sort((a, b) => b[1].n - a[1].n).slice(0, 20);
      const wk = Object.entries(d.week).sort((a, b) => b[1] - a[1])[0];
      const medals = ['🥇', '🥈', '🥉'];
      const e = new EmbedBuilder().setColor(0xf97316).setTitle('🤝 HALL OF RECRUITERS')
        .setDescription([
          'These are the people building Dalba Nation. **Thank you.** 🧡',
          '',
          rows.length ? rows.map(([id, u], i) => `${medals[i] || `**${i + 1}.**`} <@${id}> · **${u.n}** recruit${u.n === 1 ? '' : 's'} · ${rankOf(u.n)?.name || ''}`).join('\n') : '*Nobody yet. Your name could be first.*',
          '',
          wk && wk[1] > 0 ? `🔥 Leading this week: <@${wk[0]}> (${wk[1]}) · wins **${money(WEEKLY)}** Sunday` : `🔥 This week is wide open. Top recruiter wins **${money(WEEKLY)}** Sunday.`,
          '',
          `**How to get on here:** right-click the server → **Invite People** → send YOUR link to friends.\n**${money(PAY)}** each when they stay 24h · they get **${money(NEWBIE)}** too · \`!recruit\` for your rank`,
        ].join('\n'))
        .setFooter({ text: RANKS.map((r) => `${r.n}: ${r.name}`).join('  ·  ') }).setTimestamp(new Date());
      const S = loadJ('recruitboard.json', {});
      let msg = S.msgId ? await ch.messages.fetch(S.msgId).catch(() => null) : null;
      if (msg) await msg.edit({ embeds: [e] }).catch(() => {});
      else { const a = art('recruit_top'); if (a) e.setImage(`attachment://${a.name}`); msg = await ch.send({ embeds: [e], files: a ? [a] : [], _keepCard: true }).catch(() => null); if (msg) { S.msgId = msg.id; saveJ('recruitboard.json', S); msg.pin().catch(() => {}); } }
    }
  }

  client.once('ready', () => { setTimeout(verify, 20000); setInterval(verify, 5 * 60e3); setTimeout(board, 25000); setInterval(board, 10 * 60e3); });
};
