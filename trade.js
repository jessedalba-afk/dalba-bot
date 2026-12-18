// Paper trading: buy/sell real stocks & crypto at live prices with Dalba Bucks.
// !short TSLA 500 · !cover TSLA all|50% · !buy BTC 500 · !buy TSLA all · !sell BTC all · !sell TSLA 50% · !sell ETH 200 · !portfolio [@user] · !price NVDA · !traders
const fs = require('fs');
const path = require('path');
const { EmbedBuilder, AttachmentBuilder } = require('discord.js');

const FILE = path.join(__dirname, 'econ.json');
const load = () => { try { const d = JSON.parse(fs.readFileSync(FILE, 'utf8')); d.users ||= {}; return d; } catch { return { users: {} }; } };
const save = (d) => { try { fs.writeFileSync(FILE, JSON.stringify(d)); } catch (e) { console.error('trade save', e.message); } };
const user = (d, id) => (d.users[id] ||= { cash: 100, lastWork: 0, lastDaily: 0, lastHeist: 0, won: 0, lost: 0 });
const LOGFILE = path.join(__dirname, 'tradelog.json');
const logTrade = (id, sym, kind, pl) => {
  try {
    const log = (() => { try { return JSON.parse(fs.readFileSync(LOGFILE, 'utf8')); } catch { return []; } })();
    log.push({ t: Date.now(), id, sym, kind, pl: Math.round(pl * 100) / 100 });
    if (log.length > 3000) log.splice(0, log.length - 3000); // keep most recent 3000
    fs.writeFileSync(LOGFILE, JSON.stringify(log));
  } catch (e) { console.error('tradelog', e.message); }
};
const money = (n) => `${n < 0 ? '-' : ''}$${(Math.round(Math.abs(n) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: Math.abs(n) < 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const qtyStr = (q) => (q >= 1 ? q.toLocaleString('en-US', { maximumFractionDigits: 4 }) : q.toPrecision(4));
const FEE = 0.005; // 0.5% broker fee each way
const CRYPTO = new Set(['BTC', 'ETH', 'SOL', 'DOGE', 'XRP', 'ADA', 'LTC', 'BNB', 'AVAX', 'SHIB', 'PEPE', 'DOT', 'LINK', 'MATIC', 'TRX']);
const cache = new Map(); // sym -> {p, name, t}

async function quote(sym) {
  sym = sym.toUpperCase().replace(/^\$/, '');
  if (!/^[A-Z]{1,6}$/.test(sym)) return null;
  const c = cache.get(sym); if (c && Date.now() - c.t < 60e3) return c;
  const ySym = CRYPTO.has(sym) ? `${sym}-USD` : sym;
  try {
    const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ySym)}?range=1d&interval=5m`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!r.ok) return null;
    const j = await r.json(); const m = j?.chart?.result?.[0]?.meta; const p = m?.regularMarketPrice;
    if (!(p > 0)) return null;
    const q = { sym, p, name: m.longName || m.shortName || ySym, prev: m.chartPreviousClose || p, crypto: CRYPTO.has(sym), t: Date.now() };
    cache.set(sym, q); return q;
  } catch { return null; }
}
const art = (kind) => { try { const files = fs.readdirSync(__dirname).filter((f) => new RegExp(`^${kind}_\\d+\\.jpg$`).test(f)); if (!files.length) return null; const f = require('./artdeck').next(kind, files); return new AttachmentBuilder(path.join(__dirname, f), { name: f }); } catch { return null; } };
const send = (ch, e, kind) => { const a = kind ? art(kind) : null; if (a) e.setImage(`attachment://${a.name}`); return ch.send({ embeds: [e], files: a ? [a] : [] }).catch(() => {}); };

const ROASTS = [
  (j) => `🕗 Trading on the clock as **${j}**. Your manager is watching you from the security camera.`,
  (j) => `🕗 Bro is supposed to be working as **${j}** and he's day trading in the walk-in freezer.`,
  (j) => `🕗 HR has been notified. **${j}** by day, Wall Street wolf on the toilet break.`,
  (j) => `🕗 Clocked in as **${j}** and checking charts every 4 minutes. Customers are waiting, king.`,
  (j) => `🕗 Imagine getting paid as **${j}** just to stare at candles on your cracked phone.`,
  (j) => `🕗 The other **${j}** employees are covering your shift while you "research the market."`,
  (j) => `🕗 Your boss asked what you're doing. You said "diversifying." You work as **${j}**.`,
];
const roast = (m) => (m._shift ? `\n\n${ROASTS[Math.floor(Math.random() * ROASTS.length)](m._shift)}` : '');

const SHOP_KEYS = ['certified', 'party', 'highroller', 'kingpin'];
// live value of someone's holdings: stocks at the current price, shorts at what they'd pay out right now.
// The leaderboard, !bal, !bank, !rich and !id all use this, so every net worth number matches.
async function holdings(u) {
  let stk = 0; let sh = 0;
  for (const [sym, h] of Object.entries(u?.stocks || {})) { const q = await quote(sym); stk += q ? h.qty * q.p : (h.cost || 0); }
  for (const [sym, h] of Object.entries(u?.shorts || {})) { const q = await quote(sym); sh += q ? Math.max(0, h.col + h.qty * (h.entry - q.p)) : (h.col || 0); }
  return { stk, sh };
}
async function closeAll(m, longs, shorts) {
  // jail check (work is fine)
  try { const left = require('./crime').jailedFor(m.author.id); if (left) return m.reply(`🚔 No trading from county jail. ${Math.ceil(left / 60000)}m left.`).catch(() => {}); } catch {}
  try { const J = require('./jobs'); if (J.busyFor(m.author.id)) m._shift = J.jobOf(m.author.id)?.name || 'your job'; } catch {}
  // 1) get every price first (network), 2) then load + change + save with no awaits in between,
  // so nothing else can write econ.json mid-trade and no stale copy can overwrite it (no dupes).
  const peek = user(load(), m.author.id); const quotes = {};
  for (const sym of new Set([...(longs ? Object.keys(peek.stocks || {}) : []), ...(shorts ? Object.keys(peek.shorts || {}) : [])])) quotes[sym] = await quote(sym);
  const d = load(); const u = user(d, m.author.id); const lines = []; let got = 0; let tot = 0;
  if (longs) for (const [sym, h] of Object.entries(u.stocks || {})) {
    const q = quotes[sym]; if (!q) { lines.push(`⚠️ **${sym}** price feed down, skipped`); continue; }
    const net = h.qty * q.p * (1 - FEE); const pl = net - h.cost; u.cash += net; got += net; tot += pl; delete u.stocks[sym];
    lines.push(`${pl >= 0 ? '🟢' : '🔴'} Sold **${sym}** for **${money(net)}** (${pl >= 0 ? '+' : ''}${money(pl)})`);
    logTrade(m.author.id, sym, 'sell', pl);
  }
  if (shorts) for (const [sym, h] of Object.entries(u.shorts || {})) {
    const q = quotes[sym]; if (!q) { lines.push(`⚠️ **${sym}** short: price feed down, skipped`); continue; }
    const pay = Math.max(0, h.col + h.qty * (h.entry - q.p) - h.qty * q.p * FEE); const pl = pay - h.col; u.cash += pay; got += pay; tot += pl; delete u.shorts[sym];
    lines.push(`${pl >= 0 ? '🟢' : '🔴'} Covered **${sym}** short for **${money(pay)}** (${pl >= 0 ? '+' : ''}${money(pl)})${pay === 0 ? ' 💀 liquidated' : ''}`);
    logTrade(m.author.id, sym, 'cover', pl);
  }
  if (!lines.length) return m.reply(longs ? 'You don\'t own any stocks to sell. `!buy BTC 500` to start.' : 'You don\'t have any shorts open. `!buy TSLA short 500` to open one.').catch(() => {});
  u.tradePL = (u.tradePL || 0) + tot; save(d);
  return send(m.channel, new EmbedBuilder().setColor(tot >= 0 ? 0x22c55e : 0xef4444).setTitle(`${tot >= 0 ? '💰' : '📉'} ${longs && shorts ? 'SOLD EVERYTHING' : longs ? 'SOLD ALL STOCKS' : 'CLOSED ALL SHORTS'} · ${tot >= 0 ? `PROFIT +${money(tot)}` : `LOSS -${money(-tot)}`}`)
    .setDescription(`**${m.member.displayName}** cashed out.\n${lines.join('\n')}\n\n💵 Got back **${money(got)}** · ${tot >= 0 ? '🟢 Profit' : '🔴 Loss'} **${tot >= 0 ? '+' : ''}${money(tot)}** · wallet **${money(u.cash)}**` + roast(m)), tot >= 0 ? 'trade_win' : 'trade_loss');
}

module.exports = (client) => {
  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    let parts = (m.content || '').trim().split(/\s+/); let c = (parts[0] || '').toLowerCase();
    // the word "short" turns buy/sell into the short versions:
    //   !buy LVWR short [500]  = !short LVWR [500]   ·   !sell short all = close ALL shorts only (longs untouched)
    //   !sell short LVWR [50%] = !cover LVWR [50%]
    if ((c === '!buy' || c === '!sell') && parts.slice(1).some((x) => /^shorts?$/i.test(x))) {
      const rest = parts.slice(1).filter((x) => !/^shorts?$/i.test(x));
      if (c === '!buy') { c = '!short'; parts = ['!short', ...rest]; }
      else if (!rest.length || /^(all|everything)$/i.test(rest[0])) return closeAll(m, false, true);
      else { c = '!cover'; parts = ['!cover', ...rest]; }
    }
    // !short sell all = close ALL shorts only (longs untouched) · !short sell LVWR [50%] = close that one
    if (c === '!short' && /^(sell|close|cover)$/i.test(parts[1] || '')) {
      const rest = parts.slice(2);
      if (!rest.length || /^(all|everything)$/i.test(rest[0])) return closeAll(m, false, true);
      c = '!cover'; parts = ['!cover', ...rest];
    }
    if (!['!buy', '!sell', '!sellall', '!short', '!cover', '!coverall', '!portfolio', '!port', '!stocks', '!price', '!traders', '!trade', '!tradehistory', '!tradelog', '!resetpl'].includes(c)) return;
    // !buy with no ticker is the shop's command; leave it alone
    if (c === '!buy' && !(parts[1] && /^\$?[a-z]{1,6}$/i.test(parts[1]) && !SHOP_KEYS.includes(parts[1].toLowerCase()))) return;
    if (c === '!buy' && /^(pets?|rat|raccoon|goat|skunk|peacock|owl|pelican|python|snake|capuchin|monkey|panther|cat|macaw|parrot)$/i.test(parts[1] || '')) return; // pets are bought in fun3.js
    if (c === '!sellall') return closeAll(m, true, true); // everything: stocks and shorts
    if (c === '!sell' && (!parts[1] || /^(all|everything)$/i.test(parts[1]))) return closeAll(m, true, false); // !sell all = stocks only · !sell short all = shorts only
    if (c === '!coverall' || (c === '!cover' && (!parts[1] || /^all$/i.test(parts[1])))) return closeAll(m, false, true);
    if (c === '!trade') return m.reply('📈 **Paper trading** with real live prices:\n`!buy BTC 500` · `!buy TSLA all` · `!sell BTC all` · `!sell TSLA 50%` · `!portfolio` · `!price NVDA` · `!traders` · `!tradehistory`\n📉 Bet it goes DOWN: `!short TSLA 500` or `!buy TSLA short 500` · `!cover TSLA` or `!sell short TSLA` (lose up to what you put in)\n💸 `!sell all` sells all your stocks · `!sell short all` closes all your shorts · `!sellall` does both · no amount = all (`!buy BTC` uses your whole wallet)\n-# 0.5% broker fee each way. Stocks + crypto (BTC ETH SOL DOGE...).').catch(() => {});
    if (['!buy', '!sell', '!short', '!cover'].includes(c)) {
      try { const J = require('./jobs'); if (J.busyFor(m.author.id)) m._shift = J.jobOf(m.author.id)?.name || 'your job'; } catch {}
      try { const left = require('./crime').jailedFor(m.author.id); if (left) return m.reply(`🚔 No trading from county jail. ${Math.ceil(left / 60000)}m left.`).catch(() => {}); } catch {}
    }

    if (c === '!price') {
      const q = await quote(parts[1] || ''); if (!q) return m.reply('Couldn\'t find that ticker. Try `!price BTC` or `!price TSLA`.').catch(() => {});
      const ch = ((q.p - q.prev) / q.prev) * 100;
      return m.reply(`${ch >= 0 ? '🟢' : '🔴'} **${q.sym}** (${q.name}) · **${money(q.p)}** · ${ch >= 0 ? '+' : ''}${ch.toFixed(2)}% today`).catch(() => {});
    }

    if (c === '!buy') {
      const q = await quote(parts[1]); if (!q) return m.reply('Couldn\'t find that ticker. Try `!buy BTC 500` or `!buy TSLA 500`.').catch(() => {});
      const d = load(); const u = user(d, m.author.id); u.stocks ||= {};
      const amt = (!parts[2] || /^(all|max)$/i.test(parts[2])) ? Math.floor(u.cash) : Math.floor(Number(String(parts[2]).replace(/[$,]/g, '')));
      if (!(amt >= 10)) return m.reply('Minimum buy is $10. `!buy BTC 500`').catch(() => {});
      if (amt > u.cash) return m.reply(`You only have **${money(u.cash)}** on you.`).catch(() => {});
      const fee = amt * FEE; const qty = (amt - fee) / q.p;
      const h = (u.stocks[q.sym] ||= { qty: 0, cost: 0 }); h.qty += qty; h.cost += amt; u.cash -= amt; save(d);
      return send(m.channel, new EmbedBuilder().setColor(0x22c55e).setTitle(`📈 BOUGHT ${q.sym}`)
        .setDescription(`**${m.member.displayName}** bought **${qtyStr(qty)} ${q.sym}** at **${money(q.p)}** for **${money(amt)}**.\nNow holding **${qtyStr(h.qty)} ${q.sym}** · wallet **${money(u.cash)}**\n-# ${q.name} · 0.5% fee · \`!sell ${q.sym} all\` to cash out · \`!portfolio\`` + roast(m)), 'trade_buy');
    }

    if (c === '!sell') {
      const sym = (parts[1] || '').toUpperCase().replace(/^\$/, '');
      if (!(user(load(), m.author.id).stocks?.[sym]?.qty > 0)) return m.reply(`You don't own any **${sym || '???'}**. Check \`!portfolio\`.`).catch(() => {});
      const q = await quote(sym); if (!q) return m.reply('Price feed is down right now, try again in a minute.').catch(() => {});
      // fresh load AFTER the price fetch: nothing below awaits until save(), so no stale overwrite / double sell
      const d = load(); const u = user(d, m.author.id); const h = u.stocks?.[sym];
      if (!h || h.qty <= 0) return m.reply(`You don't own any **${sym}** anymore.`).catch(() => {});
      let qty; const a = String(parts[2] || 'all');
      if (/^(all|max)$/i.test(a)) qty = h.qty;
      else if (/%$/.test(a)) qty = h.qty * Math.min(100, Math.max(0, Number(a.slice(0, -1)))) / 100;
      else { const usd = Number(a.replace(/[$,]/g, '')); if (!(usd > 0)) return m.reply('Use `!sell BTC all`, `!sell BTC 50%` or `!sell BTC 200` (dollars).').catch(() => {}); qty = Math.min(h.qty, usd / q.p); }
      if (!(qty > 0)) return m.reply('Nothing to sell.').catch(() => {});
      const gross = qty * q.p; const net = gross * (1 - FEE); const costPart = h.cost * (qty / h.qty); const pl = net - costPart;
      h.qty -= qty; h.cost -= costPart; if (h.qty < 1e-9) delete u.stocks[sym];
      u.cash += net; u.tradePL = (u.tradePL || 0) + pl; save(d); logTrade(m.author.id, sym, 'sell', pl);
      return send(m.channel, new EmbedBuilder().setColor(pl >= 0 ? 0x22c55e : 0xef4444).setTitle(`${pl >= 0 ? '💰' : '📉'} SOLD ${sym} · ${pl >= 0 ? `PROFIT +${money(pl)}` : `LOSS -${money(-pl)}`}`)
        .setDescription(`**${m.member.displayName}** sold **${qtyStr(qty)} ${sym}** at **${money(q.p)}** for **${money(net)}**.\n${pl >= 0 ? '🟢 Profit' : '🔴 Loss'}: **${pl >= 0 ? '+' : ''}${money(pl)}** · wallet **${money(u.cash)}**\n-# All-time trading P/L: ${(u.tradePL >= 0 ? '+' : '') + money(u.tradePL)}`+roast(m)), pl >= 0 ? 'trade_win' : 'trade_loss');
    }

    if (c === '!short') {
      if (!parts[1]) return m.reply('Use: `!short TSLA 500` bets TSLA goes down (no amount = all your cash). `!cover TSLA` to close.').catch(() => {});
      const q = await quote(parts[1]); if (!q) return m.reply('Couldn\'t find that ticker. Try `!short TSLA 500`.').catch(() => {});
      const d = load(); const u = user(d, m.author.id); u.shorts ||= {};
      const amt = (!parts[2] || /^(all|max)$/i.test(parts[2])) ? Math.floor(u.cash) : Math.floor(Number(String(parts[2]).replace(/[$,]/g, '')));
      if (!(amt >= 10)) return m.reply('Minimum short is $10. `!short TSLA 500`').catch(() => {});
      if (amt > u.cash) return m.reply(`You only have **${money(u.cash)}** on you.`).catch(() => {});
      const qty = (amt * (1 - FEE)) / q.p;
      const h = (u.shorts[q.sym] ||= { qty: 0, entry: 0, col: 0 });
      h.entry = (h.entry * h.qty + q.p * qty) / (h.qty + qty); h.qty += qty; h.col += amt; u.cash -= amt; save(d);
      return send(m.channel, new EmbedBuilder().setColor(0xef4444).setTitle(`📉 SHORTED ${q.sym}`)
        .setDescription(`**${m.member.displayName}** is betting **${q.sym}** goes DOWN. Shorted **${qtyStr(qty)} ${q.sym}** at **${money(q.p)}** with **${money(amt)}** on the line.\nEvery 1% it drops, you make money. If it doubles, you lose it all.\n-# \`!cover ${q.sym} all\` to close · \`!portfolio\`` + roast(m)), 'trade_buy');
    }

    if (c === '!cover') {
      const sym = (parts[1] || '').toUpperCase().replace(/^\$/, '');
      if (!(user(load(), m.author.id).shorts?.[sym]?.qty > 0)) return m.reply(`You're not shorting **${sym || '???'}**. Check \`!portfolio\`.`).catch(() => {});
      const q = await quote(sym); if (!q) return m.reply('Price feed is down right now, try again in a minute.').catch(() => {});
      const d = load(); const u = user(d, m.author.id); const h = u.shorts?.[sym];
      if (!h || h.qty <= 0) return m.reply(`You're not shorting **${sym}** anymore.`).catch(() => {});
      const a = String(parts[2] || 'all'); let f = 1;
      if (/%$/.test(a)) f = Math.min(100, Math.max(0, Number(a.slice(0, -1)))) / 100;
      if (!(f > 0)) return m.reply('Use `!cover TSLA all` or `!cover TSLA 50%`.').catch(() => {});
      const qty = h.qty * f; const colPart = h.col * f;
      const payout = Math.max(0, colPart + qty * (h.entry - q.p) - qty * q.p * FEE); const pl = payout - colPart;
      h.qty -= qty; h.col -= colPart; if (h.qty < 1e-9) delete u.shorts[sym];
      u.cash += payout; u.tradePL = (u.tradePL || 0) + pl; save(d); logTrade(m.author.id, sym, 'cover', pl);
      return send(m.channel, new EmbedBuilder().setColor(pl >= 0 ? 0x22c55e : 0xef4444).setTitle(`${pl >= 0 ? '💰' : '📉'} COVERED ${sym} SHORT · ${pl >= 0 ? `PROFIT +${money(pl)}` : `LOSS -${money(-pl)}`}`)
        .setDescription(`**${m.member.displayName}** closed a **${sym}** short at **${money(q.p)}** (shorted at ${money(h.entry || q.p)}).\n${payout === 0 ? '💀 **LIQUIDATED.** It went the wrong way and took everything.\n' : ''}${pl >= 0 ? '🟢 Profit' : '🔴 Loss'}: **${pl >= 0 ? '+' : ''}${money(pl)}** · wallet **${money(u.cash)}**\n-# All-time trading P/L: ${(u.tradePL >= 0 ? '+' : '') + money(u.tradePL)}` + roast(m)), pl >= 0 ? 'trade_win' : 'trade_loss');
    }

    if (c === '!portfolio' || c === '!port' || c === '!stocks') {
      const t = m.mentions.members.first() || m.member; const d = load(); const u = user(d, t.id); const hs = Object.entries(u.stocks || {}); const ss = Object.entries(u.shorts || {});
      if (!hs.length && !ss.length) return m.reply(`${t.id === m.author.id ? 'You don\'t' : `${t.displayName} doesn't`} own anything yet. \`!buy BTC 500\` to start.`).catch(() => {});
      let total = 0; let cost = 0; const lines = [];
      for (const [sym, h] of hs) {
        const q = await quote(sym); const val = q ? h.qty * q.p : h.cost; total += val; cost += h.cost;
        const pl = val - h.cost; lines.push(`${pl >= 0 ? '🟢' : '🔴'} **${sym}** · ${qtyStr(h.qty)} · worth **${money(val)}** (${pl >= 0 ? '+' : ''}${money(pl)})`);
      }
      for (const [sym, h] of ss) {
        const q = await quote(sym); const val = q ? Math.max(0, h.col + h.qty * (h.entry - q.p)) : h.col; total += val; cost += h.col;
        const spl = val - h.col; lines.push(`${spl >= 0 ? '🟢' : '🔴'} 📉 **${sym} SHORT** · ${qtyStr(h.qty)} @ ${money(h.entry)} · worth **${money(val)}** (${spl >= 0 ? '+' : ''}${money(spl)})`);
      }
      const pl = total - cost;
      return send(m.channel, new EmbedBuilder().setColor(pl >= 0 ? 0x22c55e : 0xef4444).setTitle(`📊 ${t.displayName.toUpperCase()}'S PORTFOLIO`)
        .setDescription(`${lines.join('\n')}\n\n💼 Value: **${money(total)}** · ${pl >= 0 ? '🟢' : '🔴'} Open P/L: **${pl >= 0 ? '+' : ''}${money(pl)}**\n-# All-time realized P/L: ${((u.tradePL || 0) >= 0 ? '+' : '') + money(u.tradePL || 0)}`));
    }

    if (c === '!resetpl') { // Jesse only: zero someone's all-time trading P/L (holdings untouched)
      if (m.author.id !== m.guild.ownerId) return;
      const t = m.mentions.members.first() || m.member; const d = load(); user(d, t.id).tradePL = 0; save(d);
      return m.reply(`📊 Reset **${t.displayName}**'s all-time trading P/L to $0.`).catch(() => {});
    }

    if (c === '!traders') {
      const d = load(); const rows = Object.entries(d.users).filter(([, u]) => u.tradePL).sort((a, b) => b[1].tradePL - a[1].tradePL).slice(0, 10);
      if (!rows.length) return m.reply('No closed trades yet. Be the first: `!buy BTC 500`').catch(() => {});
      return send(m.channel, new EmbedBuilder().setColor(0xfacc15).setTitle('🏆 TOP TRADERS (realized P/L)')
        .setDescription(rows.map(([id, u], i) => `${['👑', '🥈', '🥉'][i] || `**${i + 1}.**`} <@${id}> · **${u.tradePL >= 0 ? '+' : ''}${money(u.tradePL)}**`).join('\n')));
    }

    if (c === '!tradehistory' || c === '!tradelog') {
      const t = m.mentions.members.first() || m.member;
      const log = (() => { try { return JSON.parse(fs.readFileSync(LOGFILE, 'utf8')); } catch { return []; } })();
      const filterSym = (parts[1] && !m.mentions.members.size) ? parts[1].toUpperCase().replace(/^\$/, '') : null;
      const rows = log.filter((r) => r.id === t.id && (!filterSym || r.sym === filterSym)).slice(-15).reverse();
      if (!rows.length) return m.reply(`No logged trades for ${t.displayName}${filterSym ? ` on **${filterSym}**` : ''} yet.`).catch(() => {});
      const lines = rows.map((r) => `${r.pl >= 0 ? '🟢' : '🔴'} **${r.sym}** · ${r.kind} · ${r.pl >= 0 ? '+' : ''}${money(r.pl)} · <t:${Math.floor(r.t / 1000)}:R>`);
      return send(m.channel, new EmbedBuilder().setColor(0x3b82f6).setTitle(`📜 ${t.displayName.toUpperCase()}'S TRADE HISTORY${filterSym ? ` · ${filterSym}` : ''}`)
        .setDescription(lines.join('\n') + '\n-# last 15 · `!tradehistory LVWR` to filter by symbol'));
    }
  });
};
module.exports.holdings = holdings;
module.exports.quote = quote;
