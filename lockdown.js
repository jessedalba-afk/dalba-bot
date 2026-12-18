// !lockdown [minutes] [reason] · !unlock
// Freezes every public channel during a raid or spam wave: members can read but not send. Mods, Jesse and the bot can still talk.
// Lasts 5 minutes unless Jesse gives a number (!lockdown 30). Mods can start the 5-minute one and can !unlock.
// Every permission it touches is saved first and put back exactly on unlock, and the timer survives restarts.
const fs = require('fs');
const path = require('path');
const { PermissionsBitField, ChannelType } = require('discord.js');

const F = PermissionsBitField.Flags;
const FILE = path.join(__dirname, 'lockdown.json');
const GENERAL = '1581325173855092817';
const DEFAULT_MIN = 5;
const KEYS = ['SendMessages', 'SendMessagesInThreads'];
const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return null; } };
const save = (s) => { if (s) fs.writeFileSync(FILE, JSON.stringify(s)); else { try { fs.unlinkSync(FILE); } catch {} } };
const isMod = (mem) => mem && (mem.id === mem.guild.ownerId || mem.permissions.has(F.Administrator) || mem.permissions.has(F.ManageMessages) || mem.permissions.has(F.ModerateMembers));
// what an overwrite currently says for one permission: true = allowed, false = denied, null = not set, undefined = no overwrite at all
const stateOf = (ch, id) => { const ow = ch.permissionOverwrites.cache.get(id); if (!ow) return undefined; return Object.fromEntries(KEYS.map((k) => [k, ow.allow.has(F[k]) ? true : ow.deny.has(F[k]) ? false : null])); };

module.exports = (client) => {
  let busy = false;

  async function lock(guild, minutes, reason, by) {
    const everyone = guild.roles.everyone;
    const staff = [...guild.roles.cache.values()].filter((r) => r.id !== everyone.id && !r.managed && !r.permissions.has(F.Administrator) && (r.permissions.has(F.ManageMessages) || r.permissions.has(F.ModerateMembers))).map((r) => r.id);
    const keep = [...staff, client.user.id]; // these can still talk while locked
    const st = { g: guild.id, until: Date.now() + minutes * 60e3, by, channels: {} };
    let locked = 0; let failed = 0;
    for (const ch of guild.channels.cache.values()) {
      if (![ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum, ChannelType.GuildVoice].includes(ch.type)) continue;
      const perms = ch.permissionsFor(everyone);
      if (!perms || !perms.has(F.ViewChannel) || !perms.has(F.SendMessages)) continue; // private or already read-only: leave it alone
      const rec = { [everyone.id]: stateOf(ch, everyone.id) ?? 'none' };
      for (const id of keep) rec[id] = stateOf(ch, id) ?? 'none';
      st.channels[ch.id] = rec; save(st); // saved before touching anything, so a crash mid-lock can still be undone
      try {
        for (const id of keep) await ch.permissionOverwrites.edit(id, { SendMessages: true, SendMessagesInThreads: true }, { reason: 'Lockdown: staff can still talk' });
        await ch.permissionOverwrites.edit(everyone.id, { SendMessages: false, SendMessagesInThreads: false }, { reason: `Lockdown by ${by}` });
        locked++;
      } catch (e) { failed++; console.error('lockdown', ch.name, e.message); }
    }
    save(st);
    return { locked, failed, until: st.until };
  }

  async function unlock(guild, why) {
    const st = load(); if (!st) return null;
    let restored = 0; let failed = 0;
    for (const [cid, rec] of Object.entries(st.channels)) {
      const ch = guild.channels.cache.get(cid); if (!ch) continue;
      try {
        for (const [id, prev] of Object.entries(rec)) {
          if (prev === 'none') { const ow = ch.permissionOverwrites.cache.get(id); if (ow) { await ch.permissionOverwrites.edit(id, { SendMessages: null, SendMessagesInThreads: null }, { reason: why }); const now = ch.permissionOverwrites.cache.get(id); if (now && now.allow.bitfield === 0n && now.deny.bitfield === 0n) await now.delete(why).catch(() => {}); } }
          else await ch.permissionOverwrites.edit(id, prev, { reason: why });
        }
        restored++;
      } catch (e) { failed++; console.error('unlock', ch.name, e.message); }
    }
    if (!failed) save(null); else { for (const cid of Object.keys(st.channels)) { const ch = guild.channels.cache.get(cid); if (ch && ch.permissionsFor(guild.roles.everyone)?.has(F.SendMessages)) delete st.channels[cid]; } save(Object.keys(st.channels).length ? { ...st, until: Date.now() + 60e3 } : null); } // retry what failed in a minute
    return { restored, failed };
  }

  async function tick() {
    const st = load(); if (!st || busy || Date.now() < st.until) return;
    busy = true;
    try {
      const guild = client.guilds.cache.get(st.g); if (!guild) return;
      const r = await unlock(guild, 'Lockdown timer ended');
      const gen = await guild.channels.fetch(GENERAL).catch(() => null);
      if (gen && r && !r.failed) await gen.send('🔓 **Lockdown is over.** Chat is open again. Carry on. 🏍️').catch(() => {});
    } catch (e) { console.error('lockdown tick', e.message); } finally { busy = false; }
  }
  client.once('ready', () => { setInterval(tick, 20e3); setTimeout(tick, 15e3); });

  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    const parts = (m.content || '').trim().split(/\s+/); const c = (parts[0] || '').toLowerCase();
    if (c !== '!lockdown' && c !== '!unlock') return;
    if (!isMod(m.member)) return m.reply('Mods only.').catch(() => {});
    if (busy) return m.reply('Hang on, still working on the last one.').catch(() => {});
    busy = true;
    try {
      const cur = load();
      if (c === '!unlock') {
        if (!cur) return m.channel.send('The server isn\'t locked.').catch(() => {});
        const r = await unlock(m.guild, `Unlocked by ${m.author.tag}`);
        const gen = await m.guild.channels.fetch(GENERAL).catch(() => null);
        if (gen && !r.failed) await gen.send('🔓 **Lockdown is over.** Chat is open again. Carry on. 🏍️').catch(() => {});
        return m.channel.send(`🔓 Unlocked **${r.restored}** channels.${r.failed ? ` ⚠️ ${r.failed} didn't restore yet, retrying in a minute.` : ''}`).catch(() => {});
      }
      if (cur) return m.channel.send(`🔒 Already locked until <t:${Math.floor(cur.until / 1000)}:t>. \`!unlock\` to open it now.`).catch(() => {});
      const isOwner = m.author.id === m.guild.ownerId;
      const asked = /^\d+$/.test(parts[1] || '') ? Number(parts[1]) : null;
      if (asked && !isOwner) return m.channel.send(`Only Jesse can set a timer. \`!lockdown\` locks for ${DEFAULT_MIN} minutes.`).catch(() => {});
      const minutes = asked ? Math.max(1, Math.min(1440, asked)) : DEFAULT_MIN;
      const reason = parts.slice(asked ? 2 : 1).join(' ').slice(0, 200);
      const r = await lock(m.guild, minutes, reason, m.author.tag);
      const ts = Math.floor(r.until / 1000);
      const gen = await m.guild.channels.fetch(GENERAL).catch(() => null);
      if (gen) await gen.send(`🔒 **Server is locked for ${minutes} minute${minutes === 1 ? '' : 's'}.**${reason ? ` Reason: ${reason}.` : ''} Nobody did anything wrong, we're just clearing something up. Chat opens back up <t:${ts}:R>.`).catch(() => {});
      const lc = m.guild.channels.cache.find((x) => x.isTextBased?.() && /mod-log/i.test(x.name));
      if (lc) lc.send(`🔒 **Lockdown** started by ${m.author.tag} for ${minutes} min${reason ? `: ${reason}` : ''}. ${r.locked} channels locked.`).catch(() => {});
      return m.channel.send(`🔒 Locked **${r.locked}** channels for **${minutes} min** (opens <t:${ts}:R>). Mods can still talk. \`!unlock\` to open early.${r.failed ? ` ⚠️ Couldn't lock ${r.failed} (bot is missing permission there).` : ''}`).catch(() => {});
    } catch (e) { console.error('lockdown', e.message); m.channel.send(`Lockdown hit an error: ${e.message}`).catch(() => {}); } finally { busy = false; }
  });
};
