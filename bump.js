// Bump system: every bump site pays, bumping all of them fast pays a Clean Sweep bonus.
// !bumpall shows a checklist of which sites are ready. Bump Squad role gets pinged when bumps are ready.
const fs = require('fs');
const path = require('path');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder } = require('discord.js');

const BUMP = '1581353416310136843';
const SITES = [
  { key: 'disboard', name: 'DISBOARD', re: /disboard/i, cd: 2 * 3600e3 },
  { key: 'dhbump', name: 'DH Bump', re: /dh ?bump|discord ?home/i, cd: 2 * 3600e3 },
  { key: 'discadia', name: 'Discadia', re: /discadia/i, cd: 24 * 3600e3 },
];
const REWARD = 200; const SWEEP_BONUS = 150; const SWEEP_WINDOW = 5 * 60e3;
const OK = /bump done|bumped|successfully|thank(s| you) for bumping/i;
const loadJ = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')); } catch { return d; } };
const saveJ = (f, v) => { try { fs.writeFileSync(path.join(__dirname, f), JSON.stringify(v)); } catch (e) { console.error('save', f, e.message); } };
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const B = () => { const d = loadJ('bumps.json', {}); d.sites ||= {}; d.users ||= {}; d.week ||= {}; d.sweep ||= {}; return d; };
const decks = {};
function art(kind) {
  const files = fs.readdirSync(__dirname).filter((f) => new RegExp(`^${kind}_\\d+\\.jpg$`).test(f));
  if (!files.length) return null;
  const f = require('./artdeck').next(kind, files); return new AttachmentBuilder(path.join(__dirname, f), { name: f });
}
const withArt = (e, kind) => { const a = art(kind); if (a) e.setImage(`attachment://${a.name}`); return { embeds: [e], files: a ? [a] : [] }; };
const ts = (ms) => `<t:${Math.floor(ms / 1000)}:R>`;
const isReady = (d, s, now = Date.now()) => { const st = d.sites[s.key]; return !st?.last || now - st.last >= s.cd; };

function checklist(d, now = Date.now()) {
  return SITES.map((s) => {
    const st = d.sites[s.key] || {};
    return isReady(d, s, now) ? `⏳ **${s.name}** · READY · \`/bump\` and pick ${s.name}` : `✅ **${s.name}** · bumped${st.by ? ` by <@${st.by}>` : ''} · ready again ${ts(st.last + s.cd)}`;
  }).join('\n');
}

module.exports = (client) => {
  async function squadRole(g) {
    let r = g.roles.cache.find((x) => x.name === '🚀 Bump Squad');
    if (!r) r = await g.roles.create({ name: '🚀 Bump Squad', color: 0x22d3ee, mentionable: false, reason: 'bump reminders' }).catch(() => null);
    return r;
  }
  const row = () => new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('bump:squad').setLabel('Ping me when bumps are ready').setEmoji('🔔').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('bump:top').setLabel('Bump leaderboard').setEmoji('🏆').setStyle(ButtonStyle.Secondary));
  const panel = (d, title) => {
    const top = Object.entries(d.week).sort((a, b) => b[1] - a[1])[0];
    return new EmbedBuilder().setColor(0x22d3ee).setTitle(title)
      .setDescription([
        `**Free money. Takes 30 seconds. Anyone can do it.**`,
        `**1.** In <#${BUMP}>, type \`/bump\` (don't press Enter yet)`,
        '**2.** A menu pops up. Click the one that says **DISBOARD** on the right, then press Enter',
        '**3.** Type `/bump` again and click **Discadia** → Enter',
        '**4.** Type `/bump` again and click **DH Bump** → Enter',
        `💵 **${money(REWARD)}** for each one · do all ${SITES.length} within 5 min = **${money(REWARD * SITES.length + SWEEP_BONUS)}** 🧹`,
        '⚠️ Skip the **Carl-bot** /bump. It does nothing.',
        '',
        checklist(d),
        top ? `\n👑 Top bumper this week: <@${top[0]}> · **${top[1]}** bumps` : '',
      ].join('\n'));
  };

  async function remind() {
    const d = B(); const now = Date.now(); const n = SITES.filter((s) => isReady(d, s, now)).length;
    if (!n || (d.reminded && now - d.reminded < 2 * 3600e3)) return;
    const ch = await client.channels.fetch(BUMP).catch(() => null); if (!ch) return;
    if (d.remindId) ch.messages.delete(d.remindId).catch(() => {});
    const role = await squadRole(ch.guild);
    const msg = await ch.send({ content: role ? `<@&${role.id}>` : '', embeds: [panel(d, `🚀 ${n} BUMP${n > 1 ? 'S' : ''} READY · FREE MONEY`)], components: [row()], allowedMentions: { roles: role ? [role.id] : [] } }).catch(() => null);
    d.remindId = msg?.id || ''; d.reminded = now; saveJ('bumps.json', d);
  }

  const credited = new Set();
  const compText = (cs) => (cs || []).map((c) => `${c.content || c.data?.content || ''} ${compText(c.components || c.data?.components)}`).join(' ');
  async function botBump(m) {
      if (!m.guild || !m.author?.bot || m.author.id === client.user?.id || credited.has(m.id)) return;
      const site = SITES.find((s) => s.re.test(m.author.username || '') || s.re.test(m.author.globalName || ''));
      if (!site) return;
      const txt = `${m.content || ''} ${(m.embeds || []).map((e) => `${e.title || ''} ${e.description || ''}`).join(' ')} ${compText(m.components)}`;
      const user = m.interactionMetadata?.user || m.interaction?.user;
      if (!user || !OK.test(txt) || /wait|cooldown|try again|already|again in|bumped again|not yet|failed/i.test(txt)) return;
      credited.add(m.id);
      const d = B(); const now = Date.now();
      d.sites[site.key] = { last: now, by: user.id };
      d.users[user.id] = (d.users[user.id] || 0) + 1;
      const wk = String(Math.floor((now / 864e5 + 3) / 7)); if (d.weekKey !== wk) { d.week = {}; d.weekKey = wk; }
      d.week[user.id] = (d.week[user.id] || 0) + 1;
      const sw = (d.sweep[user.id] ||= {}); for (const k of Object.keys(sw)) if (now - sw[k] > SWEEP_WINDOW) delete sw[k]; sw[site.key] = now;
      let pay = REWARD; let sweepTxt = '';
      if (Object.keys(sw).length >= SITES.length) { pay += SWEEP_BONUS; sweepTxt = `\n🧹 **CLEAN SWEEP!** All ${SITES.length} sites bumped. **+${money(SWEEP_BONUS)} bonus**`; d.sweep[user.id] = {}; }
      const E = loadJ('econ.json', { users: {} }); ((E.users ||= {})[user.id] ||= { cash: 100, lastWork: 0, lastDaily: 0, lastHeist: 0, won: 0, lost: 0 }).cash += pay; saveJ('econ.json', E);
      const left = SITES.filter((s) => isReady(d, s, now)).map((s) => s.name);
      if (d.remindId && !left.length) { m.channel.messages.delete(d.remindId).catch(() => {}); d.remindId = ''; }
      saveJ('bumps.json', d);
      const e = new EmbedBuilder().setColor(sweepTxt ? 0xfacc15 : 0x22d3ee).setTitle(sweepTxt ? '🧹 CLEAN SWEEP' : `🚀 ${site.name} BUMPED`)
        .setDescription(`<@${user.id}> bumped **${site.name}**! **+${money(pay)}**${sweepTxt}\n${left.length ? `Still ready: **${left.join(', ')}**. Bump them in the next 5 minutes for the Clean Sweep.` : 'Every site is bumped. 🔥'}\nLifetime bumps: **${d.users[user.id]}**`);
      m.channel.send({ content: `<@${user.id}>`, ...withArt(e, sweepTxt ? 'bump_sweep' : 'bump'), allowedMentions: { users: [user.id] } }).catch(() => {});
  }
  // Some bump bots (Discadia, DH Bump) post "thinking..." first and edit the real result in later
  client.on('messageUpdate', async (_old, m) => { try { if (m.partial) m = await m.fetch(); await botBump(m); } catch {} });
  client.on('messageCreate', async (m) => {
    if (!m.guild) return;
    if (m.author.bot) return botBump(m);
    const c = (m.content || '').trim().toLowerCase();
    if (c === '!bumps' || c === '!bumptop') {
      const d = B(); const top = Object.entries(d.users).sort((a, b) => b[1] - a[1]).slice(0, 10);
      return m.reply({ content: top.length ? `🏆 **BUMP LEADERBOARD**\n${top.map(([id, n], i) => `${i + 1}. <@${id}> · ${n} bumps`).join('\n')}\n\n\`!bumpall\` to see what's ready.` : 'Nobody has bumped yet. `!bumpall` to see what\'s ready.', allowedMentions: { parse: [] } }).catch(() => {});
    }
    if (c === '!bumpall' || c === '!bump') {
      return m.reply({ embeds: [panel(B(), '🚀 BUMP ALL · CHECKLIST')], components: [row()], allowedMentions: { parse: [] } }).catch(() => {});
    }
    if (m.channel.id === BUMP && /^\/?bump$/i.test(c)) {
      m.reply('Use the slash command: type **/bump** and pick the site from the popup. `!bumpall` shows which ones are ready.').then((r) => setTimeout(() => { r.delete().catch(() => {}); m.delete().catch(() => {}); }, 15000)).catch(() => {});
    }
  });

  client.on('interactionCreate', async (i) => {
    if (!i.isButton() || !i.customId.startsWith('bump:')) return;
    if (i.customId === 'bump:squad') {
      const role = await squadRole(i.guild); if (!role) return i.reply({ content: 'Couldn\'t set that up right now.', ephemeral: true }).catch(() => {});
      const mem = await i.guild.members.fetch(i.user.id).catch(() => null); if (!mem) return;
      if (mem.roles.cache.has(role.id)) { await mem.roles.remove(role).catch(() => {}); return i.reply({ content: '🔕 You won\'t get bump pings anymore.', ephemeral: true }).catch(() => {}); }
      await mem.roles.add(role).catch(() => {}); return i.reply({ content: `🔔 You're in the **Bump Squad**. You'll get pinged when bumps are ready. Each one pays **${money(REWARD)}**.`, ephemeral: true }).catch(() => {});
    }
    if (i.customId === 'bump:top') {
      const d = B(); const top = Object.entries(d.users).sort((a, b) => b[1] - a[1]).slice(0, 10);
      return i.reply({ content: top.length ? `🏆 **BUMP LEADERBOARD**\n${top.map(([id, n], k) => `${k + 1}. <@${id}> · ${n}`).join('\n')}` : 'Nobody has bumped yet.', ephemeral: true, allowedMentions: { parse: [] } }).catch(() => {});
    }
  });

  client.once('ready', () => { setTimeout(remind, 30000); setInterval(remind, 60000); });
};
