// Live money leaderboard: one message in the 💰 leaderboard channel, edited every 2 minutes
const fs = require('fs');
const path = require('path');
const { EmbedBuilder, ChannelType } = require('discord.js');

const loadJ = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')); } catch { return d; } };
const saveJ = (f, v) => { try { fs.writeFileSync(path.join(__dirname, f), JSON.stringify(v)); } catch (e) { console.error('save', f, e.message); } };
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const MEDALS = ['👑', '🥈', '🥉'];

module.exports = (client) => {
  const lastFetch = new Map();
  async function update() {
    for (const g of client.guilds.cache.values()) {
      const ch = g.channels.cache.find((c) => c.type === ChannelType.GuildText && /leaderboard|money-board|richest/i.test(c.name));
      if (!ch) continue;
      const E = loadJ('econ.json', { users: {} }); const S = loadJ('moneyboard.json', {});
      const jailed = loadJ('crime.json', { users: {} }).users || {};
      // full member fetch at most every 10 min (Discord rate-limits it); joins/leaves keep the cache current in between
      let members = g.members.cache;
      if (Date.now() - (lastFetch.get(g.id) || 0) > 10 * 60e3) { members = await g.members.fetch().catch(() => g.members.cache); lastFetch.set(g.id, Date.now()); }
      const humans = [...members.values()].filter((m) => !m.user.bot);
      // net worth = wallet + bank + stocks and shorts at LIVE prices (same number !bal, !bank, !rich and !id show)
      const H = require('./trade').holdings; const worth = {};
      for (const mm of humans) { const u = E.users?.[mm.id]; if (u && typeof u.cash === 'number') { const h = await H(u); worth[mm.id] = u.cash + (u.bank || 0) + h.stk + h.sh; } else worth[mm.id] = 100; } // new players start with $100
      const cashOf = (id) => worth[id];
      const rows = humans.map((m) => [m.id, { cash: cashOf(m.id) }]).sort((a, b) => b[1].cash - a[1].cash);
      const prev = S.prev || {};
      const shown = rows.slice(0, 100); // top 100, everyone counts even at $0
      const lines = shown.map(([id, u], i) => {
        const was = prev[id]; const diff = was == null ? '' : u.cash > was ? ' 📈' : u.cash < was ? ' 📉' : '';
        const jail = (jailed[id]?.jailUntil || 0) > Date.now() ? ' 🚔' : '';
        const broke = u.cash < 100 ? ' 💸' : '';
        const mem = members.get(id) || g.members.cache.get(id); const nm = (mem ? mem.displayName : 'Unknown').replace(/[\\*_~`|>#@<\[\]]/g, '').slice(0, 32) || 'Unknown';
        return `${MEDALS[i] || `**${i + 1}.**`} ${nm} · **${money(u.cash)}**${diff}${jail}${broke}`; // plain names: mentions in embeds show as "@" on mobile
      });
      const total = rows.reduce((a, [, u]) => a + u.cash, 0);
      const chunks = []; let cur = '';
      // 25 names per embed: Discord cuts off long mention-heavy embeds (it stopped rendering at #67)
      let n = 0; for (const l of lines) { if (n >= 25 || (cur + l).length > 1800) { chunks.push(cur); cur = ''; n = 0; } cur += l + '\n'; n++; }
      if (cur) chunks.push(cur);
      const embeds = chunks.map((c, i) => new EmbedBuilder().setColor(0xfacc15).setDescription(c)
        .setTitle(i === 0 ? `💰 DALBA NATION RICH LIST — TOP ${shown.length} (of ${rows.length} players)` : null));
      if (!embeds.length) embeds.push(new EmbedBuilder().setColor(0xfacc15).setTitle('💰 DALBA NATION RICH LIST — LIVE').setDescription('No players yet.'));
      embeds.push(new EmbedBuilder().setColor(0xfacc15)
        .setDescription(`💵 Total money in the server (wallet + bank + stocks and shorts at live prices): **${money(total)}**\n📈📉 since last update · 🚔 currently in jail · 💸 worth under $100\n-# Updates every 2 minutes · get rich: \`!work\` \`!fish\` \`!race\` \`!rob\` · deal me in 100`)
        .setTimestamp(new Date()));
      // Discord caps each message at 10 embeds / 6000 characters total, so spread everyone over as many messages as needed
      const groups = []; let g0 = []; let len = 0;
      for (const e of embeds) { const l = (e.data.title || '').length + (e.data.description || '').length; if (g0.length && (len + l > 5800 || g0.length >= 10)) { groups.push(g0); g0 = []; len = 0; } g0.push(e); len += l; }
      if (g0.length) groups.push(g0);
      const ids = S.msgIds || (S.msgId ? [S.msgId] : []); const keep = [];
      // edit the existing board in place; only post a new message if the old one is really gone (never on a hiccup)
      for (let i = 0; i < groups.length; i++) {
        let msg = null; let gone = !ids[i];
        if (ids[i]) { try { msg = await ch.messages.fetch(ids[i]); } catch (e) { if (e.code === 10008) gone = true; else { console.error('moneyboard fetch', e.message); return; } } }
        if (msg) { try { await msg.edit({ embeds: groups[i] }); } catch (e) { console.error('moneyboard edit', e.message); return; } }
        else if (gone) { msg = await ch.send({ embeds: groups[i], _keepCard: true }).catch((e) => { console.error('moneyboard send', e.message); return null; }); }
        if (msg) keep.push(msg.id);
      }
      for (const old of ids.slice(groups.length)) { const x = await ch.messages.fetch(old).catch(() => null); if (x) x.delete().catch(() => {}); }
      // keep the channel clean: the board is the only thing in it (old copies, pin notices, stray messages all go)
      if (keep.length === groups.length) try {
        const recent = await ch.messages.fetch({ limit: 100 });
        const junk = recent.filter((x) => !keep.includes(x.id));
        const fresh = junk.filter((x) => Date.now() - x.createdTimestamp < 13 * 24 * 3600e3);
        if (fresh.size > 1) await ch.bulkDelete(fresh, true).catch((e) => console.error('moneyboard sweep', e.message));
        else for (const x of fresh.values()) await x.delete().catch(() => {});
        for (const x of junk.filter((y) => !fresh.has(y.id)).values()) await x.delete().catch(() => {});
      } catch (e) { console.error('moneyboard sweep', e.message); }
      S.msgIds = keep; S.msgId = keep[0];
      S.prev = Object.fromEntries(rows.map(([id, u]) => [id, u.cash])); saveJ('moneyboard.json', S);
    }
  }
  // refresh a few seconds after any money change (spend, buy, pet, work payout...) instead of waiting 2 minutes
  let busy = false; let again = false; let t = null;
  const run = async () => { if (busy) { again = true; return; } busy = true; try { await update(); } catch (e) { console.error('moneyboard', e.message); } finally { busy = false; if (again) { again = false; setTimeout(run, 5000); } } };
  client.once('ready', () => {
    setTimeout(run, 15000); setInterval(run, 120000);
    fs.watchFile(path.join(__dirname, 'econ.json'), { interval: 3000 }, () => { clearTimeout(t); t = setTimeout(run, 5000); });
  });
};
