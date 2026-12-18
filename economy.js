// Dalba Bucks economy + casino: !daily !work !bal !give !rich !blackjack !slots !heist !shop !buy
const fs = require('fs');
const path = require('path');
const {
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder, PermissionsBitField,
} = require('discord.js');

const FILE = path.join(__dirname, 'econ.json');
const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return { users: {} }; } };
const save = (d) => { try { fs.writeFileSync(FILE, JSON.stringify(d)); } catch (e) { console.error('econ save', e.message); } };
const user = (d, id) => (d.users[id] ||= { cash: 100, lastWork: 0, lastDaily: 0, lastHeist: 0, won: 0, lost: 0 });
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const rnd = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const isBoss = (mem) => mem && (mem.id === mem.guild.ownerId || mem.permissions.has(PermissionsBitField.Flags.Administrator));
const _deck = {};
const pickArt = (kind) => { // rotate casino_win_*.jpg / casino_bust_*.jpg without repeats
  const all = fs.readdirSync(__dirname).filter((f) => new RegExp(`^casino_${kind}(_\\d+)?\\.jpg$`).test(f));
  if (!all.length) return null;
  return require('./artdeck').next('casino_' + kind, all);
};
const art = (f) => (fs.existsSync(path.join(__dirname, f)) ? new AttachmentBuilder(path.join(__dirname, f), { name: f }) : null);
const fmtWait = (ms) => { const m = Math.ceil(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };

const GIGS = [
  ['sold bootleg Pub Subs out of a cooler on Ocean Drive', 60, 160],
  ['caught frozen iguanas falling out of palm trees', 80, 200],
  ['detailed a lifted truck in a Waffle House parking lot', 50, 140],
  ['rented your HP4 out for an influencer photo shoot', 120, 260],
  ['wrangled a runaway peacock for the HOA', 70, 180],
  ['worked the fireworks stand on I-95', 90, 220],
  ['gave airboat tours to sunburned tourists', 100, 240],
  ['hauled 30 mattresses to the dump (legally this time)', 60, 150],
  ['sold "authentic" gator teeth that were definitely plastic', 40, 200],
  ['flipped a pawn-shop gold chain for profit', 80, 300],
  ['magnet fished a rusty safe out of a canal', 30, 350],
  ['DJed a Florida Man birthday party', 90, 210],
  ['washed boats at a Key West marina', 70, 170],
  ['stood in line for a celebrity at Bike Week', 50, 130],
];
const SHOP = [
  { key: 'certified', name: '🌴 Florida Man Certified', price: 2500, type: 'role', color: 0x22c55e, desc: 'Prove you belong in Dalba County' },
  { key: 'party', name: '🎰 VIP Casino Party', price: 5000, type: 'party', desc: 'Throw your own party in the casino, with blackjack and hookers' },
  { key: 'highroller', name: '💰 High Roller', price: 15000, type: 'role', color: 0xfacc15, desc: 'Gold name, casino royalty' },
  { key: 'kingpin', name: '🎩 Kingpin of Dalba County', price: 50000, type: 'role', color: 0xa855f7, desc: 'The top of the food chain' },
];

// ---------- blackjack ----------
const SUITS = ['♠️', '♥️', '♦️', '♣️'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const newDeck = () => { const d = []; for (const s of SUITS) for (const r of RANKS) d.push([r, s]); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; };
const val = (h) => { let t = 0; let a = 0; for (const [r] of h) { if (r === 'A') { a++; t += 11; } else if ('JQK'.includes(r)) t += 10; else t += +r; } while (t > 21 && a) { t -= 10; a--; } return t; };
const show = (h) => h.map(([r, s]) => `\`${r}${s}\``).join(' ');
const games = new Map(); // `${channel}:${user}` -> game
const HIT_RE = /^(hit|hit me|hit me baby|hit it|another|card|gimme)\b/i;
const STAND_RE = /^(stand|stay|stick|i'?m good|im good|hold|stop)\b/i;
const DOUBLE_RE = /^(double|double down|dd)\b/i;
const DEAL_RE = /^deal(?: me in)?\s*(\$?\d[\d,]*|all)?\s*$/i;
const DEALER = {
  open: ['Alright {n}, {b} on the felt. Cards coming.', 'Big spender {n} puts down {b}. Let\'s ride.', '{n} slides {b} across the table. Dealer cracks his knuckles.', 'Fresh deck, {n}. {b} says you feel lucky.'],
  hit: ['Here you go.', 'Living dangerously.', 'The table goes quiet...', 'Bold.', 'Dealer flicks one over.'],
  bust: ['Too greedy. The house thanks you.', 'Florida Man energy, wrong time.', 'And the chips go bye-bye.', 'Nah. That\'s a bust.'],
  win: ['Cash it before you blow it on a jet ski.', 'The hookers are cheering. Take a bow.', 'Pit boss is watching you now.', 'Somebody call security, this guy is hot.'],
  lose: ['House always wins, baby.', 'Rough. The raccoon dealer is smiling.', 'Better luck next hand.', 'That\'s the game.'],
};
const say = (k, n = '', b = '') => pick(DEALER[k]).replace('{n}', n).replace('{b}', b);
const tbl = (g, reveal = false) => `**Dealer:** ${reveal ? `${show(g.dealer)} → **${val(g.dealer)}**` : `${show([g.dealer[0]])} \`??\``}\n**${g.name}:** ${show(g.hand)} → **${val(g.hand)}**`;

// ---------- slots ----------
const REELS = ['🌴', '🦩', '🏍️', '🍊', '🦝', '💰', '🎰'];
const WEIGHTS = [26, 22, 16, 14, 12, 7, 3];
const spin = () => { let r = Math.random() * WEIGHTS.reduce((a, b) => a + b); for (let i = 0; i < REELS.length; i++) { r -= WEIGHTS[i]; if (r < 0) return REELS[i]; } return REELS[0]; };
// 50/50 slots: exactly half of spins win. Payouts average out to break even (returns $1.00 per $1 over time).
const SLOT_WINS = [[0.82, 1.5, 'pair'], [0.14, 3, ['🌴', '🦩', '🏍️', '🍊']], [0.025, 5, ['🦝']], [0.012, 10, ['💰']], [0.003, 35, ['🎰']]];
const shuffle3 = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const slotSpin = () => {
  if (Math.random() >= 0.5) { // loss: three different symbols
    const r = [spin()]; while (r.length < 3) { const x = spin(); if (!r.includes(x)) r.push(x); } return { r, mult: 0 };
  }
  let x = Math.random(); let tier = SLOT_WINS[0]; for (const t of SLOT_WINS) { if (x < t[0]) { tier = t; break; } x -= t[0]; }
  if (tier[2] === 'pair') { const a = spin(); let b = spin(); while (b === a) b = spin(); return { r: shuffle3([a, a, b]), mult: tier[1] }; }
  const sym = tier[2][Math.floor(Math.random() * tier[2].length)]; return { r: [sym, sym, sym], mult: tier[1] };
};

module.exports = (client) => {
  const emit = (ev, ...a) => { try { client.emit(ev, ...a); } catch {} };
  const casinoCh = (g) => g.channels.cache.find((c) => /casino/i.test(c.name) && c.isTextBased?.());
  const lastBet = new Map();
  const inCasinoCh = (m) => /casino/i.test(m.channel.name || '') || /casino/i.test(m.channel.parent?.name || '');
  const parseBet = (u, s) => { if (!s) return null; if (/^(all|max)$/i.test(s)) return Math.floor(u.cash); const n = Math.floor(Number(String(s).replace(/[$,]/g, ''))); return Number.isFinite(n) && n > 0 ? n : null; };
  const inCasino = (m) => /casino/i.test(m.channel.name || '') || /casino/i.test(m.channel.parent?.name || '') || isBoss(m.member);

  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    const parts = (m.content || '').trim().split(/\s+/);
    const c = (parts[0] || '').toLowerCase();
    const JAILCMDS = ['!daily', '!blackjack', '!bj', '!slots', '!slot', '!heist', '!give', '!pay', '!buy', '!cheers', '!shop'];
    const WORKLOCK = ['!blackjack', '!bj', '!slots', '!slot', '!heist', '!rob']; // can't gamble/rob on the clock; paying, shopping, daily etc. are fine
    if (c === '!gamble' || c === '!gambling') {
      const e = new EmbedBuilder().setColor(0xfacc15).setTitle('🎰 DALBA COUNTY GAMBLING')
        .setDescription([
          '**🃏 Blackjack**: say `deal me in 100`, then `hit me` / `stay` / `double` · `!bjstats` your record · `!rob bj` half your losses there back (24h casino ban) · `!rob slots` / `!rob roulette` (48h ban)',
          '**🎰 Slots**: `!slots 100` (in the casino channel)',
          '**⚔️ Duel**: `!duel @user 500`, winner takes the pot',
          '**🏁 Street race**: `!race @user 500` for cash, or `!race @user` for pride',
          '**🎟️ Lotto**: `!lotto buy 5`, drawn every Sunday',
          '**💰 Heist**: `!heist` with a crew',
          '**📈 Stocks & crypto**: `!buy BTC 500` · `!short TSLA 500` · `!sell all` · `!portfolio`',
          '**🎉 VIP party**: `!buy party`',
          '',
          '-# Bank your winnings with `!bank deposit all` so nobody robs you. Fake money only.',
        ].join('\n'));
      return m.reply({ embeds: [e] }).catch(() => {});
    }
    const stockBuy = c === '!buy' && parts[1] && /^\$?[a-z]{1,6}$/i.test(parts[1]) && !SHOP.some((s) => s.key === parts[1].toLowerCase());
    if (stockBuy) return; // paper trading (trade.js) handles stock buys, even on shift
    if (WORKLOCK.includes(c) && !(c === '!rob' && /^(bank|vault)$/i.test(parts[1] || ''))) { const left = require('./jobs').busyFor(m.author.id); if (left) return m.reply(`🕗 You're on shift as **${require('./jobs').jobOf(m.author.id).name}** for ${Math.ceil(left / 60000) >= 60 ? `${Math.floor(Math.ceil(left / 60000) / 60)}h ${Math.ceil(left / 60000) % 60}m` : `${Math.ceil(left / 60000)}m`}. No quitting.`).catch(() => {}); }
    if (JAILCMDS.includes(c)) { const left = require('./crime').jailedFor(m.author.id); if (left) return m.reply(`🚔 You're in county jail for ${Math.ceil(left / 60000)}m. \`!bail\` · \`!escape\` · \`!bribe\` · \`!lawyer\``).catch(() => {}); }
    const casinoOnly = () => { const ch = casinoCh(m.guild); return m.reply(`🎰 Gambling happens in ${ch ? `<#${ch.id}>` : 'the casino channel'}.`); };
    const parseBet = (u, s) => { if (!s) return null; if (/^(all|max)$/i.test(s)) return Math.floor(u.cash); const n = Math.floor(Number(String(s).replace(/[$,]/g, ''))); return Number.isFinite(n) && n > 0 ? n : null; };

    const cashAdmin = c === '!cash' && /^(remove|take|add|give)$/i.test(parts[1] || ''); // !cash remove @user 500 / !cash add @user 500 (admin)
    if ((c === '!bal' || c === '!cash' || c === '!wallet') && !cashAdmin) {
      const t = m.mentions.users.first() || m.author;
      const d = load(); const u = user(d, t.id); save(d);
      const { stk, sh } = await require('./trade').holdings(u); // live prices, same as the leaderboard
      const nm = (m.mentions.members?.first() || m.member)?.displayName || t.username;
      const pl = u.tradePL || 0;
      return m.reply(`💰 **${nm}**\n💵 Wallet: **${money(u.cash)}**\n🏦 Bank: **${money(u.bank || 0)}**${stk ? `\n📈 Stocks: **${money(stk)}** (${Object.keys(u.stocks).join(', ')})` : ''}${sh ? `\n📉 Shorts: **${money(sh)}** (${Object.keys(u.shorts).join(', ')})` : ''}\n━━━━━━━━━━\n🧾 Net worth: **${money(u.cash + (u.bank || 0) + stk + sh)}**${pl ? `\n📊 All-time trading P/L (stocks + shorts): **${pl >= 0 ? '+' + money(pl) : '-' + money(-pl)}**` : ''}${(stk || sh) ? '\n-# stocks and shorts at live prices · `!portfolio` for the breakdown' : ''}`);
    }
    if (c === '!daily') {
      const d = load(); const u = user(d, m.author.id); const now = Date.now();
      if (now - u.lastDaily < 22 * 3600e3) return m.reply(`⏳ Daily already claimed. Come back in **${fmtWait(22 * 3600e3 - (now - u.lastDaily))}**.`);
      const first = !u.lastDaily; const lucky = !first && Math.random() < 0.1; const base = first ? 555 : lucky ? rnd(300, 600) : rnd(150, 250); // ~$200 most days, 10% lucky day
      const lostStreak = u.lastDaily && now - u.lastDaily > 48 * 3600e3 ? (u.streak || 0) : 0; // streak: claim within 48h to keep it
      u.streak = !u.lastDaily || lostStreak ? 1 : (u.streak || 0) + 1;
      const sBonus = 25 * Math.min(u.streak - 1, 6); const wkBonus = u.streak % 7 === 0 ? 500 : 0;
      const amt = base + sBonus + wkBonus; u.cash += amt; u.lastDaily = now; save(d);
      const streakTxt = `\n🔥 **Day ${u.streak} streak**${sBonus ? ` (+${money(sBonus)})` : ''}${wkBonus ? ` · 🎉 **7-day bonus +${money(wkBonus)}**` : ''}${lostStreak >= 3 ? `\n💀 You lost your ${lostStreak}-day streak. Back to day 1.` : ''}`;
      let jab = ''; try { const J = require('./jobs'); if (J.busyFor(m.author.id)) jab = '\n' + pick([
        `🕗 Claiming your daily on the clock as **${J.jobOf(m.author.id).name}**. Your boss saw that.`,
        `🕗 Clocked in as **${J.jobOf(m.author.id).name}** and still begging for free money. Respect the hustle, not the work ethic.`,
        `🕗 **${J.jobOf(m.author.id).name}** by day, professional handout collector on break.`,
        `🕗 You're literally at work as **${J.jobOf(m.author.id).name}** right now. Put the phone down.`,
      ]); } catch {}
      return m.reply(`☀️ Daily payout: **+${money(amt)}**${first ? ' 🎉 first daily bonus!' : lucky ? ' 🍀 lucky day!' : ''}. Wallet: **${money(u.cash)}**${streakTxt}${jab}`);
    }
    if (c === '!oldwork_disabled') {
      const d = load(); const u = user(d, m.author.id); const now = Date.now();
      if (now - u.lastWork < 30 * 60e3) return m.reply(`😮‍💨 You're still recovering from your last gig. Try again in **${fmtWait(30 * 60e3 - (now - u.lastWork))}**.`);
      const [what, lo, hi] = pick(GIGS); const amt = rnd(lo, hi); u.cash += amt; u.lastWork = now; save(d);
      return m.reply(`🛠️ You ${what}. **+${money(amt)}** (wallet: ${money(u.cash)})`);
    }
    if (c === '!give' || c === '!pay') {
      const t = m.mentions.users.first(); const amt = Math.floor(Number((parts[2] || parts[1] || '').replace(/[$,]/g, '')));
      if (!t || t.bot || t.id === m.author.id || !(amt > 0)) return m.reply('Use: `!give @user 500`');
      if (!isBoss(m.member) && (Date.now() - m.author.createdTimestamp < 30 * 864e5 || Date.now() - (m.member.joinedTimestamp || Date.now()) < 3 * 864e5)) return m.reply('🚫 New accounts can\'t send money yet. Your Discord account has to be 30+ days old and you need 3 days in the server. (Stops alt-account farming.)');
      const d = load();
      if (isBoss(m.member)) { // Jesse/admins: the money just appears for them, nothing comes out of the admin's own wallet
        user(d, t.id).cash += amt; save(d);
        return m.reply(`🤝 Gave **${money(amt)}** to ${t}.`);
      }
      const u = user(d, m.author.id); if (u.cash < amt) return m.reply(`You only have ${money(u.cash)}.`);
      u.cash -= amt; user(d, t.id).cash += amt; save(d);
      return m.reply(`🤝 Sent **${money(amt)}** to ${t}.`);
    }
    if (c === '!rich' || c === '!richest' || c === '!forbes') {
      const d = load();
      // ranked by net worth (wallet + bank + stocks and shorts at live prices), current members only: matches the leaderboard
      const H = require('./trade').holdings; const all = [];
      for (const [id, u] of Object.entries(d.users)) { if (!m.guild.members.cache.has(id)) continue; const h = await H(u); all.push([id, (u.cash || 0) + (u.bank || 0) + h.stk + h.sh]); }
      all.sort((a, b) => b[1] - a[1]);
      const top = all.slice(0, 10);
      const poor = all.filter(([, w]) => w < 100); // everyone worth less than the $100 start
      const e = new EmbedBuilder().setColor(0xfacc15).setTitle('💰 Richest in Dalba County')
        .setDescription(top.map(([id, w], i) => `${['🥇', '🥈', '🥉'][i] || `**${i + 1}.**`} <@${id}> · ${money(w)}`).join('\n') || 'Nobody has money yet. `!daily` to start.')
        .setFooter({ text: 'Net worth: wallet + bank + stocks and shorts at live prices' });
      const chunks = []; let cur = '';
      for (const [id, w] of poor) { const l = `<@${id}> · ${money(w)}\n`; if ((cur + l).length > 1000) { chunks.push(cur); cur = ''; } cur += l; }
      if (cur) chunks.push(cur);
      chunks.slice(0, 20).forEach((v, i) => e.addFields({ name: i === 0 ? `💸 Flat broke — worth under $100 (${poor.length})` : '\u200b', value: v }));
      return m.reply({ embeds: [e], allowedMentions: { parse: [] } });
    }
    if ((c === '!removecash' || c === '!takecash' || c === '!take' || (c === '!remove' && /^cash$/i.test(parts[1] || '')) || (cashAdmin && /^(remove|take)$/i.test(parts[1]))) && isBoss(m.member)) {
      const t = m.mentions.users.first(); const a = parts.find((x, i) => i > 0 && /^(\$?[\d,]+|all)$/i.test(x));
      if (!t || t.bot || !a) return m.reply('Use: `!take @user 500` or `!take @user all` (wallet first, then bank)');
      const d = load(); const u = user(d, t.id); const have = Math.max(0, u.cash) + Math.max(0, u.bank || 0);
      const want = /^all$/i.test(a) ? have : Math.floor(Number(a.replace(/[$,]/g, '')));
      if (!(want > 0)) return m.reply(/^all$/i.test(a) ? 'They have nothing to take.' : 'Use: `!removecash @user 500`');
      const take = Math.min(want, have); const fromWallet = Math.min(take, Math.max(0, u.cash)); u.cash -= fromWallet; u.bank = (u.bank || 0) - (take - fromWallet); save(d);
      return m.reply({ content: `💸 Removed **${money(take)}** from <@${t.id}>. They now have ${money(u.cash)} in the wallet and ${money(u.bank || 0)} in the bank.`, allowedMentions: { parse: [] } });
    }
    if ((c === '!addcash' || (cashAdmin && /^(add|give)$/i.test(parts[1]))) && isBoss(m.member)) {
      const t = m.mentions.users.first(); const amt = Math.floor(Number((parts.find((x, i) => i > 0 && /^-?\$?[\d,]+$/.test(x)) || '').replace(/[$,]/g, '')));
      if (!t || !Number.isFinite(amt)) return m.reply('Use: `!addcash @user 1000` (negative to take)');
      const d = load(); user(d, t.id).cash = Math.max(0, user(d, t.id).cash + amt); save(d);
      return m.react('✅').catch(() => {});
    }

    const banLeft = (id) => { const x = load().users[id]; return x && x.casinoBan > Date.now() ? x.casinoBan - Date.now() : 0; };
    const banMsg = (ms) => `🚫 You're banned from the casino for robbing it. Come back in ${Math.floor(Math.ceil(ms / 60000) / 60)}h ${Math.ceil(ms / 60000) % 60}m.`;
    if (c === '!bjstats') {
      const d = load(); const t = m.mentions.users.first() || m.author; const b = (d.users[t.id] || {}).bj; const h = d.house;
      const pct = (a, n) => (n ? `${(a / n * 100).toFixed(1)}%` : '0%');
      const e = new EmbedBuilder().setColor(0x166534).setTitle('🃏 Blackjack Stats')
        .addFields(
          { name: `${t.username}`, value: b && b.hands ? `Hands: **${b.hands}**\nWins **${b.w}** (${pct(b.w, b.hands)}) · Losses **${b.l}** (${pct(b.l, b.hands)}) · Pushes **${b.p}**\nNet: **${b.net >= 0 ? '+' : '-'}${money(Math.abs(b.net))}** · Biggest win: **${money(b.best)}**` : 'No hands played yet. `deal me in 100`' },
          { name: 'Whole server', value: h && h.hands ? `Hands: **${h.hands}** · Players won **${pct(h.w, h.hands)}** · lost **${pct(h.l, h.hands)}**\nPlayers overall: **${h.net >= 0 ? '+' : '-'}${money(Math.abs(h.net))}**` : 'No hands yet.' },
        ).setFooter({ text: 'Fair deck every hand · 50/50 table: every tie goes to you · blackjack pays 3:2 · 5-card Charlie' });
      return m.reply({ embeds: [e] }).catch(() => {});
    }
    // !rob bj (24h casino ban) · !rob slots / roulette (48h): get half of what you've lost at that game back
    if (c === '!rob' && /^(bj|blackjack|casino|slots?|roulette|rl)$/i.test(parts[1] || '')) {
      const g = /^slots?$/i.test(parts[1]) ? { k: 'slots', f: 'slotsLost', h: 48, n: 'slot machine', act: 'took a crowbar to the slot machine' } : /^(roulette|rl)$/i.test(parts[1]) ? { k: 'roulette', f: 'rlLost', h: 48, n: 'roulette table', act: 'grabbed the roulette wheel and ran' } : { k: 'bj', f: 'bjLost', h: 24, n: 'blackjack table', act: 'flipped the blackjack table' };
      if (require('./crime').jailedFor(m.author.id)) return m.reply("🚔 You can't rob a casino from a jail cell.").catch(() => {});
      const d = load(); const u = user(d, m.author.id);
      if (u.casinoBan > Date.now()) return m.reply(banMsg(u.casinoBan - Date.now())).catch(() => {});
      const take = Math.floor(Math.max(0, u[g.f] || 0) / 2);
      if (take < 1) return m.reply(`You're not down at the ${g.n}. Nothing to rob back. Go lose some money first.`).catch(() => {});
      u.cash += take; u[g.f] = 0; u.casinoBan = Date.now() + g.h * 3600000; save(d);
      const pf = pickArt(`rob_${g.k}`) || pickArt('rob'); const pic = pf ? art(pf) : null; // casino_rob_slots_01.jpg etc, falls back to casino_rob
      const e = new EmbedBuilder().setColor(0xa855f7).setTitle('🎰💰 CASINO ROBBED')
        .setDescription(`**${m.member.displayName}** ${g.act} and robbed back **${money(take)}**, half of everything they lost there.\n🚫 Security threw them out. **Banned from the whole casino for ${g.h} hours.**\nWallet: **${money(u.cash)}**`);
      if (pic) e.setImage(`attachment://${pic.name}`);
      const sc = m.guild.channels.cache.find((x) => /police-scanner|scanner/i.test(x.name));
      if (sc) sc.send({ content: `📻 **DALBA COUNTY DISPATCH**\n> Robbery at the casino ${g.n}. Suspect **${m.member.displayName}** fled with ${money(take)}. The raccoon pit boss is "shaken but okay."`, allowedMentions: { parse: [] } }).catch(() => {});
      return m.channel.send({ embeds: [e], files: pic ? [pic] : [] }).catch(() => {});
    }
    if (['!blackjack', '!bj', '!slots', '!slot'].includes(c) && banLeft(m.author.id)) return m.reply(banMsg(banLeft(m.author.id))).catch(() => {});
    if (c === '!blackjack' || c === '!bj') {
      if (!inCasino(m)) return casinoOnly();
      const d = load(); const u = user(d, m.author.id); const bet = parseBet(u, parts[1] || String(lastBet.get(m.author.id) || 100));
      if (!bet) return m.reply('Use: `!blackjack 100` (or `!bj all`)');
      if (bet > u.cash) return m.reply(`You only have ${money(u.cash)}. Try \`!work\` or \`!daily\`.`);
      u.cash -= bet; save(d);
      lastBet.set(m.author.id, bet);
      return startBJ(m, bet);
    }
    if (c === '!slots' || c === '!slot') {
      if (!inCasino(m)) return casinoOnly();
      const d = load(); const u = user(d, m.author.id); const bet = parseBet(u, parts[1]);
      if (!bet) return m.reply('Use: `!slots 100`');
      if (bet > u.cash) return m.reply(`You only have ${money(u.cash)}.`);
      const { r, mult } = slotSpin();
      const win = Math.floor(bet * mult); u.cash += win - bet; if (win > bet) u.won += win - bet; else u.lost += bet - win; u.slotsLost = (u.slotsLost || 0) + (bet - win); save(d);
      const line = mult >= 30 ? '🚨 **JACKPOT!!!** 🚨' : mult >= 3 ? '🔥 **BIG WIN!**' : mult > 0 ? '😏 Small win.' : pick(['💸 The house thanks you.', '🦝 A raccoon stole your coins.', '🌴 Better luck next spin.']);
      if (mult >= 10) emit('dalba:bigwin', m.member, win, 'slots');
      const jp = mult >= 10 ? art('slots_jackpot.jpg') : null;
      return m.reply({ content: `🎰 | ${r.join(' | ')} |\n${line} ${mult > 0 ? `**+${money(win - bet)}**` : `**-${money(bet)}**`} · wallet ${money(u.cash)}`, files: jp ? [jp] : [] });
    }
    if (c === '!heist') {
      // 9 heists: !heist rolls a random one (big ones are rare), !heist list = odds
      const H = [
        { k: 'gas', name: '🏪 a gas station', crew: 1, odds: 0.7, pay: [500, 1200], jail: 30, lose: 0.3, bank: 0,
          win: ['Walked out with the register and three hot dogs off the roller.', 'The cashier was asleep. Took the cash and left a 5-star review.'],
          loseLines: ['Tripped over the slushie machine. Blue raspberry everywhere. Cops followed the trail.', 'Wore a pantyhose mask. Could not breathe. Passed out by the beef jerky.'] },
        { k: 'icecream', name: '🍦 the ice cream truck', crew: 1, odds: 0.65, pay: [600, 1500], jail: 30, lose: 0.3, bank: 0,
          win: ['Hijacked it and drove off playing the song at full volume. Nobody suspected a thing.', 'Sold the whole truck of ice cream to kids at a pool party. Profit.'],
          loseLines: ['Got chased down by 30 kids on bikes. They were faster.', 'The ice cream man knew karate. Like, real karate.'] },
        { k: 'train', name: '🚂 the Key West tourist train', crew: 2, odds: 0.6, pay: [1500, 3000], jail: 60, lose: 0.4, bank: 0,
          win: ['Robbed it at 4 mph. Walked away at 5 mph.', 'Tourists thought it was part of the tour and tipped the crew.'],
          loseLines: ['The train goes 4 mph. Somehow you still missed it.', 'A chicken on the tracks blew your cover. Long story.'] },
        { k: 'pawn', name: '💍 a Miami pawn shop', crew: 2, odds: 0.55, pay: [2000, 4000], jail: 60, lose: 0.4, bank: 0,
          win: ['Cleaned out the gold chain case. Wearing all of them at once now.', 'Pawned the pawn shop\'s stuff back to the pawn shop. Twice.'],
          loseLines: ['The owner had a shotgun, a parrot and a lawyer. The parrot called the cops.', 'Tried to pawn the getaway car mid-robbery. Got caught mid-negotiation.'] },
        { k: 'yacht', name: '🛥️ a yacht in Fort Lauderdale', crew: 3, odds: 0.5, pay: [4000, 8000], jail: 120, lose: 0.5, bank: 0,
          win: ['Crashed a crypto party, took the safe, left on the dinghy.', 'Posed as the DJ, played one song, stole everything.'],
          loseLines: ['Nobody on the crew could drive a boat. Spun in circles for an hour until the Coast Guard showed up.', 'Got seasick before even reaching the safe.'] },
        { k: 'cruise', name: '🎰 a casino cruise to nowhere', crew: 3, odds: 0.45, pay: [5000, 10000], jail: 120, lose: 0.5, bank: 0,
          win: ['Cleaned out the cage and jumped onto a passing banana boat.', 'Won the robbery AND a buffet. Big night.'],
          loseLines: ['The cruise goes nowhere. So did you. Straight into the ship brig.', 'Hit the buffet first. Fell asleep. Woke up in cuffs.'] },
        { k: 'armored', name: '🚚 an armored truck', crew: 4, odds: 0.4, pay: [10000, 20000], jail: 240, lose: 0.75, bank: 0,
          win: ['Blocked it in with a broken-down boat trailer. Classic.', 'The guard was on his lunch break. 2-hour lunch break.'],
          loseLines: ['Tried to open the back with a can opener.', 'The guard was a retired Navy SEAL. He was not on break.'] },
        { k: 'rocket', name: '🚀 a rocket launch gift shop', crew: 4, odds: 0.35, pay: [12000, 25000], jail: 240, lose: 0.75, bank: 0,
          win: ['Took every astronaut ice cream in the building. Turns out it sells.', 'Escaped in a moon buggy replica. It actually worked.'],
          loseLines: ['Hid inside a rocket. It launched. Landed in the ocean. Coast Guard again.', 'Set off the launch countdown alarm. 10 minutes of sirens.'] },
        { k: 'vault', name: '🏛️ the Florida Federal Gold Vault', crew: 5, odds: 0.3, pay: [25000, 50000], jail: 480, lose: 1.0, bank: 0.25,
          win: ['Drilled in from a sewer under a Waffle House. Legends.', 'Walked out with gold bars stuffed in cargo shorts. Every pocket.'],
          loseLines: ['The tunnel came up in the police station. Again.', 'Someone wore Crocs. They squeaked on the marble floor the entire time.'] },
      ];
      const W = { gas: 25, icecream: 22, train: 16, pawn: 13, yacht: 9, cruise: 7, armored: 4, rocket: 3, vault: 1 }; // chance out of 100
      const list = () => `💼 **HEISTS** · type \`!heist\` and fate picks the job. 2-hour cooldown, crews up to 6\n${H.map((h) => `**${W[h.k]}%** ${h.name} · crew ${h.crew}+ · ${Math.round(h.odds * 100)}% · **${money(h.pay[0])}–${money(h.pay[1])}** each· fail = lose ${Math.round(h.lose * 100)}% wallet${h.bank ? ` + ${Math.round(h.bank * 100)}% bank` : ''} + ${h.jail >= 60 ? `${h.jail / 60}h` : `${h.jail}m`} jail`).join('\n')}\n-# Every extra crew member past the minimum adds +5% odds (max +20%). Big scores, big consequences.`;
      if (/^(list|odds|info|help)$/i.test(parts[1] || '')) return m.reply(list());
      const d = load(); const u = user(d, m.author.id); const now = Date.now();
      if (now - u.lastHeist < 2 * 3600e3) return m.reply(`🚨 The cops are still looking for you. Lay low for **${fmtWait(2 * 3600e3 - (now - u.lastHeist))}**.`);
      let roll = Math.random() * 100; const pickH = H.find((h) => (roll -= W[h.k]) < 0) || H[0];
      const target = pickH.name; const need = pickH.crew;
      const crew = new Set([m.author.id]);
      const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('heist:join').setLabel('Join the crew').setEmoji('🔫').setStyle(ButtonStyle.Danger));
      const e = () => new EmbedBuilder().setColor(0xef4444).setTitle(`💼 HEIST: ${target}`)
        .setDescription(`<@${m.author.id}> is planning a heist on **${target}**.\nCrew (${crew.size}/6): ${[...crew].map((x) => `<@${x}>`).join(' ')}\n\nNeed at least **${need}**. Pays **${money(pickH.pay[0])}–${money(pickH.pay[1])}** each. Leaving in ${need === 1 ? '30' : '60'} seconds.`);
      const msg = await m.reply({ embeds: [e()], components: [row], allowedMentions: { parse: [] } });
      const col = msg.createMessageComponentCollector({ time: need === 1 ? 30000 : 60000 });
      col.on('collect', async (i) => {
        if (crew.has(i.user.id)) return i.reply({ content: "You're already in.", ephemeral: true });
        const dd = load(); const uu = user(dd, i.user.id);
        if (Date.now() - uu.lastHeist < 2 * 3600e3) return i.reply({ content: `Lay low first: ${fmtWait(2 * 3600e3 - (Date.now() - uu.lastHeist))}.`, ephemeral: true });
        try { if (require('./crime').jailedFor(i.user.id)) return i.reply({ content: "You're in jail.", ephemeral: true }); } catch {}
        if (crew.size >= 6) return i.reply({ content: 'Crew is full.', ephemeral: true });
        crew.add(i.user.id); return i.update({ embeds: [e()] });
      });
      col.on('end', async () => {
        const dd = load(); const ids = [...crew];
        if (ids.length < need) { await msg.edit({ embeds: [e().setDescription(`Not enough crew showed up (needed ${need}). Heist cancelled.`)], components: [] }); return; }
        const chance = pickH.odds + Math.min(0.2, 0.05 * (ids.length - need));
        const ok = Math.random() < chance;
        for (const id of ids) user(dd, id).lastHeist = Date.now();
        let text;
        if (ok) {
          const each = rnd(pickH.pay[0], pickH.pay[1]); const pot = each * ids.length;
          for (const id of ids) user(dd, id).cash += each;
          text = `✅ **CLEAN GETAWAY.** ${pick(pickH.win)}\nThe crew took **${money(pot)}**. Everyone gets **${money(each)}**.`;
          emit('dalba:heist', m.guild, ids, true, target, pot);
        } else {
          let seized = 0; for (const id of ids) { const x = user(dd, id); const l = Math.floor(Math.max(0, x.cash) * pickH.lose); const b = Math.floor(Math.max(0, x.bank || 0) * (pickH.bank || 0)); x.cash -= l; x.bank = (x.bank || 0) - b; seized += l + b; }
          text = `🚔 **BUSTED.** ${pick(pickH.loseLines)}\nThe feds seized **${money(seized)}**: every crew member lost **${Math.round(pickH.lose * 100)}%** of their wallet${pickH.bank ? ` and **${Math.round(pickH.bank * 100)}%** of their bank` : ''}, and got **${pickH.jail >= 60 ? `${pickH.jail / 60} hour${pickH.jail > 60 ? 's' : ''}` : `${pickH.jail} minutes`}** in county.`;
          emit('dalba:heist', m.guild, ids, false, target, 0);
        }
        save(dd);
        if (!ok && pickH.jail) { for (const id of ids) { const mem = m.guild.members.cache.get(id) || await m.guild.members.fetch(id).catch(() => null); if (mem) { try { await require('./crime').jailMember(mem, pickH.jail, `botched heist on ${target}`); } catch (err) { console.error('heist jail', err.message); } } } }
        const hp = art(ok ? 'heist_win.jpg' : 'heist_bust.jpg');
        const he = new EmbedBuilder().setColor(ok ? 0x22c55e : 0xef4444).setTitle(`💼 HEIST: ${target}`).setDescription(`${text}\n\nCrew: ${ids.map((x) => `<@${x}>`).join(' ')}`);
        if (hp) he.setImage(`attachment://${hp.name}`);
        await msg.edit({ embeds: [he], components: [], files: hp ? [hp] : [] });
      });
      return;
    }
    if (c === '!shop' || c === '!store') {
      const e = new EmbedBuilder().setColor(0xf97316).setTitle('🛍️ Dalba County Shop').setDescription(SHOP.map((s) => `**${s.name}** · ${money(s.price)}\n${s.desc}\n\`!buy ${s.key}\``).join('\n\n'))
        .setFooter({ text: 'Earn with !daily, !work, !heist · gamble in the casino with !blackjack and !slots' });
      return m.reply({ embeds: [e] });
    }
    if (c === '!buy') {
      const it = SHOP.find((s) => s.key === (parts[1] || '').toLowerCase());
      if (!it && parts[1]) return; // stock buys are handled by trade.js
      if (!it) return m.reply('Use: `!buy certified` / `!buy party` / `!buy highroller` / `!buy kingpin`. See `!shop`.');
      const d = load(); const u = user(d, m.author.id);
      if (u.cash < it.price) return m.reply(`You need ${money(it.price)}. You have ${money(u.cash)}.`);
      if (it.type === 'role') {
        let role = m.guild.roles.cache.find((r) => r.name === it.name);
        if (role && m.member.roles.cache.has(role.id)) return m.reply('You already own that.');
        if (shopBusy.has(m.author.id)) return m.reply('Hold on, your last purchase is still going through.');
        shopBusy.add(m.author.id);
        try {
          // charge first in one synchronous step, then give the role; refund if the role fails
          { const d1 = load(); const u1 = user(d1, m.author.id); if (u1.cash < it.price) return m.reply(`You need ${money(it.price)}. You have ${money(u1.cash)}.`); u1.cash -= it.price; save(d1); }
          if (!role) role = await m.guild.roles.create({ name: it.name, color: it.color, reason: 'Shop role' }).catch(() => null);
          const ok = role ? await m.member.roles.add(role).then(() => true).catch(() => false) : false;
          if (!ok) { const d2 = load(); user(d2, m.author.id).cash += it.price; save(d2); return m.reply("Couldn't give you that role right now. You've been refunded."); }
          return m.reply(`🛍️ You bought **${it.name}**. Wallet: ${money(user(load(), m.author.id).cash)}`);
        } finally { shopBusy.delete(m.author.id); }
      }
      // VIP party
      u.cash -= it.price; save(d);
      const arts = ['card_fm2_16.jpg', 'card_fm2_17.jpg', 'card_fm2_18.jpg'].filter((f) => fs.existsSync(path.join(__dirname, f)));
      const ch = casinoCh(m.guild) || m.channel;
      const files = arts.length ? [new AttachmentBuilder(path.join(__dirname, pick(arts)), { name: 'vip-party.jpg' })] : [];
      await ch.send({ content: `🎰🍾 **${m.member.displayName}** just threw a **VIP party** in the casino, with blackjack and hookers 🎰 Everybody in the casino gets a free round: **+$100** to the next 5 people who type \`!cheers\`!`, files });
      partyTickets.set(m.guild.id, { left: 5, claimed: new Set() });
      emit('dalba:party', m.member);
      return m.reply(`🎉 Party's on. Wallet: ${money(u.cash)}`);
    }
    if (c === '!cheers') {
      const t = partyTickets.get(m.guild.id);
      if (!t || t.left <= 0) return;
      if (t.claimed.has(m.author.id)) return;
      t.claimed.add(m.author.id); t.left--;
      const d = load(); user(d, m.author.id).cash += 100; save(d);
      return m.react('🍾').catch(() => {});
    }
  });
  const partyTickets = new Map();
  const shopBusy = new Set();

  async function startBJ(m, bet) {
    const key = `${m.channel.id}:${m.author.id}`;
    if (games.has(key)) { const d = load(); user(d, m.author.id).cash += bet; save(d); return m.reply('You already have a hand going. Say **hit me** or **stay**.').catch(() => {}); }
    const deck = newDeck();
    const g = { key, ch: m.channel, user: m.author.id, name: m.member.displayName, bet, deck, hand: [deck.pop(), deck.pop()], dealer: [deck.pop(), deck.pop()] };
    games.set(key, g); arm(g);
    if (val(g.hand) === 21) return finishBJ(g, 'natural');
    const d = load(); const canD = user(d, g.user).cash >= bet;
    return g.ch.send(`🃏 *${say('open', g.name, money(bet))}*\n${tbl(g)}\nSay **hit me**, **stay**${canD ? ', or **double**' : ''}.\n-# 50/50 table: every tie goes to you · blackjack pays 3:2 · 5 cards without busting wins`).catch(() => {});
  }
  function arm(g) { clearTimeout(g.t); g.t = setTimeout(() => { if (games.get(g.key) === g) { g.ch.send(`⏰ ${g.name} froze up. Dealer stands you.`).catch(() => {}); finishBJ(g); } }, 120000); }

  async function finishBJ(g, how = '') {
    games.delete(g.key); clearTimeout(g.t);
    const d = load(); const u = user(d, g.user);
    const p = val(g.hand); let result; let payout = 0; const lines = [];
    if (how === 'natural') { payout = Math.floor(g.bet * 2.5); result = `🃏 **BLACKJACK!** Pays 3:2, **+${money(payout - g.bet)}**`; lines.push(tbl(g, true)); }
    else if (how === 'charlie') { payout = g.bet * 2; result = `🖐️ **5-CARD CHARLIE!** Five cards without busting = automatic win, **+${money(g.bet)}**. *${say('win')}*`; }
    else if (p > 21) { result = `💥 **BUST** with ${p}. -${money(g.bet)}. *${say('bust')}*`; }
    else {
      lines.push(`Dealer flips ${show([g.dealer[1]])}... **${val(g.dealer)}**`);
      while (val(g.dealer) < 17) { g.dealer.push(g.deck.pop()); lines.push(`draws ${show([g.dealer[g.dealer.length - 1]])} → **${val(g.dealer)}**`); }
      const dv = val(g.dealer);
      if (dv > 21) { payout = g.bet * 2; result = `💰 Dealer **BUSTS** with ${dv}! You win **+${money(g.bet)}**. *${say('win')}*`; }
      else if (p > dv) { payout = g.bet * 2; result = `💰 Your ${p} beats ${dv}. You win **+${money(g.bet)}**. *${say('win')}*`; }
      else if (p === dv) { payout = g.bet * 2; result = `💰 Tie at ${p}, and every tie goes to the player. You win **+${money(g.bet)}**. *${say('win')}*`; }
      else { result = `❌ Dealer's ${dv} beats your ${p}. -${money(g.bet)}. *${say('lose')}*`; }
    }
    u.cash += payout; if (payout > g.bet) u.won += payout - g.bet; else u.lost += g.bet - payout; u.bjLost = (u.bjLost || 0) + (g.bet - payout);
    const bs = (u.bj ||= { hands: 0, w: 0, l: 0, p: 0, net: 0, best: 0 }); bs.hands++; bs.net += payout - g.bet; if (payout > g.bet) { bs.w++; bs.best = Math.max(bs.best, payout - g.bet); } else if (payout < g.bet) bs.l++; else bs.p++;
    const hs = (d.house ||= { hands: 0, w: 0, l: 0, p: 0, net: 0 }); hs.hands++; hs.net += payout - g.bet; if (payout > g.bet) hs.w++; else if (payout < g.bet) hs.l++; else hs.p++;
    save(d);
    if (payout - g.bet >= 2000) { const mem = g.ch.guild?.members.cache.get(g.user); if (mem) emit('dalba:bigwin', mem, payout - g.bet, 'blackjack'); }
    const pf = payout > g.bet ? pickArt('win') : payout < g.bet ? pickArt('bust') : null; const pic = pf ? art(pf) : null;
    await g.ch.send({ content: `${lines.join('\n')}${lines.length ? '\n' : ''}${result}\nWallet: **${money(u.cash)}** · say **deal me in** to go again`, files: pic ? [pic] : [] }).catch(() => {});
  }

  // chat moves: "hit me", "stay", "double", "deal me in 100"
  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    const t = (m.content || '').trim();
    const g = games.get(`${m.channel.id}:${m.author.id}`);
    try {
      if (g) {
        if (HIT_RE.test(t)) {
          g.hand.push(g.deck.pop()); arm(g);
          const c = g.hand[g.hand.length - 1]; const v = val(g.hand);
          if (v > 21) { await g.ch.send(`🃏 *${say('hit')}* ${show([c])} → **${v}**`).catch(() => {}); return finishBJ(g); }
          if (g.hand.length >= 5) { await g.ch.send(`🃏 ${show([c])} → **${v}** with 5 cards...`).catch(() => {}); return finishBJ(g, 'charlie'); }
          if (v === 21) { await g.ch.send(`🃏 ${show([c])} → **21!** Dealer's turn.`).catch(() => {}); return finishBJ(g); }
          return g.ch.send(`🃏 *${say('hit')}* ${show([c])}\n**${g.name}:** ${show(g.hand)} → **${v}**\n**hit me** or **stay**?`).catch(() => {});
        }
        if (DOUBLE_RE.test(t)) {
          const d = load(); const u = user(d, g.user);
          if (g.hand.length !== 2) return m.reply('You can only double on your first two cards. **hit me** or **stay**?').catch(() => {});
          if (u.cash < g.bet) return m.reply(`Not enough to double, you've got ${money(u.cash)}. **hit me** or **stay**?`).catch(() => {});
          u.cash -= g.bet; save(d); g.bet *= 2; g.hand.push(g.deck.pop());
          await g.ch.send(`🃏 **DOUBLE DOWN** to ${money(g.bet)}. One card: ${show([g.hand[2]])} → **${val(g.hand)}**`).catch(() => {});
          return finishBJ(g);
        }
        if (STAND_RE.test(t)) { await g.ch.send(`✋ ${g.name} stays on **${val(g.hand)}**.`).catch(() => {}); return finishBJ(g); }
        return;
      }
      const dm = t.match(DEAL_RE);
      if (dm && inCasinoCh(m)) {
        if (require('./crime').jailedFor(m.author.id)) return m.reply('🚔 No gambling from a jail cell.').catch(() => {});
        if (require('./jobs').busyFor(m.author.id)) return m.reply('🕗 You\'re on the clock. No blackjack until your shift ends.').catch(() => {});
        { const x = load().users[m.author.id]; if (x && x.casinoBan > Date.now()) { const t = Math.ceil((x.casinoBan - Date.now()) / 60000); return m.reply(`🚫 You're banned from the casino for robbing it. Come back in ${Math.floor(t / 60)}h ${t % 60}m.`).catch(() => {}); } }
        const d = load(); const u = user(d, m.author.id);
        const bet = parseBet(u, (dm[1] || String(lastBet.get(m.author.id) || 100)).replace(/[$,]/g, ''));
        if (!bet) return;
        if (bet > u.cash) return m.reply(`You only have ${money(u.cash)}. Try \`!work\` or \`!daily\`.`).catch(() => {});
        u.cash -= bet; save(d); lastBet.set(m.author.id, bet);
        return startBJ(m, bet);
      }
    } catch (e) { console.error('bj', e.message); }
  });
};
