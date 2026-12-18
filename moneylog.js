// Money history: watches econ.json and records every change to each player's wallet + bank with the
// command that most likely caused it. !history = your own, !history @user = mods/Jesse.
const fs = require('fs');
const path = require('path');
const { EmbedBuilder, PermissionsBitField } = require('discord.js');

const ECON = path.join(__dirname, 'econ.json');
const LOG = path.join(__dirname, 'moneylog.json');
const KEEP = 60; // entries kept per player
const loadJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const money = (n) => `${n < 0 ? '-' : '+'}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
const isStaff = (mm) => mm && (mm.id === mm.guild.ownerId || mm.permissions.has(PermissionsBitField.Flags.Administrator) || mm.permissions.has(PermissionsBitField.Flags.ModerateMembers));

module.exports = (client) => {
  const last = new Map(); // userId -> { cmd, at }
  const recent = []; // [{ id, cmd, at }] newest last, for changes that hit someone else (victims, payees)
  let snap = null;

  const note = (id, cmd) => { const x = { id, cmd, at: Date.now() }; last.set(id, x); recent.push(x); while (recent.length > 50) recent.shift(); };
  client.on('messageCreate', (m) => {
    if (!m.guild || m.author.bot) return;
    const t = (m.content || '').trim(); if (!t.startsWith('!')) return;
    note(m.author.id, t.split(/\s+/).slice(0, 3).join(' ').slice(0, 40));
  });
  client.on('interactionCreate', (i) => {
    if (!i.isButton?.()) return;
    note(i.user.id, `button: ${(i.customId || '').split(':')[0]}`.slice(0, 40));
  });

  const take = () => { const d = loadJ(ECON, null); if (!d || !d.users) return null; const s = {}; for (const [id, u] of Object.entries(d.users)) s[id] = { c: Math.round(u.cash || 0), b: Math.round(u.bank || 0) }; return s; };
  function check() {
    const now = take(); if (!now) return;
    if (!snap) { snap = now; return; }
    const L = loadJ(LOG, {}); let changed = false; const t = Date.now();
    for (const [id, v] of Object.entries(now)) {
      const p = snap[id] || { c: 100, b: 0 };
      const dc = v.c - p.c; const db = v.b - p.b;
      if (!dc && !db) continue;
      let why = 'automatic (pets, jobs, timers)';
      const own = last.get(id);
      if (own && t - own.at < 90e3) why = own.cmd;
      else { const other = [...recent].reverse().find((x) => x.id !== id && t - x.at < 20e3); if (other) why = `<@${other.id}> ${other.cmd}`; }
      (L[id] ||= []).push({ t, dc, db, c: v.c, b: v.b, why });
      if (L[id].length > KEEP) L[id] = L[id].slice(-KEEP);
      changed = true;
    }
    snap = now;
    if (changed) { try { fs.writeFileSync(LOG, JSON.stringify(L)); } catch (e) { console.error('moneylog save', e.message); } detect(L, t); }
  }

  // ---------- cheat detection: flags to #mod-log, never punishes on its own ----------
  const flagged = new Map(); // `${id}:${kind}` -> last alert time
  function detect(L, t) {
    const g = client.guilds.cache.first(); if (!g) return;
    const ch = g.channels.cache.find((c) => c.isTextBased?.() && /mod-log/i.test(c.name)); if (!ch) return;
    for (const [id, rows] of Object.entries(L)) {
      if (id === g.ownerId) continue;
      const r = rows[rows.length - 1]; if (!r || t - r.t > 10e3) continue; // only look at moves that just happened
      const gain = r.dc + r.db; const alerts = [];
      const prev = rows[rows.length - 2];
      if (prev && gain > 0 && prev.dc === r.dc && prev.db === r.db && r.t - prev.t < 6000) alerts.push(['dup', `🔁 **Possible duplication**: got the exact same **${money(gain)}** twice within ${Math.round((r.t - prev.t) / 1000)}s (${prev.why} / ${r.why})`]);
      if (gain >= 25000) alerts.push(['big', `💰 **Huge single gain**: **${money(gain)}** from ${r.why}`]);
      if (gain >= 5000 && /^automatic/.test(r.why)) alerts.push(['ghost', `👻 **${money(gain)} from nowhere**: no command or button explains it`]);
      const tenMin = rows.filter((x) => t - x.t < 10 * 60e3).reduce((a, x) => a + Math.max(0, x.dc + x.db), 0);
      if (tenMin >= 75000) alerts.push(['fast', `⚡ **Money too fast**: **${money(tenMin)}** gained in the last 10 minutes`]);
      for (const [kind, text] of alerts) {
        const k = `${id}:${kind}`; if (t - (flagged.get(k) || 0) < 10 * 60e3) continue; flagged.set(k, t);
        ch.send({ content: `🚩 **Cheat check** · <@${id}>\n${text}\n-# Now: wallet $${r.c.toLocaleString('en-US')} · bank $${r.b.toLocaleString('en-US')} · \`!history @user\` to see everything · this is only a flag, nothing was taken`, allowedMentions: { parse: [] }, _keepCard: true }).catch(() => {});
      }
    }
  }
  client.once('ready', () => { snap = take(); fs.watchFile(ECON, { interval: 1500 }, () => { try { check(); } catch (e) { console.error('moneylog', e.message); } }); });

  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    const parts = (m.content || '').trim().split(/\s+/);
    if (!/^!(history|moneylog)$/i.test(parts[0] || '')) return;
    const target = m.mentions.members.first() || m.member;
    if (target.id !== m.author.id && !isStaff(m.member)) return m.reply('You can only see your own money history. `!history`').catch(() => {});
    const rows = (loadJ(LOG, {})[target.id] || []).slice(-15).reverse();
    const lines = rows.map((r) => {
      const parts2 = []; if (r.dc) parts2.push(`wallet **${money(r.dc)}**`); if (r.db) parts2.push(`bank **${money(r.db)}**`);
      return `<t:${Math.floor(r.t / 1000)}:R> ${parts2.join(' · ')} · ${r.why}`;
    });
    const e = new EmbedBuilder().setColor(0x3b82f6).setTitle(`💵 Money history: ${target.displayName}`)
      .setDescription(lines.length ? lines.join('\n').slice(0, 4000) : 'No money moves recorded yet. Tracking started Dec 17, 2026.')
      .setFooter({ text: rows.length ? `Now: wallet $${rows[0].c.toLocaleString('en-US')} · bank $${rows[0].b.toLocaleString('en-US')} · last ${rows.length} moves` : 'Every wallet and bank change is logged with what caused it' });
    return m.reply({ embeds: [e], allowedMentions: { parse: [] } }).catch(() => {});
  });
};
