// Dalba Nation bot: !clear, !kick, !ban, !mute (auto-escalating), !unmute, !warns, and $TICKER charts.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const {
  Client, GatewayIntentBits, PermissionsBitField, EmbedBuilder, Partials,
} = require('discord.js');

const TOKEN = process.env.DISCORD_TOKEN || process.env.BOT_TOKEN || process.env.DISCORD_BOT_TOKEN || process.env.TOKEN;
if (!TOKEN) {
  console.error('Missing DISCORD_TOKEN. Add it as an environment variable.');
  process.exit(1);
}

const PREFIX = '!';
const LADDER = [5, 30, 60, 1440]; // minutes: 5m, 30m, 1h, 1d
const STORE = path.join(__dirname, 'mutes.json');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildInvites,
    GatewayIntentBits.AutoModerationExecution,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildModeration,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.GuildMember, Partials.User],
});

// ---------- mute history (for the escalation ladder) ----------
function loadStore() {
  try { return JSON.parse(fs.readFileSync(STORE, 'utf8')); } catch { return {}; }
}
function saveStore(s) {
  try { fs.writeFileSync(STORE, JSON.stringify(s, null, 2)); } catch (e) { console.error(e); }
}
let store = loadStore();

function parseDuration(str) {
  const m = /^(\d+)\s*(s|m|h|d)$/i.exec(str || '');
  if (!m) return null;
  const n = Number(m[1]);
  const unit = { s: 1 / 60, m: 1, h: 60, d: 1440 }[m[2].toLowerCase()];
  const minutes = n * unit;
  if (minutes <= 0 || minutes > 40320) return null; // Discord max timeout is 28 days
  return minutes;
}
function fmt(minutes) {
  if (minutes >= 1440) return `${minutes / 1440} day${minutes === 1440 ? '' : 's'}`;
  if (minutes >= 60) return `${minutes / 60} hour${minutes === 60 ? '' : 's'}`;
  return `${minutes} minutes`;
}

async function getTarget(message) {
  const member = message.mentions.members?.first();
  if (member) return member;
  const id = message.content.split(/\s+/)[1]?.replace(/[<@!>]/g, '');
  if (id && /^\d{15,20}$/.test(id)) {
    return message.guild.members.fetch(id).catch(() => null);
  }
  return null;
}

function has(message, perm) {
  return message.member?.permissions.has(perm);
}

// ---------- $TICKER charts ----------
const CRYPTO = new Set(['BTC', 'ETH', 'SOL', 'DOGE', 'XRP', 'ADA', 'LTC', 'BNB', 'AVAX', 'SHIB', 'PEPE', 'DOT', 'LINK', 'MATIC', 'TRX']);

async function fetchChart(symbol) {
  const ySym = CRYPTO.has(symbol) ? `${symbol}-USD` : symbol;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ySym)}?range=5d&interval=30m`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) return null;
  const data = await res.json();
  const r = data?.chart?.result?.[0];
  if (!r) return null;
  const closes = r.indicators?.quote?.[0]?.close || [];
  const times = r.timestamp || [];
  const pts = [];
  for (let i = 0; i < times.length; i++) {
    if (closes[i] != null) pts.push({ t: times[i], c: closes[i] });
  }
  if (pts.length < 2) return null;
  const price = r.meta?.regularMarketPrice ?? pts[pts.length - 1].c;
  const prev = r.meta?.chartPreviousClose ?? pts[0].c;
  const change = ((price - prev) / prev) * 100;
  const up = change >= 0;
  const color = up ? 'rgb(34,197,94)' : 'rgb(239,68,68)';

  // Thin to ~80 points to keep the chart URL short.
  const step = Math.max(1, Math.floor(pts.length / 80));
  const slim = pts.filter((_, i) => i % step === 0);
  const labels = slim.map((p) => {
    const d = new Date(p.t * 1000);
    return `${d.getMonth() + 1}/${d.getDate()}`;
  });
  const config = {
    type: 'line',
    data: {
      labels,
      datasets: [{
        data: slim.map((p) => Number(p.c.toFixed(4))),
        borderColor: color,
        backgroundColor: up ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)',
        fill: true, pointRadius: 0, borderWidth: 2,
      }],
    },
    options: {
      legend: { display: false },
      title: { display: true, text: `${ySym} · 5 days`, fontColor: '#ddd' },
      scales: {
        xAxes: [{ ticks: { fontColor: '#aaa', maxTicksLimit: 6 }, gridLines: { color: 'rgba(255,255,255,0.05)' } }],
        yAxes: [{ ticks: { fontColor: '#aaa' }, gridLines: { color: 'rgba(255,255,255,0.08)' } }],
      },
    },
  };
  const chartRes = await fetch('https://quickchart.io/chart/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chart: config, width: 700, height: 350, backgroundColor: '#1e1f22' }),
  });
  const chartJson = chartRes.ok ? await chartRes.json() : null;
  return {
    name: r.meta?.longName || r.meta?.shortName || ySym,
    symbol: ySym, price, change, up, image: chartJson?.url || null,
  };
}

const cooldown = new Map(); // channelId -> last time, to stop spam

client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild) return;
  const content = message.content.trim();

  // $TICKER charts: up to 3 per message
  const tickers = [...new Set((content.match(/\$([A-Za-z]{1,6})\b/g) || []).map((t) => t.slice(1).toUpperCase()))].slice(0, 3);
  if (tickers.length && !content.startsWith(PREFIX)) {
    for (const sym of tickers) {
      const key = message.channel.id + ':' + sym; // only block the SAME ticker spammed within 5s
      if (Date.now() - (cooldown.get(key) || 0) < 5000) continue;
      cooldown.set(key, Date.now());
      try {
        const info = await fetchChart(sym);
        if (!info) { await message.reply(`Couldn't find **$${sym}**.`); continue; }
        const digits = info.price < 1 ? 6 : 2;
        const embed = new EmbedBuilder()
          .setTitle(`${info.symbol}: ${info.name}`)
          .setDescription(`**$${info.price.toLocaleString('en-US', { maximumFractionDigits: digits })}**  ${info.up ? '🟢 +' : '🔴 '}${info.change.toFixed(2)}%`)
          .setColor(info.up ? 0x22c55e : 0xef4444)
          .setFooter({ text: 'Not financial advice · data: Yahoo Finance' });
        if (info.image) embed.setImage(info.image);
        await message.reply({ embeds: [embed], allowedMentions: { repliedUser: false } });
      } catch (e) {
        console.error(e);
      }
    }
    return;
  }

  if (!content.startsWith(PREFIX)) return;
  const args = content.slice(PREFIX.length).trim().split(/\s+/);
  let cmd = (args.shift() || '').toLowerCase();
  const glued = cmd.match(/^(clear|purge)(\d+)$/);
  if (glued) { cmd = glued[1]; args.unshift(glued[2]); }

  try {
    if (cmd === 'purge' && !/^\d+$/.test(args[0] || '')) return; // the inactive-member purge lives in purgecmd.js; !purge 20 clears messages below

    if (cmd === 'clear' || cmd === 'purge') {
      if (/^all$/i.test(args[0] || '')) return; // handled by admin.js (!clear ALL)
      if (!has(message, PermissionsBitField.Flags.ManageMessages)) return message.reply('Mods only.');
      const n = Math.min(Math.max(parseInt(args[0], 10) || 10, 1), 100);
      await message.delete().catch(() => {});
      const deleted = await message.channel.bulkDelete(n, true);
      const note = await message.channel.send(`🧹 Cleared ${deleted.size} messages.`);
      setTimeout(() => note.delete().catch(() => {}), 4000);
      return;
    }

    if (cmd === 'ban') {
      if (!has(message, PermissionsBitField.Flags.Administrator)) return message.reply('Only Jesse can ban. For bannable stuff use `!hold @user exact reason` and he decides.');
      const target = await getTarget(message);
      if (!target) return message.reply('Usage: `!ban @user reason`');
      if (!target.bannable) return message.reply("I can't ban that person. Their role is above mine.");
      const reason = args.slice(1).join(' ') || 'No reason given';
      await target.ban({ reason: `${reason} (by ${message.author.tag})` });
      return message.reply(`🔨 Banned **${target.user.tag}**. Reason: ${reason}`);
    }

    if (cmd === 'kick') {
      if (!has(message, PermissionsBitField.Flags.Administrator)) return message.reply('Only Jesse can kick. For kickable stuff use `!hold @user exact reason` and he decides.');
      const target = await getTarget(message);
      if (!target) return message.reply('Usage: `!kick @user reason`');
      if (target.id === message.author.id) return message.reply("You can't kick yourself.");
      if (!target.kickable) return message.reply("I can't kick that person. Their role is above mine.");
      const reason = args.slice(1).join(' ') || 'No reason given';
      await target.kick(`${reason} (by ${message.author.tag})`);
      return message.reply(`👢 Kicked **${target.user.tag}**. They can rejoin with an invite. Reason: ${reason}`);
    }

    if (cmd === 'mute' || cmd === 'timeout') {
      if (!has(message, PermissionsBitField.Flags.ModerateMembers)) return message.reply('Mods only.');
      const target = await getTarget(message);
      if (!target) return message.reply('Usage: `!mute @user` (auto 5m → 30m → 1h → 1d) or `!mute @user 10m reason`');
      if (!target.moderatable) return message.reply("I can't mute that person. Their role is above mine.");
      const key = `${message.guild.id}:${target.id}`;
      const count = store[key]?.count || 0;
      let minutes = parseDuration(args[1]);
      const reasonStart = minutes ? 2 : 1;
      if (!minutes) minutes = LADDER[Math.min(count, LADDER.length - 1)];
      const reason = args.slice(reasonStart).join(' ') || 'No reason given';
      await target.timeout(minutes * 60 * 1000, `${reason} (by ${message.author.tag})`);
      store[key] = { count: count + 1, last: Date.now() };
      saveStore(store);
      return message.reply(`🔇 Muted **${target.user.tag}** for **${fmt(minutes)}** (mute #${count + 1}). Reason: ${reason}`);
    }

    if (cmd === 'unmute') {
      if (!has(message, PermissionsBitField.Flags.ModerateMembers)) return message.reply('Mods only.');
      const target = await getTarget(message);
      if (!target) return message.reply('Usage: `!unmute @user`');
      await target.timeout(null);
      return message.reply(`🔊 Unmuted **${target.user.tag}**.`);
    }

    if (cmd === 'mutes' || cmd === 'warns') {
      if (!has(message, PermissionsBitField.Flags.ModerateMembers)) return message.reply('Mods only.');
      const target = await getTarget(message);
      if (!target) return message.reply('Usage: `!mutes @user`');
      const count = store[`${message.guild.id}:${target.id}`]?.count || 0;
      const next = LADDER[Math.min(count, LADDER.length - 1)];
      return message.reply(`**${target.user.tag}** has been muted ${count} time(s). Next \`!mute\` = ${fmt(next)}.`);
    }

    if (cmd === 'resetmutes') {
      if (!has(message, PermissionsBitField.Flags.ModerateMembers)) return message.reply('Mods only.');
      const target = await getTarget(message);
      if (!target) return message.reply('Usage: `!resetmutes @user`');
      delete store[`${message.guild.id}:${target.id}`];
      saveStore(store);
      return message.reply(`Reset mute history for **${target.user.tag}**.`);
    }

    if (cmd === 'wowsetup') {
      if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator)) return;
      const g = message.guild;
      const plan = {
        '1581324872494350396': ['👋・welcome', 'Start here. Welcome to Dalba Nation, the official Jesse Dalba community.'],
        '1581324916123377807': ['📜・rules', 'Read these. Breaking them gets you muted or banned.'],
        '1581324928559353947': ['📢・announcements', 'Official news, dev streams, and drops from Jesse.'],
        '1581324941612163112': ['💸・support-the-game', 'Help fund The Keys: https://gofund.me/0cb9e31ba'],
        '1581325064157143100': ['🔑・devlog', 'Behind the scenes of The Keys, the open-world motorcycle game being built live.'],
        '1581325076010373230': ['💡・game-ideas', 'Pitch features for The Keys. Best ideas get built.'],
        '1581325088790417409': ['🐛・bug-reports', 'Found a bug in The Keys? Use the pinned template.'],
        '1581325109698756731': ['📺・new-videos', 'Every new Jesse Dalba upload lands here first.'],
        '1581325173855092817': ['💬・general-chat', 'Main hangout. Type $BTC or $TSLA for live charts.'],
        '1581325186802655424': ['🎮・game-mechanic-ideas', 'Deep dives on mechanics: physics, handling, missions, progression.'],
        '1581325199939342447': ['🏍️・rides-and-bikes', 'Drop your bike, your dream bike, and your ride pics.'],
        '1581325212312539257': ['🎬・clips-and-memes', 'Clips, memes, and the funniest moments.'],
        '1581338111214887073': ['🤝・og-outreach', 'OG crew coordination.'],
        '1581340674446598205': ['📨・outreach', 'Claim a batch and bring supporters over from Instagram.'],
        '1581326616745877515': ['🛡️・moderator-only', 'Staff only.'],
        '1581353416310136843': ['🚀・bump', 'Run /bump here every 2 hours to keep Dalba Nation at the top of the server lists.'],
      };
      const done = [], failed = [];
      for (const [id, [name, topic]] of Object.entries(plan)) {
        try {
          const ch = await g.channels.fetch(id);
          await ch.edit({ name, topic });
          done.push(name);
        } catch (e) { failed.push(`${id}: ${e.message}`); }
      }
      // voice channels
      for (const [old, name] of [['Hangout', '🔊 Hangout'], ['Dev Stream', '🎙️ Dev Stream']]) {
        const v = g.channels.cache.find((c) => c.type === 2 && c.name === old);
        if (v) { try { await v.edit({ name }); done.push(name); } catch (e) { failed.push(`${old}: ${e.message}`); } }
      }
      // degen trading channel
      try {
        let degen = g.channels.cache.find((c) => c.name.includes('degen-trading'));
        if (!degen) {
          const general = await g.channels.fetch('1581325173855092817');
          degen = await g.channels.create({
            name: '📈・degen-trading', type: 0, parent: general.parentId,
            topic: 'Stocks, crypto, and questionable plays. Type $TICKER for a live chart. Not financial advice.',
          });
          const intro = new EmbedBuilder()
            .setTitle('📈 Welcome to Degen Trading')
            .setColor(0x22c55e)
            .setDescription([
              'Post your plays, your wins, and your losses (especially your losses).',
              '',
              '**Live charts:** type any ticker with a `$` and the bot pulls the chart.',
              '`$BTC` `$ETH` `$SOL` `$TSLA` `$NVDA` `$SPY`, up to 3 per message.',
              '',
              '**Rules**',
              '• No pump-and-dumps, no paid signals, no referral links',
              '• No begging for money or "send me crypto"',
              '• Screenshots of gains/losses welcome',
              '',
              '*Nothing here is financial advice. Trade at your own risk.*',
            ].join('\n'));
          const m = await degen.send({ embeds: [intro] });
          await m.pin().catch(() => {});
        }
        done.push('📈・degen-trading');
      } catch (e) { failed.push(`degen: ${e.message}`); }
      // Florida Man clips: everyone can read + react, only admins (Jesse) can post
      try {
        let fm = g.channels.cache.find((c) => c.name.includes('florida-man'));
        if (!fm) {
          const general = await g.channels.fetch('1581325173855092817');
          const F = PermissionsBitField.Flags;
          fm = await g.channels.create({
            name: '🌴・florida-man-clips', type: 0, parent: general.parentId,
            topic: 'Florida Man clips, straight from Jesse. React with your favorites. 🐊',
            permissionOverwrites: [{
              id: g.roles.everyone.id,
              allow: [F.ViewChannel, F.ReadMessageHistory, F.AddReactions],
              deny: [F.SendMessages, F.CreatePublicThreads, F.CreatePrivateThreads, F.SendMessagesInThreads],
            }],
          });
        }
        done.push('🌴・florida-man-clips');
      } catch (e) { failed.push(`florida-man: ${e.message}`); }
      await message.reply(`✅ Updated ${done.length} channels.${failed.length ? `\n⚠️ Failed:\n${failed.join('\n')}` : ''}`);
      return;
    }

    // !modhelp = mods and Jesse only. Regular members get !help (modlog.js).
    if (cmd === 'modhelp') {
      const isOwner = message.author.id === message.guild.ownerId;
      if (!isOwner && !has(message, PermissionsBitField.Flags.ManageMessages) && !has(message, PermissionsBitField.Flags.ModerateMembers)) return message.reply('`!modhelp` is for mods. Try `!help`.');
      const e = new EmbedBuilder().setColor(0xef4444).setTitle('🛡️ Mod commands')
        .addFields(
          { name: '🔇 Discipline (mods)', value: '`!mute @user reason` auto-escalates 5m → 30m → 1h → 1d · `!mute @user 10m reason` custom time\n`!unmute @user` · `!history @user` where their money came from · `!mutes @user` · `!resetmutes @user`\n`!hold @user exact reason` bannable stuff: muted until Jesse decides\n`!pinky person time` Pinky Prison, pink name only, works on staff (`!pinky Kevin 2h`) · `!unpinky person`' },
          { name: '🧹 Cleanup & raids (mods)', value: '`!clear 20` delete the last 20 messages · `!clear ALL` wipe the channel (admins, capital ALL)\n`!lockdown` freezes every public channel for 5 minutes (members can read, not send) · `!unlock` opens it early · `!lockdown 30 reason` custom timer, Jesse only' },
          { name: '📣 Community (mods)', value: '`!bumpall` bump checklist · `!bumps` · `!videopoll A | B | C` · `!abtest A | B | C` · `!dropping 7pm` · `!activitycheck`\n`!tester @user` Keys Testers role · `!setbirthday @user 7/14` · `!busted on/off` · `!testcards` · `!test` bot alive check' },
          { name: '💰 Game (admins)', value: '`!jail @user 60 reason` straight to county · `!pardon @user` · `!cash add @user 500` · `!take @user 500` (or `all`) · `!exportdata` manual backup · `!lockpings`' },
          { name: '👑 Jesse only', value: '`!kick @user reason` · `!ban @user reason`\n`!shakedown @user` take all their money + jail them · `!off` end a shift · `!resetpl @user`\n`!purge` preview · `!purge CONFIRM` warn zero-activity members, kick 24h later · `!purge ALL CONFIRM` same for everyone who never played · `!purge cancel` · `!purge list`\n`!reseteconomy CONFIRM` everyone back to $100 (backup saved) · `!resetserver CONFIRM` wipes every channel too · `!purgegone` delete messages from people who left\n`!shoppanel` · `!orders` · `!welcomedm` preview the new-member DM' },
        )
        .setFooter({ text: 'Members use !help' });
      return message.reply({ embeds: [e], allowedMentions: { repliedUser: false } });
    }
  } catch (e) {
    console.error(e);
    message.reply(`Something went wrong: ${e.message}`).catch(() => {});
  }
});

// ---- Welcome + bump reminders ----
const GENERAL = '1581325173855092817';
const OG_CUTOFF = Date.parse('2027-01-11T23:59:59-05:00'); // last day to auto-get OG: Jan 11, 2027 (ET)
const BUMP = '1581353416310136843';
const WELCOMES = [
  (u, n) => `🏍️ Welcome to **Dalba Nation**, ${u}! You're member **#${n}** and we're really glad you're here. Make yourself at home. 🧡`,
  (u, n) => `👋 Everybody give ${u} a warm welcome! Member **#${n}** of the family just pulled up. Happy to have you with us. 🔥`,
  (u, n) => `🔑 ${u}, welcome to the crew! You're member **#${n}** of Dalba Nation. Say hi, introduce yourself, and enjoy the ride. 🏁`,
];
client.on('guildMemberAdd', async (member) => {
  try {
    if (member.user.bot) return;
    // Auto-OG for everyone who joins before the cutoff (30 days from Dec 12, 2026)
    if (Date.now() < OG_CUTOFF) {
      const og = member.guild.roles.cache.find((r) => r.name === 'OG');
      if (og) await member.roles.add(og, 'Joined during the OG window').catch((e) => console.error('OG role failed', e.message));
    }
    const ch = await member.guild.channels.fetch(GENERAL);
    const msg = WELCOMES[Math.floor(Math.random() * WELCOMES.length)](`<@${member.id}>`, member.guild.memberCount);
    await ch.send({ content: msg, allowedMentions: { users: [member.id] }, _keepCard: true }); // new-member welcomes are never auto-deleted
  } catch (e) { console.error('welcome failed', e.message); }
});

async function bumpReminder() {
  try {
    const ch = await client.channels.fetch(BUMP);
    await ch.send('⏰ **Bump time!** Type `/bump` and pick **DISBOARD**, then `/bump` again and pick **DH Bump** and **Discadia**. Every bump pushes Dalba Nation back to the top of the server lists. 🏍️');
  } catch (e) { console.error('bump reminder failed', e.message); }
}

client.once('ready', () => {
  console.log(`Logged in as ${client.user.tag}`);
});
client.login(TOKEN).catch(e => { console.error("LOGIN FAILED:", e.message); process.exit(e.code === "TokenInvalid" ? 3 : 1); });


// ---- Quiet channels: conference room + mods-and-og have NO game mechanics ----
const QUIET = /conference|mods-and-og/i;
const isQuiet = (m) => !!(m && m.guild && (QUIET.test(m.channel?.name || '') || QUIET.test(m.channel?.parent?.name || '') && m.channel?.isThread?.()));
module.exports.isQuiet = isQuiet;
const isHurt = (m) => { if (!m?.guild || m.author?.bot || !GAME_CMD.test((m.content || '').trim())) return false; try { return require('./crime').hurtFor(m.author.id) > 0; } catch { return false; } };
function gameModule(mod) {
  const als = require('./cleanup').als; // marks game output so cleanup.js auto-deletes only that
  client.on = (ev, fn) => client.addListener(ev, ev === 'messageCreate' ? (m, ...a) => (isQuiet(m) || isHurt(m) ? undefined : als.run(true, () => fn(m, ...a))) : ev === 'interactionCreate' ? (...a) => als.run(true, () => fn(...a)) : fn);
  try { mod(client); } finally { delete client.on; }
}
const GAME_CMD = /^!(daily|work|bal|cash|wallet|give|pay|rich|heist|shop|buy|blackjack|bj|slots?|rob|shakedown|jail|bail|escape|bribe|lawyer|snitch|bounty|stash|pawn|bodyguard|shank|yard|race|garage|fish|dumpster|panhandle|duel|pet|lotto|kingpin|psycho|bank|sell|sellall|short|cover|coverall|gamble|gambling|portfolio|port|stocks|price|traders|trade|tradehistory|tradelog|deposit|dep|withdraw|with|recruit|shift|jobs?|cheers|bumpall|bumps|dig|scrap|metal|metaldetect|metaldetector|detect|mysterybox|mystery|box|roulette|rl|pets|history|moneylog)\b|^deal me in/i;
client.addListener('messageCreate', async (m) => { // shanked players can't play for 30 min
  if (isQuiet(m) || !isHurt(m)) return;
  const left = Math.ceil(require('./crime').hurtFor(m.author.id) / 60000);
  m.reply(`😭 You're still crying from getting shanked. Pull yourself together. **${left}m** left before you can do anything.`).catch(() => {});
});
client.addListener('messageCreate', async (m) => {
  if (m.author?.bot || !isQuiet(m) || !GAME_CMD.test((m.content || '').trim())) return;
  const gen = m.guild.channels.cache.find((c) => /general/i.test(c.name) && c.isTextBased?.());
  const r = await m.reply(`🎮 No games in here. Play in ${gen ? `<#${gen.id}>` : 'general'}.`).catch(() => null);
  if (r) setTimeout(() => r.delete().catch(() => {}), 8000);
});
client.once('ready', async () => {
  for (const g of client.guilds.cache.values()) {
    try {
      await g.channels.fetch();
      if (g.channels.cache.some((c) => /conference/i.test(c.name))) continue;
      const gen = g.channels.cache.find((c) => /general/i.test(c.name) && c.type === 0);
      const ch = await g.channels.create({ name: '🏢・conference-room', type: 0, parent: gen?.parentId || null, topic: 'Real talk. No games, no bot commands.', reason: 'Jesse: conference room, no game mechanics' });
      if (gen) await ch.setPosition(gen.position + 1).catch(() => {});
      console.log('Created conference room', ch.id);
    } catch (e) { console.error('conference room', e.message); }
  }
});

require('./cleanup')(client);
require('./features')(client);
require('./croppost')(client);
require('./invites')(client);
require('./cases')(client);
client.setMaxListeners(60);
require('./youtube')(client);
require('./modlog')(client);
require('./apply')(client);
require('./extras')(client);
require('./datasync')(client);
require('./features2')(client);
require('./shop')(client);
require('./features3')(client);
require('./purge')(client);
require('./purgecmd')(client);
require('./lockdown')(client);
gameModule(require('./economy'));
gameModule(require('./scanner'));
gameModule(require('./fun2'));
gameModule(require('./crime'));
gameModule(require('./fun3'));
gameModule(require('./jobs'));
require('./requests')(client);
require('./admin')(client);
require('./admin').pinky(client);
require('./test')(client);
gameModule(require('./fun4'));
require('./bump')(client);
require('./moneyboard')(client);
gameModule(require('./recruit'));
require('./reset')(client);
gameModule(require('./psycho'));
gameModule(require('./bank'));
gameModule(require('./trade'));
gameModule(require('./game2'));
gameModule(require('./moneylog'));

// Never crash on a stray error (e.g. missing permission in one channel)
process.on('unhandledRejection', (e) => console.error('unhandled:', e?.message || e));
process.on('uncaughtException', (e) => console.error('uncaught:', e?.message || e));
