// Real or Fake Florida Man (daily, general) + game idea voting + welcome DM guide
const fs = require('fs');
const path = require('path');
const {
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder, PermissionsBitField,
} = require('discord.js');

const GENERAL = '1581325173855092817';
const loadJ = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')); } catch { return d; } };
const saveJ = (f, v) => { try { fs.writeFileSync(path.join(__dirname, f), JSON.stringify(v)); } catch (e) { console.error('save', f, e.message); } };
const isBoss = (mem) => mem && (mem.id === mem.guild.ownerId || mem.permissions.has(PermissionsBitField.Flags.Administrator));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const addCash = (id, n) => { const d = loadJ('econ.json', { users: {} }); d.users ||= {}; const u = (d.users[id] ||= { cash: 100, lastWork: 0, lastDaily: 0, lastHeist: 0, won: 0, lost: 0 }); u.cash += n; saveJ('econ.json', d); return u.cash; };

function et() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false, weekday: 'short' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24, wd: p.weekday };
}

// ---------- REAL OR FAKE ----------
// Real headlines (researched). card = matching Florida Man art if one exists.
const REAL = [
  { h: 'Florida man leaves his truck in traffic to dance on U.S. 1 in a construction hard hat', card: '01' },
  { h: 'Florida man arrested after climbing all the way to the top of a cell tower', card: '02' },
  { h: 'Florida man denied a car lease drives through the dealership window', card: '03' },
  { h: 'Florida man breaks into a diner overnight to eat soup and play the bongos', card: '04' },
  { h: 'Florida pilot draws a giant picture in the sky on a flight-tracking map', card: '05' },
  { h: 'Florida man does cartwheels while being arrested', card: '06' },
  { h: 'Shoplifter tries to walk out with a chainsaw stuffed down his pants', card: '07' },
  { h: 'Florida teen charged with rigging the homecoming queen election', card: '08' },
  { h: 'Florida neighbors go to war over a flock of peacocks', card: '09' },
  { h: "Florida man caught wearing a sheriff's uniform at the grocery store", card: '10' },
  { h: 'Florida man impersonates security to get into a sold-out concert', card: '11' },
  { h: 'Florida man tells deputies he stopped running because he got tired', card: '12' },
  { h: 'Florida woman leads deputies on a chase in a stolen ambulance', card: '13' },
  { h: 'Florida man hides in a chest and uses a whiteboard to talk to deputies', card: '20' },
  { h: "Florida man caught driving a truck with 'Booty Patrol' on the side", card: '21' },
  { h: 'Florida men arrested for throwing a sausage, Oreos and hot chicken at people', card: '22' },
  { h: "Florida man clocked at 100+ mph says he was 'late for work'", card: '23' },
  { h: 'Florida man crashes into a giant blue rabbit sculpture', card: '24' },
  { h: 'Florida man upset that his drunk tattoo has no color in it', card: '25' },
  { h: 'Florida man tries to escape to Cuba on a jet ski, breaks down south of Key West', card: '26' },
  { h: 'It took eight utility linemen to hold up a giant python for a photo', card: '27' },
  { h: 'Submarine-shaped car spotted driving down U.S. 41', card: '29' },
  { h: 'Florida man hospitalized after an iguana runs into his bike', card: '30' },
  { h: 'Wanted man livestreams his own arrest from a jet ski', card: '31' },
  { h: 'Florida man flees a traffic stop, then calls 911 to brag about it', card: '32' },
  { h: 'Lightning strikes a septic tank and makes a toilet explode', card: '33' },
  { h: 'Florida man run over by his own van after his dog hits the gas', card: '35' },
  { h: 'Bears move into a Florida home', card: '36' },
  { h: 'Florida man dumps 30 mattresses along a street', card: '37' },
  { h: 'Florida man caught hiding in attic insulation', card: '38' },
  { h: 'Florida man in a full clown costume arrested for trespassing' },
  { h: 'Florida man offers deputies a vodka spritzer in the middle of a high-speed chase' },
  { h: 'Florida man in Batman pajamas catches a burglar in his house' },
  { h: 'Florida man charged with stealing $1,900 worth of Smokey Bear signs' },
  { h: 'Chuck E. Cheese mascot arrested mid-shift in front of the kids' },
  { h: 'Florida man hijacks a Key West tourist train on his birthday' },
  { h: "Florida man nicknamed 'Cuban Tarzan' catches an iguana the size of a kid" },
];
// Made up, but believable
const FAKE = [
  'Florida man arrested for trying to trade a jet ski for a Waffle House franchise',
  'Florida man sues his neighbor\'s rooster for emotional damages',
  'Florida man tries to pay a speeding ticket entirely in Chuck E. Cheese tokens',
  'Florida man builds a drive-thru window into his bedroom, charges neighbors for nachos',
  'Florida man caught teaching pelicans to steal sunglasses on Clearwater Beach',
  'Florida man arrested for running a car wash with a fire hydrant he "borrowed"',
  'Florida man claims his lawnmower is a service animal at Publix',
  'Florida man found living inside a giant inflatable gorilla at a car dealership',
  'Florida man crowns himself mayor of an abandoned mini golf course',
  'Florida man tries to return a half-eaten rotisserie chicken for store credit, twice',
  'Florida man arrested after hosting a monster truck rally in a Walmart parking lot at 3am',
  'Florida man calls 911 to report that the moon is following his car',
  'Florida man rides a motorized recliner through a McDonald\'s drive-thru',
  'Florida man spray-paints his car to look like a police cruiser so he can skip traffic',
  'Florida man gets stuck in a claw machine trying to win a PlayStation',
  'Florida man opens a "luxury spa" in a hotel ice machine room',
  'Florida man installs a slot machine in his mailbox, mail carrier wins $40',
  'Florida man tries to register his boat as a church to dodge the dock fee',
  'Florida man brings a manatee plushie to court as his lawyer',
  'Florida man arrested for selling "official" Disney FastPasses he printed at Kinko\'s',
  'Florida man drives a golf cart onto I-4 to "beat traffic"',
  'Florida man throws a pool party in a Home Depot display pool',
  'Florida man launches himself over a canal on a shopping cart with a leaf blower',
  'Florida man refuses to leave a Bass Pro Shops canoe for three days',
  'Florida man caught selling tickets to watch his neighbor\'s hurricane shutters go up',
  'Florida man\'s parrot testifies against him in a burglary case',
  'Florida man tries to fly to Bahamas on a lawn chair tied to pool floats',
  'Florida man arrested for running a casino out of a Little League dugout',
  'Florida man demands a refund from the ocean after sunburn',
  'Florida man tows a stolen hot tub behind his scooter, still full of water',
  'Florida man dresses as a palm tree to sneak into a Dolphins game',
  'Florida man found asleep inside a Chick-fil-A cow costume on a Sunday',
  'Florida man tries to pay rent with a jar of shark teeth',
  'Florida man steals a Zamboni and drives it to Taco Bell',
  'Florida man trains a raccoon to work his drive-thru lemonade stand',
];

// ---------- WELCOME DM ----------
function findCh(g, re) { return g.channels.cache.find((c) => c.isTextBased?.() && re.test(c.name)); }
function welcomeEmbed(member) {
  const g = member.guild;
  const m = (re, fallback) => { const c = findCh(g, re); return c ? `<#${c.id}>` : fallback; };
  return new EmbedBuilder()
    .setColor(0xf97316)
    .setTitle('Welcome to Dalba Nation 🏍️🌴')
    .setDescription([
      `Yo ${member.displayName || member.user.username}, welcome in! This is the community for my YouTube channel, motorcycles, gaming, and the game I'm building. Glad you're here.`,
      '',
      '**🎮 The Keys**',
      `I'm building my own open-world game called **The Keys**, and this server helps shape it. Drop ideas in ${m(/game-ideas/i, '#game-ideas')} with \`!suggest your idea\` and everyone votes. Want to help me fund it? Check ${m(/support-the-game/i, '#support-the-game')}. Want your item, billboard or song in the game? ${m(/get-in-the-game/i, '#get-in-the-game')}.`,
      '',
      '**🎥 YouTube**',
      'New videos post in the server automatically, and everyone gets pinged when I go live. Watching, liking and subbing helps me keep building the game: https://www.youtube.com/@jessedalba',
      '',
      '**💵 The server game (fake money, real chaos)**',
      'You start with **$100** Dalba Bucks. Here\'s how to build it up:',
      '• `!daily` free cash every day (your first one pays extra)',
      '• `!fish` · `!dumpster` · `!panhandle` quick cash any time',
      '• `!bank deposit all` keeps your cash safe from robbers',
      '• `!buy TSLA 500` / `!short BTC 500` trade real stocks and crypto at live prices',
      `• ${m(/casino/i, '#casino')}: \`deal me in 100\` for blackjack, \`!slots 100\` (both are 50/50 odds)`,
      '• `!pets` buy raccoons and pelicans that steal for you · `!race @someone`',
      '• `!rob @someone` if you\'re feeling brave. Jail is real. Lawyers are useless.',
      '• `!id` gets you a Florida Man driver\'s license · `!rich` and the leaderboard show who\'s on top',
      '',
      '**💬 Come say hi**',
      `Jump into ${m(/general/i, '#general-chat')} and tell us where you're from and what you ride or play. Just chatting earns XP and unlocks roles. Grab your roles in ${m(/role/i, '#pick-your-roles')} and check ${m(/rules/i, '#rules')}.`,
      '',
      '⚠️ Heads up: people who never chat or play get cleared out as inactive. Saying hi once or one `!daily` is all it takes.',
      '',
      '`!help` shows every command. See you in there. — Jesse',
    ].join('\n'));
}

module.exports = (client) => {
  // ===== Real or Fake =====
  const st = () => loadJ('rof.json', { cur: null, last: '', streak: {}, usedR: [], usedF: [] });

  async function postRound(force = false) {
    const t = et(); const s = st();
    if (!force && (s.last === t.date || t.hour < 15 || s.cur)) return;
    if (s.cur) await reveal(true);
    const s2 = st();
    const real = Math.random() < 0.5;
    let pool = real ? REAL.map((_, i) => i).filter((i) => !s2.usedR.includes(i)) : FAKE.map((_, i) => i).filter((i) => !s2.usedF.includes(i));
    if (!pool.length) { if (real) s2.usedR = []; else s2.usedF = []; pool = (real ? REAL : FAKE).map((_, i) => i); }
    const idx = pick(pool); (real ? s2.usedR : s2.usedF).push(idx);
    const h = real ? REAL[idx].h : FAKE[idx];
    const ch = await client.channels.fetch(GENERAL).catch(() => null); if (!ch) return;
    const e = new EmbedBuilder().setColor(0xec4899).setTitle('📰 REAL OR FAKE: FLORIDA MAN EDITION')
      .setDescription(`**"${h}"**\n\nIs this a real Florida headline or did we make it up?\nVote below. Answer drops in **2 hours**. Right answer = **$250 Dalba Bucks** (+$50 per streak).`);
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('rof:real').setLabel('REAL').setEmoji('📰').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('rof:fake').setLabel('FAKE').setEmoji('🧢').setStyle(ButtonStyle.Danger),
    );
    const msg = await ch.send({ embeds: [e], components: [row], _keepCard: true }).catch(() => null); if (!msg) return;
    s2.cur = { msg: msg.id, ch: ch.id, real, idx, h, revealAt: Date.now() + 2 * 3600e3, votes: {} };
    s2.last = t.date; saveJ('rof.json', s2);
  }

  async function reveal(force = false) {
    const s = st(); const c = s.cur; if (!c) return;
    if (!force && Date.now() < c.revealAt) return;
    s.cur = null; saveJ('rof.json', s);
    const ch = await client.channels.fetch(c.ch).catch(() => null); if (!ch) return;
    const msg = await ch.messages.fetch(c.msg).catch(() => null);
    if (msg) {
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('rof:x1').setLabel('REAL').setEmoji('📰').setStyle(c.real ? ButtonStyle.Success : ButtonStyle.Secondary).setDisabled(true),
        new ButtonBuilder().setCustomId('rof:x2').setLabel('FAKE').setEmoji('🧢').setStyle(!c.real ? ButtonStyle.Danger : ButtonStyle.Secondary).setDisabled(true),
      );
      await msg.edit({ components: [row] }).catch(() => {});
    }
    const s2 = st(); const winners = []; let losers = 0;
    for (const [uid, v] of Object.entries(c.votes)) {
      const ok = (v === 'real') === c.real;
      if (ok) { s2.streak[uid] = (s2.streak[uid] || 0) + 1; const pay = 250 + 50 * Math.min(s2.streak[uid] - 1, 10); addCash(uid, pay); winners.push(`<@${uid}> +$${pay}${s2.streak[uid] > 1 ? ` (🔥${s2.streak[uid]})` : ''}`); } else { s2.streak[uid] = 0; losers++; }
    }
    saveJ('rof.json', s2);
    const total = Object.keys(c.votes).length;
    const e = new EmbedBuilder().setColor(c.real ? 0x22c55e : 0xef4444)
      .setTitle(c.real ? '📰 IT WAS REAL.' : '🧢 FAKE. We made that one up.')
      .setDescription(`**"${c.h}"**\n\n${c.real ? 'This actually happened in Florida. Of course it did.' : 'Not real... but give it a week.'}\n\n${total ? `**${winners.length}/${total}** got it right.${winners.length ? `\n${winners.slice(0, 25).join('\n')}` : ''}${losers ? `\n${losers} got fooled 🤡` : ''}` : 'Nobody voted. Cowards.'}\n\nNext one drops tomorrow at 3pm.`);
    const files = [];
    if (c.real && REAL[c.idx]?.card && fs.existsSync(path.join(__dirname, `card_fm2_${REAL[c.idx].card}.jpg`))) {
      files.push(new AttachmentBuilder(path.join(__dirname, `card_fm2_${REAL[c.idx].card}.jpg`), { name: 'rof.jpg' })); e.setImage('attachment://rof.jpg');
    }
    await ch.send({ embeds: [e], files, allowedMentions: { users: [] }, _keepCard: true }).catch(() => {});
  }

  client.on('interactionCreate', async (i) => {
    if (!i.isButton() || !i.customId.startsWith('rof:')) return;
    const v = i.customId.split(':')[1]; if (v !== 'real' && v !== 'fake') return;
    const s = st();
    if (!s.cur || s.cur.msg !== i.message.id) return i.reply({ content: 'This round is already over.', ephemeral: true }).catch(() => {});
    s.cur.votes[i.user.id] = v; saveJ('rof.json', s);
    const left = Math.max(1, Math.round((s.cur.revealAt - Date.now()) / 60000));
    return i.reply({ content: `Locked in: **${v.toUpperCase()}**. Answer in ${left >= 60 ? `${Math.floor(left / 60)}h ${left % 60}m` : `${left}m`}. You can switch until then.`, ephemeral: true }).catch(() => {});
  });

  // ===== Game ideas =====
  const ideas = () => loadJ('ideas.json', { list: [], lastRecap: '', rewarded: {} });
  const ideasCh = (g) => findCh(g, /game-ideas/i);

  async function track(msg, author, text) {
    await msg.react('👍').catch(() => {}); await msg.react('👎').catch(() => {});
    await msg.startThread({ name: `💬 ${text.replace(/\s+/g, ' ').slice(0, 60)}`, autoArchiveDuration: 10080 }).catch(() => {});
    const d = ideas(); d.list.push({ msg: msg.id, ch: msg.channel.id, author, text: text.slice(0, 300), at: Date.now() });
    d.list = d.list.filter((x) => Date.now() - x.at < 30 * 864e5);
    const day = et().date; let bonus = false;
    if (d.rewarded[author] !== day) { d.rewarded[author] = day; bonus = true; }
    saveJ('ideas.json', d);
    if (bonus) addCash(author, 100);
    return bonus;
  }

  async function topIdeas(g, days = 7) {
    const d = ideas(); const out = [];
    for (const x of d.list.filter((y) => Date.now() - y.at < days * 864e5)) {
      const ch = await client.channels.fetch(x.ch).catch(() => null); if (!ch || ch.guildId !== g.id) continue;
      const m = await ch.messages.fetch(x.msg).catch(() => null); if (!m) continue;
      const up = (m.reactions.cache.get('👍')?.count || 1) - 1; const dn = (m.reactions.cache.get('👎')?.count || 1) - 1;
      out.push({ ...x, up, dn, score: up - dn, url: m.url });
    }
    return out.sort((a, b) => b.score - a.score || b.up - a.up).slice(0, 5);
  }
  const ideasEmbed = (top, title) => new EmbedBuilder().setColor(0x3b82f6).setTitle(title)
    .setDescription(top.length ? top.map((x, n) => `**${n + 1}.** [${x.text.slice(0, 120)}](${x.url})\n> by <@${x.author}> · 👍 ${x.up} 👎 ${x.dn}`).join('\n\n') : 'No ideas yet this week. `!suggest your idea` to get one in.');

  async function weeklyRecap() {
    const t = et(); const d = ideas();
    if (t.wd !== 'Sun' || t.hour < 17 || d.lastRecap === t.date) return;
    d.lastRecap = t.date; saveJ('ideas.json', d);
    for (const g of client.guilds.cache.values()) {
      const ch = ideasCh(g); if (!ch) continue;
      const top = await topIdeas(g);
      if (!top.length) continue;
      await ch.send({ content: `<@${g.ownerId}> here's what the Nation wants in The Keys this week 👇`, embeds: [ideasEmbed(top, '💡 TOP GAME IDEAS OF THE WEEK')] }).catch(() => {});
    }
  }

  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    const raw = (m.content || '').trim();
    const c = raw.split(/\s+/)[0].toLowerCase();

    // plain messages in #game-ideas get tracked + voted
    if (/game-ideas/i.test(m.channel.name || '') && !raw.startsWith('!') && raw.length >= 8) {
      await track(m, m.author.id, raw); return;
    }
    if (c === '!suggest' || c === '!idea') {
      const text = raw.slice(c.length).trim();
      if (text.length < 8) return m.reply('Give us the idea: `!suggest add police chases on jet skis`').catch(() => {});
      const ch = ideasCh(m.guild); if (!ch) return m.reply('No game-ideas channel found.').catch(() => {});
      const e = new EmbedBuilder().setColor(0x3b82f6).setAuthor({ name: `${m.member.displayName} has an idea for The Keys`, iconURL: m.author.displayAvatarURL() }).setDescription(text.slice(0, 1500)).setFooter({ text: '👍 or 👎 · top ideas get sent to Jesse every Sunday' });
      const posted = await ch.send({ embeds: [e], _keepCard: true }).catch(() => null);
      if (!posted) return m.reply("I can't post in game-ideas.").catch(() => {});
      const bonus = await track(posted, m.author.id, text);
      if (m.channel.id !== ch.id) await m.reply(`Posted in <#${ch.id}> for votes 💡${bonus ? ' +$100 Dalba Bucks' : ''}`).catch(() => {});
      return;
    }
    if (c === '!topideas') return m.reply({ embeds: [ideasEmbed(await topIdeas(m.guild), '💡 TOP GAME IDEAS (last 7 days)')], allowedMentions: { users: [] } }).catch(() => {});

    if (c === '!realorfake' || c === '!rof') {
      if (!isBoss(m.member)) { const s = st(); return m.reply(s.cur ? `There's a round live in <#${s.cur.ch}>, go vote.` : 'Next REAL or FAKE drops at 3pm in general.').catch(() => {}); }
      await postRound(true); return m.react('✅').catch(() => {});
    }
    if (c === '!welcomedm' && isBoss(m.member)) {
      const ok = await m.author.send({ embeds: [welcomeEmbed(m.member)] }).then(() => true).catch(() => false);
      return m.react(ok ? '📬' : '❌').catch(() => {});
    }
  });

  // ===== Welcome DM =====
  client.on('guildMemberAdd', async (member) => {
    if (member.user.bot) return;
    setTimeout(() => member.send({ embeds: [welcomeEmbed(member)] }).catch(() => {}), 8000);
  });

  client.once('ready', () => {
    setInterval(() => { postRound().catch(() => {}); reveal().catch(() => {}); weeklyRecap().catch(() => {}); }, 2 * 60e3);
    setTimeout(() => reveal().catch(() => {}), 30000);
  });
};
module.exports.REAL = REAL;
