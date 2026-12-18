// !purge (Jesse only): clear out inactive members, with a 24-hour warning first.
//   !purge               -> preview: how many would be on the list (nobody pinged)
//   !purge CONFIRM       -> tells everyone with ZERO activity (never chatted, never played) that Jesse ran the purge:
//                           tagged in #general + DM. 24 hours later the bot kicks whoever still did nothing.
//   !purge ALL CONFIRM   -> same, but for everyone who never PLAYED (even if they chat). They have to play to stay.
//   !purge cancel        -> calls off a purge that's counting down
//   !purge list          -> logs the list to #mod-log (nobody pinged)
//   !purge 20            -> still just clears 20 messages (index.js)
const fs = require('fs');
const path = require('path');
const { PermissionsBitField } = require('discord.js');

const GENERAL = '1581325173855092817';
const WAIT = 24 * 3600e3;
const PF = path.join(__dirname, 'purge_pending.json');
const INVITE = 'https://discord.gg/CEYt44T8w';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// missing file = empty (fresh economy reset); unreadable file = null (never kick on bad data)
const readJ = (name) => { const f = path.join(__dirname, name); if (!fs.existsSync(f)) return {}; try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const loadP = () => { try { return JSON.parse(fs.readFileSync(PF, 'utf8')); } catch { return null; } };
const saveP = (p) => { if (p) fs.writeFileSync(PF, JSON.stringify(p)); else { try { fs.unlinkSync(PF); } catch {} } };
const isStaff = (mm) => mm.id === mm.guild.ownerId || mm.permissions.has(PermissionsBitField.Flags.Administrator) || mm.permissions.has(PermissionsBitField.Flags.ModerateMembers);

function activity(guild) {
  const econ = readJ('econ.json'); const XP = readJ('xp.json');
  if (!econ || !XP) return null;
  const E = econ.users || {};
  // "played" also counts play from before any economy reset (every saved backup)
  const OLDS = []; try { const bdir = path.join(__dirname, 'backups'); for (const d of fs.readdirSync(bdir).filter((x) => x.startsWith('econ-'))) { try { OLDS.push(JSON.parse(fs.readFileSync(path.join(bdir, d, 'econ.json'), 'utf8')).users || {}); } catch {} } } catch {}
  const playedIn = (U, id) => { const u = U[id]; if (!u) return false; return !((u.cash === 100 || u.cash === 1000) && !(u.bank > 0) && !Object.keys(u.stocks || {}).length && !Object.keys(u.shorts || {}).length && !u.lastDaily && !u.tradePL); };
  const played = (id) => playedIn(E, id) || OLDS.some((U) => playedIn(U, id));
  const OLDCHAT = new Set((() => { const v = readJ('chatted_before_reset.json'); return Array.isArray(v) ? v : []; })()); // people who chatted before the level reset still count
  const chatted = (id) => (XP[`${guild.id}:${id}`] || 0) > 0 || OLDCHAT.has(id);
  return { played, chatted, zero: (id) => !chatted(id) && !played(id) };
}
async function allMembers(guild) {
  let m = await guild.members.fetch().catch(() => null);
  if (!m && guild.members.cache.size >= guild.memberCount) m = guild.members.cache; // rate limited but the cache is complete
  return m;
}
const modLog = (g) => g.channels.cache.find((c) => c.isTextBased?.() && /mod-log/i.test(c.name));

module.exports = (client) => {
  let busy = false;

  // runs every minute: when the 24 hours are up, kick whoever is still on the list and still did nothing
  async function execute() {
    const p = loadP(); if (!p || busy || Date.now() < p.at) return;
    busy = true;
    try {
      const guild = client.guilds.cache.get(p.g); if (!guild) return;
      const act = activity(guild); const members = await allMembers(guild);
      if (!act || !members) return; // try again next minute
      let kicked = 0; let saved = 0; let gone = 0; const failed = []; const names = [];
      for (const id of p.ids) {
        const mm = members.get(id);
        if (!mm) { gone++; continue; }
        if (mm.user.bot || isStaff(mm)) continue;
        const still = p.all ? !act.played(id) : act.zero(id);
        if (!still) { saved++; continue; }
        if (!mm.kickable) { failed.push(mm.user.tag); continue; }
        await mm.kick(p.all ? 'Purge: never played, did nothing in the 24-hour warning' : 'Purge: zero activity, did nothing in the 24-hour warning').then(() => { kicked++; names.push(`${mm.user.tag} (${id})`); }).catch(() => failed.push(mm.user.tag));
        await sleep(1200);
      }
      saveP(null);
      const lc = modLog(guild);
      if (lc) await lc.send({ content: `🧹 **Purge finished**: kicked **${kicked}**. **${saved}** saved themselves, **${gone}** had already left.${failed.length ? `\n⚠️ Couldn't kick: ${failed.join(', ').slice(0, 1200)}` : ''}`, files: names.length ? [{ attachment: Buffer.from(names.join('\n') + '\n', 'utf8'), name: `purge-kicked-${new Date().toISOString().slice(0, 10)}.txt` }] : [] }).catch(() => {});
      const gen = await guild.channels.fetch(GENERAL).catch(() => null);
      if (gen) await gen.send(`🧹 **The purge is done.** **${kicked}** inactive member${kicked === 1 ? '' : 's'} got kicked. **${saved}** showed up in time and stayed. 🏍️`).catch(() => {});
    } catch (e) { console.error('purge execute', e.message); } finally { busy = false; }
  }
  client.once('ready', () => { setInterval(() => execute(), 60e3); setTimeout(() => execute(), 30e3); });

  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    const parts = (m.content || '').trim().split(/\s+/);
    if ((parts[0] || '').toLowerCase() !== '!purge') return;
    const A0 = parts[1] || ''; const A1 = parts[2] || '';
    if (/^\d+$/.test(A0)) return; // !purge 20 = clear messages (index.js)
    if (m.author.id !== m.guild.ownerId) return m.reply('Only Jesse can run `!purge`.').catch(() => {});
    if (busy) return m.reply('A purge is already running, hang on.').catch(() => {});
    try {
      const pending = loadP();
      const left = (p) => { const t = Math.max(0, p.at - Date.now()); const mins = Math.ceil(t / 60e3); return `${Math.floor(mins / 60)}h ${mins % 60}m`; };

      if (/^cancel$/i.test(A0)) {
        if (!pending) return m.reply('No purge is counting down.').catch(() => {});
        saveP(null);
        const gen = await m.guild.channels.fetch(GENERAL).catch(() => null);
        if (gen) await gen.send('✅ **The purge was called off.** Nobody is getting kicked. Stick around and say hi anyway.').catch(() => {});
        return m.reply(`✅ Purge cancelled. ${pending.ids.length} people were on the list.`).catch(() => {});
      }

      const act = activity(m.guild);
      if (!act) return m.reply("Couldn't read the save files, not touching anyone.").catch(() => {});
      const members = await allMembers(m.guild);
      if (!members) return m.reply('Discord is rate limiting the member list. Try again in a minute.').catch(() => {});
      const humans = [...members.values()].filter((mm) => !mm.user.bot && !isStaff(mm));
      const zero = humans.filter((mm) => act.zero(mm.id));
      const never = humans.filter((mm) => !act.played(mm.id));

      if (/^(list|log)$/i.test(A0)) {
        const rows = never.sort((a, b) => (a.joinedTimestamp || 0) - (b.joinedTimestamp || 0)).map((mm) => `${mm.user.tag} | ${mm.displayName} | id ${mm.id} | joined ${mm.joinedAt ? mm.joinedAt.toISOString().slice(0, 10) : '?'} (${mm.joinedTimestamp ? Math.floor((Date.now() - mm.joinedTimestamp) / 864e5) : '?'}d) | ${act.chatted(mm.id) ? 'chats but never played (only !purge ALL)' : 'ZERO activity (!purge)'}`);
        const text = `Dalba Nation purge list, ${new Date().toISOString()}\n${never.length} members never played: ${zero.length} with zero activity, ${never.length - zero.length} who chat.\n\n${rows.join('\n')}\n`;
        const lc = modLog(m.guild) || m.channel;
        await lc.send({ content: `📋 **Purge list**: **${zero.length}** have zero activity (\`!purge CONFIRM\`). **${never.length}** never played, counting **${never.length - zero.length}** who chat (\`!purge ALL CONFIRM\`). Nobody was pinged or kicked.`, files: [{ attachment: Buffer.from(text, 'utf8'), name: `purge-list-${new Date().toISOString().slice(0, 10)}.txt` }] });
        return m.reply(`📋 Logged to <#${lc.id}>.`).catch(() => {});
      }

      const wantAll = /^all$/i.test(A0);
      const go = (wantAll && A1 === 'CONFIRM') || A0 === 'CONFIRM';
      if (!go) {
        if (wantAll) { const list = never.map((mm) => mm.user.tag).join(', '); return m.reply(`🧹 \`!purge ALL CONFIRM\` would warn **${never.length}** member${never.length === 1 ? '' : 's'} who never played (even if they chat), then kick the ones who still haven't played 24 hours later:\n${list.slice(0, 1500)}${list.length > 1500 ? '…' : ''}`).catch(() => {}); }
        return m.reply(`🧹 **Purge**${pending ? `\n⏳ One is already counting down: **${pending.ids.length}** on the list, kicks in **${left(pending)}**. \`!purge cancel\` to call it off.` : ''}\n• **${zero.length}** members have zero activity (never chatted, never played) → \`!purge CONFIRM\`\n• **${never.length}** never played, counting people who chat → \`!purge ALL CONFIRM\`\nEither one tags them in general and DMs them that you ran the purge, gives them **24 hours** to do something, then kicks whoever didn't.\n\`!purge list\` logs the names · \`!purge cancel\` stops a countdown`).catch(() => {});
      }
      if (pending) return m.reply(`⏳ A purge is already counting down: **${pending.ids.length}** on the list, kicks in **${left(pending)}**. \`!purge cancel\` first if you want to start a new one.`).catch(() => {});
      const targets = wantAll ? never : zero;
      if (!targets.length) return m.reply(`✅ Nobody to purge: ${wantAll ? 'everyone has played' : 'everyone has chatted or played'}.`).catch(() => {});

      busy = true;
      const at = Date.now() + WAIT; const ts = Math.floor(at / 1000);
      saveP({ g: m.guild.id, at, all: wantAll, ids: targets.map((mm) => mm.id), started: Date.now() });
      const why = wantAll ? "you've never played the server game" : "you've never said a word in chat or played";
      const fix = wantAll ? 'type `!daily` in the server (takes 2 seconds) or play any game command' : 'say hi in chat, or type `!daily` (takes 2 seconds)';
      const gen = await m.guild.channels.fetch(GENERAL).catch(() => null);
      const status = await m.reply(`🚨 Purge started. Warning **${targets.length}** member${targets.length === 1 ? '' : 's'} in general and by DM (about ${Math.max(1, Math.ceil(targets.length * 1.5 / 60))} min)...`).catch(() => null);
      if (gen) for (let i = 0; i < targets.length; i += 25) {
        const group = targets.slice(i, i + 25);
        await gen.send({ content: `🚨 ${group.map((mm) => `<@${mm.id}>`).join(' ')}\n**Jesse just ran the purge, and you're on the list** because ${why}.\n**You will be kicked <t:${ts}:R>** (<t:${ts}:f>) unless you do something first: ${fix}. Do it once and you're off the list. 🏍️`, allowedMentions: { users: group.map((mm) => mm.id) }, _keepCard: true }).catch((e) => console.error('purge warn', e.message));
        await sleep(1200);
      }
      let dm = 0; let closed = 0;
      for (const mm of targets) {
        await mm.send(`🚨 **${mm.displayName}, Jesse just ran the purge on Dalba Nation and you're on the kick list** because ${why}.\n**You'll be kicked <t:${ts}:R>** unless you do something first: ${fix}.\nThat's all it takes to stay. Come hang out: ${INVITE}`).then(() => { dm++; }).catch(() => { closed++; });
        await sleep(1500);
      }
      const done = `🚨 **Purge is counting down.** **${targets.length}** member${targets.length === 1 ? '' : 's'} warned: tagged in <#${GENERAL}>, DMed **${dm}**${closed ? ` (${closed} have DMs closed)` : ''}.\nKicks happen automatically <t:${ts}:R> for anyone who still did nothing. \`!purge cancel\` calls it off.`;
      const lc = modLog(m.guild); if (lc) lc.send(`🚨 **Purge${wantAll ? ' ALL' : ''} started by Jesse**: ${targets.length} warned, kicks at <t:${ts}:f>.`).catch(() => {});
      if (status) return status.edit(done).catch(() => {});
      return m.reply(done).catch(() => {});
    } catch (e) { console.error('purge', e.message); m.reply(`Purge hit an error: ${e.message}`).catch(() => {}); } finally { busy = false; }
  });
};
