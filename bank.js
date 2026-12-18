// !bank: Dalba National Bank. Money in the bank can't be robbed or taken in races.
// !bank · !bank deposit 500|all · !bank withdraw 500|all  (also !deposit / !dep / !withdraw / !with)
const fs = require('fs');
const path = require('path');
const { EmbedBuilder } = require('discord.js');

const FILE = path.join(__dirname, 'econ.json');
const load = () => { try { const d = JSON.parse(fs.readFileSync(FILE, 'utf8')); d.users ||= {}; return d; } catch { return { users: {} }; } };
const save = (d) => { try { fs.writeFileSync(FILE, JSON.stringify(d)); } catch (e) { console.error('bank save', e.message); } };
const user = (d, id) => (d.users[id] ||= { cash: 100, lastWork: 0, lastDaily: 0, lastHeist: 0, won: 0, lost: 0 });
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const amtOf = (s, max) => { if (!s) return null; if (/^(all|max)$/i.test(s)) return Math.floor(max); const n = Math.floor(Number(String(s).replace(/[$,]/g, ''))); return Number.isFinite(n) && n > 0 ? n : null; };
const TELLER = ['The teller is a raccoon in a tie. He nods.', 'A pelican stamps your slip.', 'The vault door is held shut with a bungee cord. Totally safe.', 'Security guard is asleep, but the money is safe. Probably.'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

module.exports = (client) => {
  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    const parts = (m.content || '').trim().split(/\s+/);
    let c = (parts[0] || '').toLowerCase();
    let sub = (parts[1] || '').toLowerCase(); let arg = parts[2];
    if (['!deposit', '!dep'].includes(c)) { c = '!bank'; sub = 'deposit'; arg = parts[1]; }
    if (['!withdraw', '!with'].includes(c)) { c = '!bank'; sub = 'withdraw'; arg = parts[1]; }
    if (c !== '!bank') return;
    const jailLeft = (() => { try { return require('./crime').jailedFor(m.author.id); } catch { return 0; } })();
    const d = load(); const u = user(d, m.author.id); u.bank ||= 0;
    const card = (color, title, desc) => m.channel.send({ embeds: [new EmbedBuilder().setColor(color).setTitle(title).setDescription(desc)
      .setFooter({ text: 'Dalba National Bank · money in the bank can\'t be robbed' })] }).catch(() => {});

    if (sub === 'deposit' || sub === 'dep' || sub === 'd') {
      if (jailLeft) return m.reply('🚔 The bank doesn\'t take deposits from county jail.').catch(() => {});
      const a = amtOf(arg, u.cash); if (!a) return m.reply('Use: `!bank deposit 500` or `!bank deposit all`').catch(() => {});
      if (a > u.cash) return m.reply(`You only have **${money(u.cash)}** on you.`).catch(() => {});
      u.cash -= a; u.bank += a; save(d);
      return card(0x22c55e, '🏦 DEPOSITED', `**${m.member.displayName}** put **${money(a)}** in the bank.\n${pick(TELLER)}\n\n💵 Wallet: **${money(u.cash)}** · 🏦 Bank: **${money(u.bank)}**`);
    }
    if (sub === 'withdraw' || sub === 'with' || sub === 'w') {
      if (jailLeft) return m.reply('🚔 No ATMs in county jail.').catch(() => {});
      const a = amtOf(arg, u.bank); if (!a) return m.reply('Use: `!bank withdraw 500` or `!bank withdraw all`').catch(() => {});
      if (a > u.bank) return m.reply(`You only have **${money(u.bank)}** in the bank.`).catch(() => {});
      u.bank -= a; u.cash += a; save(d);
      return card(0xfacc15, '🏧 WITHDREW', `**${m.member.displayName}** pulled out **${money(a)}**. Careful, cash on you can get robbed.\n\n💵 Wallet: **${money(u.cash)}** · 🏦 Bank: **${money(u.bank)}**`);
    }
    const t = m.mentions.members.first() || m.member; const tu = user(d, t.id); tu.bank ||= 0; save(d);
    const { stk, sh } = await require('./trade').holdings(tu); // live prices, same as the leaderboard
    const pl = tu.tradePL || 0;
    return card(0x3b82f6, `🏦 ${t.displayName.toUpperCase()}'S ACCOUNT`, `💵 Wallet: **${money(tu.cash)}** (can be robbed)\n🏦 Bank: **${money(tu.bank)}** (safe)${stk ? `\n📈 Stocks: **${money(stk)}** (${Object.keys(tu.stocks).join(', ')})` : ''}${sh ? `\n📉 Shorts: **${money(sh)}** (${Object.keys(tu.shorts).join(', ')})` : ''}\n💰 Net worth: **${money(tu.cash + tu.bank + stk + sh)}**${pl ? `\n📊 All-time trading P/L (stocks + shorts): **${pl >= 0 ? '+' + money(pl) : '-' + money(-pl)}**` : ''}\n\n\`!bank deposit 500\` · \`!bank withdraw 500\` · use \`all\` for everything`);
  });
};
