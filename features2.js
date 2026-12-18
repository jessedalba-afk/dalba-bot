// Live stream alerts, Sunday Funday weekly top chatter, birthdays.
const fs = require('fs');
const path = require('path');
const { EmbedBuilder, PermissionsBitField, AttachmentBuilder } = require('discord.js');
const CARDS = require('./cards');

const GENERAL = '1581325173855092817';
const CHANNEL_ID = 'UCy91QCQAeE8hs0WdAJhOKQQ';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

const isBoss = (mem) => mem && (mem.id === mem.guild.ownerId || mem.permissions.has(PermissionsBitField.Flags.Administrator));
const isMod = (mem) => mem && (isBoss(mem) || mem.permissions.has(PermissionsBitField.Flags.ModerateMembers));

const file = (n) => path.join(__dirname, n);
const load = (n, d) => { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch { return d; } };
const save = (n, v) => { try { fs.writeFileSync(file(n), JSON.stringify(v, null, 2)); } catch (e) { console.error('save', n, e.message); } };

// Current date/time in Jesse's timezone
function et() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false, weekday: 'short',
  }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, md: `${p.month}-${p.day}`, hour: Number(p.hour) % 24, weekday: p.weekday, year: Number(p.year) };
}

async function getRole(guild, name, color) {
  let r = guild.roles.cache.find((x) => x.name === name);
  if (!r) r = await guild.roles.create({ name, color, hoist: false, mentionable: false, reason: 'Auto role' }).catch((e) => { console.error('role', name, e.message); return null; });
  return r;
}

// ---------------- LIVE ALERTS ----------------
async function liveNow() {
  try {
    const html = await (await fetch(`https://www.youtube.com/channel/${CHANNEL_ID}/live?hl=en`, {
      headers: { 'accept-language': 'en-US', cookie: 'SOCS=CAI; CONSENT=YES+cb', 'user-agent': UA },
    })).text();
    if (!/"isLiveNow":true/.test(html) && !/"isLive":true/.test(html)) return null;
    const id = (/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/.exec(html) || [])[1];
    if (!id) return null;
    const title = ((/<meta name="title" content="([^"]*)"/.exec(html) || [])[1] || 'Live now')
      .replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
    return { id, title };
  } catch { return null; }
}

// ---------------- BIRTHDAYS ----------------
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function parseBday(txt) {
  txt = (txt || '').trim().toLowerCase();
  let m, d;
  let r = /^(\d{1,2})[/\-. ](\d{1,2})(?:[/\-. ]\d{2,4})?$/.exec(txt);
  if (r) { m = +r[1]; d = +r[2]; } else {
    r = /^([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*\d{2,4})?$/.exec(txt);
    if (r) { m = MONTHS.indexOf(r[1].slice(0, 3)) + 1; d = +r[2]; }
  }
  if (!m || m < 1 || m > 12 || !d || d < 1) return null;
  const max = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  if (d > max) return null;
  return `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
const prettyBday = (md) => { const [m, d] = md.split('-').map(Number); return `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]} ${d}`; };
const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

module.exports = (client) => {
  // ---- live alerts: posted to general with @everyone, once per stream ----
  async function checkLive() {
    const live = await liveNow();
    if (!live) return;
    const seen = load('live.json', []);
    if (seen.includes(live.id)) return;
    seen.push(live.id); save('live.json', seen.slice(-200));
    for (const g of client.guilds.cache.values()) {
      const ch = await g.channels.fetch(GENERAL).catch(() => null);
      if (!ch) continue;
      let png = null;
      try { png = await CARDS.videoCard(live.id, live.title, true); } catch (e) { console.error('live card', e.message); }
      await ch.send({
        content: `@everyone 🔴 **JESSE IS LIVE RIGHT NOW!**\n**${live.title}**\nPull up 👇\n${png ? `<https://youtu.be/${live.id}>` : `https://youtu.be/${live.id}`}`,
        files: png ? [new AttachmentBuilder(png, { name: 'live.png' })] : [],
        allowedMentions: { parse: ['everyone'] },
      }).catch((e) => console.error('live post', e.message));
    }
    console.log('Live alert posted', live.id);
  }

  // ---- weekly top chatter (Sunday Funday) ----
  const lastCount = new Map();
  client.on('messageCreate', (m) => {
    if (!m.guild || m.author.bot) return;
    const c = m.content || '';
    if (/^[!$]/.test(c) && c.length < 30) return; // bot commands don't count
    const now = Date.now();
    if (now - (lastCount.get(m.author.id) || 0) < 15000) return; // spam doesn't count: max 1 per 15s
    lastCount.set(m.author.id, now);
    const w = load('weekly.json', { counts: {}, last: '' });
    w.counts[m.author.id] = (w.counts[m.author.id] || 0) + 1;
    save('weekly.json', w);
  });

  async function sundayFunday(force = false) {
    const t = et();
    const w = load('weekly.json', { counts: {}, last: '' });
    if (!force && (t.weekday !== 'Sun' || t.hour < 12 || w.last === t.date)) return;
    const top = Object.entries(w.counts).sort((a, b) => b[1] - a[1]).slice(0, 3);
    w.last = t.date; w.counts = {}; save('weekly.json', w);
    if (!top.length) return;
    for (const g of client.guilds.cache.values()) {
      try {
        const role = await getRole(g, '👑 Top Chatter', 0xfacc15);
        if (role) {
          for (const mem of role.members.values()) await mem.roles.remove(role, 'New week').catch(() => {});
          const winner = await g.members.fetch(top[0][0]).catch(() => null);
          if (winner) await winner.roles.add(role, 'Weekly top chatter').catch(() => {});
        }
        const medals = ['🥇', '🥈', '🥉'];
        const e = new EmbedBuilder().setColor(0xfacc15).setTitle('🎉 SUNDAY FUNDAY: Top Chatters of the Week')
          .setDescription([
            ...top.map(([id, n], i) => `${medals[i]} <@${id}> · **${n}** messages`),
            '',
            `<@${top[0][0]}> takes the **👑 Top Chatter** role for the week. Run it back 🔥`,
            'New week starts now. Talk your way to the crown.',
          ].join('\n'));
        const ch = await g.channels.fetch(GENERAL).catch(() => null);
        let png = null;
        try {
          const people = [];
          for (const [id, n] of top) { const mem = await g.members.fetch(id).catch(() => null); if (mem) people.push({ user: mem.user, name: mem.displayName, count: n }); }
          if (people.length) png = await CARDS.podiumCard(people);
        } catch (err) { console.error('podium card', err.message); }
        if (png) e.setImage('attachment://sunday-funday.png');
        if (ch) await ch.send({ content: `<@${top[0][0]}>`, embeds: [e], files: png ? [new AttachmentBuilder(png, { name: 'sunday-funday.png' })] : [], allowedMentions: { users: top.map((x) => x[0]) } });
      } catch (err) { console.error('sunday funday', err.message); }
    }
  }

  // ---- birthdays: 9am ET shout-out + 🎂 role for the day ----
  async function birthdays() {
    const t = et();
    const b = load('birthdays.json', { users: {}, lastRun: '', holders: [] });
    if (b.lastRun === t.date || t.hour < 9) return;
    b.lastRun = t.date;
    const today = Object.entries(b.users).filter(([, md]) => md === t.md || (md === '02-29' && t.md === '02-28' && !isLeap(t.year))).map(([id]) => id);
    for (const g of client.guilds.cache.values()) {
      try {
        const role = await getRole(g, '🎂 Birthday', 0xf472b6);
        if (role) for (const mem of role.members.values()) if (!today.includes(mem.id)) await mem.roles.remove(role, 'Birthday over').catch(() => {});
        const here = []; const mems = [];
        for (const id of today) {
          const mem = await g.members.fetch(id).catch(() => null);
          if (!mem) continue;
          here.push(id); mems.push(mem);
          if (role) await mem.roles.add(role, 'Happy birthday').catch(() => {});
        }
        if (!here.length) continue;
        const ch = await g.channels.fetch(GENERAL).catch(() => null);
        let png = null;
        try { png = await CARDS.birthdayCard(mems.map((x) => ({ id: x.id, username: x.user.username, displayName: x.displayName, displayAvatarURL: (o) => x.user.displayAvatarURL(o) }))); } catch (err) { console.error('bday card', err.message); }
        if (ch) await ch.send({
          content: `🎂🎉 **HAPPY BIRTHDAY** ${here.map((id) => `<@${id}>`).join(' ')}!\nThe whole Dalba Nation is wishing you a good one. Drop some love in the chat 👇`,
          files: png ? [new AttachmentBuilder(png, { name: 'happy-birthday.png' })] : [],
          allowedMentions: { users: here },
        });
      } catch (e) { console.error('birthdays', e.message); }
    }
    save('birthdays.json', b);
  }

  // ---- commands ----
  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    const [cmd, ...args] = (m.content || '').trim().split(/\s+/);
    const c = (cmd || '').toLowerCase();

    if (c === '!birthday' || c === '!bday') {
      const b = load('birthdays.json', { users: {}, lastRun: '', holders: [] });
      if (!args.length) {
        const mine = b.users[m.author.id];
        return m.reply(mine ? `🎂 Your birthday is set to **${prettyBday(mine)}**. Change it with \`!birthday MM/DD\`.` : 'Set your birthday with `!birthday MM/DD` (like `!birthday 7/14`). No year needed.');
      }
      const md = parseBday(args.join(' '));
      if (!md) return m.reply('Couldn\'t read that. Try `!birthday 7/14` or `!birthday July 14`.');
      b.users[m.author.id] = md; save('birthdays.json', b);
      return m.reply(`🎂 Got it! **${prettyBday(md)}**. The Nation will celebrate you that day.`);
    }
    if (c === '!removebirthday') {
      const b = load('birthdays.json', { users: {}, lastRun: '', holders: [] });
      delete b.users[m.author.id]; save('birthdays.json', b);
      return m.reply('Removed your birthday.');
    }
    if (c === '!setbirthday' && isMod(m.member)) {
      const target = m.mentions.users.first();
      const md = parseBday(args.filter((a) => !/^<@/.test(a)).join(' '));
      if (!target || !md) return m.reply('Use: `!setbirthday @user MM/DD`');
      const b = load('birthdays.json', { users: {}, lastRun: '', holders: [] });
      b.users[target.id] = md; save('birthdays.json', b);
      return m.reply(`🎂 Set ${target}'s birthday to **${prettyBday(md)}**.`);
    }
    if (c === '!birthdays') {
      const b = load('birthdays.json', { users: {}, lastRun: '', holders: [] });
      const t = et();
      const dayNum = (md) => { const [mm, dd] = md.split('-').map(Number); return mm * 31 + dd; };
      const now = dayNum(t.md);
      const list = Object.entries(b.users)
        .map(([id, md]) => ({ id, md, k: (dayNum(md) - now + 400) % 400 }))
        .sort((a, z) => a.k - z.k).slice(0, 8);
      if (!list.length) return m.reply('No birthdays yet. Add yours with `!birthday MM/DD`.');
      const e = new EmbedBuilder().setColor(0xf472b6).setTitle('🎂 Upcoming birthdays')
        .setDescription(list.map((x) => `**${prettyBday(x.md)}** · <@${x.id}>${x.k === 0 ? ' 🎉 TODAY' : ''}`).join('\n'));
      return m.reply({ embeds: [e], allowedMentions: { parse: [] } });
    }

    if (c === '!topchat') {
      const w = load('weekly.json', { counts: {}, last: '' });
      const top = Object.entries(w.counts).sort((a, b) => b[1] - a[1]).slice(0, 10);
      const e = new EmbedBuilder().setColor(0xfacc15).setTitle('👑 Top chatters this week')
        .setDescription(top.length ? top.map(([id, n], i) => `**${i + 1}.** <@${id}> · ${n}`).join('\n') : 'Nobody yet. Get talking!')
        .setFooter({ text: 'Winner announced Sunday Funday at noon ET · spam doesn\'t count' });
      return m.reply({ embeds: [e], allowedMentions: { parse: [] } });
    }
    if (c === '!testcards' && isBoss(m.member)) {
      const u = m.author; const nm = m.member.displayName;
      const files = [];
      const add = async (fn, name) => { try { const p = await fn(); if (p) files.push(new AttachmentBuilder(p, { name })); } catch (e) { console.error('testcards', name, e.message); } };
      await add(() => CARDS.levelUpCard(u, nm, 15, '🛣️ Road Captain'), 'mission-passed.png');
      await add(() => CARDS.birthdayCard([{ id: u.id, username: u.username, displayName: nm, displayAvatarURL: (o) => u.displayAvatarURL(o) }]), 'happy-birthday.png');
      await add(() => CARDS.podiumCard([{ user: u, name: nm, count: 212 }, { user: client.user, name: 'Jesse Dalba Bot', count: 180 }]), 'sunday-funday.png');
      await add(() => CARDS.levelUpCard(u, nm, 30, '👑 Legend'), 'legend.png');
      await m.reply({ content: 'Card previews 1/2 (try `!rank`, `!top` and `!card` too):', files, allowedMentions: { repliedUser: false } });
      const files2 = [];
      const add2 = async (fn, name) => { try { const p = await fn(); if (p) files2.push(new AttachmentBuilder(p, { name })); } catch (e) { console.error('testcards', name, e.message); } };
      const vid = (JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'yt.json'), 'utf8')).seen || []).slice(-1)[0] || 'dQw4w9WgXcQ';
      await add2(() => CARDS.videoCard(vid, 'Your latest video title shows up right here on the card', false), 'new-video.png');
      await add2(() => CARDS.videoCard(vid, 'Stream title goes here', true), 'live.png');
      await add2(() => CARDS.milestoneCard('100', 'Members', 'Thank you for building the Nation'), 'milestone.png');
      await add2(() => CARDS.bustedCard(u, nm, '1 hour'), 'busted.png');
      await add2(() => CARDS.showcaseCard(u, nm, 'Black 2019 R1 with yellow wheels', 'Item', null), 'now-in-the-keys.png');
      return m.channel.send({ content: 'Card previews 2/2:', files: files2 });
    }
    if (c === '!sundayfunday' && isBoss(m.member)) { await sundayFunday(true); return m.react('✅').catch(() => {}); }
    if (c === '!livecheck' && isBoss(m.member)) {
      const live = await liveNow();
      if (!live) return m.reply('Not live right now (or YouTube didn\'t show it yet).');
      await checkLive();
      return m.reply(`🔴 Live detected: ${live.title}`);
    }
  });

  client.once('ready', () => {
    setTimeout(checkLive, 20000);
    setInterval(checkLive, 3 * 60 * 1000);
    setInterval(() => { sundayFunday().catch(() => {}); birthdays().catch(() => {}); }, 5 * 60 * 1000);
    setTimeout(() => { sundayFunday().catch(() => {}); birthdays().catch(() => {}); }, 30000);
  });
};
