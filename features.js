// Dalba Nation extra features: XP/levels, !rank, !leaderboard, !setup2, hall of fame, !makeemojis
const fs = require('fs');
const path = require('path');
const Jimp = require('jimp');
const { EmbedBuilder, PermissionsBitField } = require('discord.js');

const XPF = path.join(__dirname, 'xp.json');
const HOFF = path.join(__dirname, 'hof.json');
const load = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
let xp = load(XPF);
let hof = load(HOFF);
let dirty = false;
const saveXp = () => { if (!dirty) return; try { fs.writeFileSync(XPF, JSON.stringify(xp)); dirty = false; } catch (e) { console.error('xp save', e.message); } };
setInterval(saveXp, 30000).unref();
process.on('exit', saveXp);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { saveXp(); process.exit(0); });

const need = (l) => 5 * l * l + 50 * l + 100;
function levelFrom(total) {
  let l = 0; let t = total;
  while (t >= need(l)) { t -= need(l); l++; }
  return { level: l, into: t, next: need(l) };
}
const LEVEL_ROLES = [[5, '🏍️ Rider', 0x3b82f6], [15, '🛣️ Road Captain', 0xf97316], [30, '👑 Legend', 0xa855f7]];
const GENERAL = '1581325173855092817';
const STAR_MIN = 5;
const last = new Map();
const isAdmin = (m) => m.member?.permissions.has(PermissionsBitField.Flags.Administrator);

const CARDS = require('./cards');
const { AttachmentBuilder: AB } = require('discord.js');
module.exports = (client) => {
  client.on('messageCreate', async (m) => {
    try {
      if (m.author.bot || !m.guild) return;
      const c = m.content.trim();
      const lower = c.toLowerCase();
      const args = c.split(/\s+/);
      const cmd = (args[0] || '').toLowerCase();

      if (cmd === '!rank') {
        const target = m.mentions.users.first() || m.author;
        const key = `${m.guild.id}:${target.id}`;
        const total = xp[key] || 0;
        const L = levelFrom(total);
        const ranked = Object.entries(xp).filter(([k]) => k.startsWith(m.guild.id + ':')).sort((a, b) => b[1] - a[1]);
        const pos = ranked.findIndex(([k]) => k === key) + 1;
        const bar = '█'.repeat(Math.round((L.into / L.next) * 10)).padEnd(10, '░');
        try {
          const mem = await m.guild.members.fetch(target.id).catch(() => null);
          let weekly = 0; try { weekly = (JSON.parse(fs.readFileSync(require('path').join(__dirname, 'weekly.json'), 'utf8')).counts || {})[target.id] || 0; } catch {}
          const roles = mem ? mem.roles.cache.filter((r) => r.id !== m.guild.id && !r.managed).sort((a, b) => b.position - a.position).map((r) => r.name) : [];
          let scene = 'garage'; try { scene = (JSON.parse(fs.readFileSync(require('path').join(__dirname, 'cardprefs.json'), 'utf8')) || {})[target.id] || 'garage'; } catch {}
          const png = await CARDS.playerCard(mem || target, { level: L.level, into: L.into, next: L.next, total, pos, count: weekly, roles, scene });
          if (png) return void m.reply({ files: [new AB(png, { name: 'player-card.png' })], allowedMentions: { repliedUser: false } });
        } catch (err) { console.error('player card', err.message); }
        const e = new EmbedBuilder().setColor(0xf97316)
          .setAuthor({ name: target.username, iconURL: target.displayAvatarURL() })
          .setTitle(`Level ${L.level}`)
          .setDescription(`\`${bar}\` ${L.into} / ${L.next} XP`)
          .addFields({ name: 'Total XP', value: String(total), inline: true }, { name: 'Server rank', value: pos ? `#${pos}` : 'Unranked', inline: true });
        return void m.reply({ embeds: [e], allowedMentions: { repliedUser: false } });
      }

      if (cmd === '!leaderboard' || cmd === '!top') {
        const ranked = Object.entries(xp).filter(([k]) => k.startsWith(m.guild.id + ':')).sort((a, b) => b[1] - a[1]).slice(0, 10);
        try {
          const rows = [];
          for (const [k, v] of ranked) {
            const id = k.split(':')[1];
            const mem = await m.guild.members.fetch(id).catch(() => null);
            const user = mem?.user || await client.users.fetch(id).catch(() => null);
            if (user) rows.push({ user, name: mem?.displayName || user.username, level: levelFrom(v).level, xp: v });
          }
          if (rows.length) {
            const png = await CARDS.wantedCard(rows);
            if (png) return void m.reply({ files: [new AB(png, { name: 'most-wanted.png' })], allowedMentions: { repliedUser: false } });
          }
        } catch (err) { console.error('wanted card', err.message); }
        const medals = ['🥇', '🥈', '🥉'];
        const lines = ranked.map(([k, v], i) => `${medals[i] || `**${i + 1}.**`} <@${k.split(':')[1]}> · Level ${levelFrom(v).level} · ${v} XP`);
        const e = new EmbedBuilder().setColor(0xa855f7).setTitle('🏆 Dalba Nation Leaderboard')
          .setDescription(lines.join('\n') || 'No XP yet. Start chatting!');
        return void m.reply({ embeds: [e], allowedMentions: { parse: [] } });
      }

      if (cmd === '!setup2') {
        if (!isAdmin(m)) return;
        const g = m.guild; const done = []; const failed = [];
        for (const [lvl, name, color] of LEVEL_ROLES) {
          try {
            if (!g.roles.cache.find((r) => r.name === name)) {
              await g.roles.create({ name, color, hoist: false, mentionable: false, reason: `Level ${lvl} reward` });
              done.push(`role ${name}`);
            } else done.push(`role ${name} (exists)`);
          } catch (e) { failed.push(`${name}: ${e.message}`); }
        }
        try {
          if (!g.channels.cache.find((ch) => ch.name.includes('hall-of-fame'))) {
            const general = await g.channels.fetch(GENERAL);
            const F = PermissionsBitField.Flags;
            await g.channels.create({
              name: '⭐・hall-of-fame', type: 0, parent: general.parentId,
              topic: 'Posts that get 5 ⭐ reactions land here forever.',
              permissionOverwrites: [{
                id: g.roles.everyone.id,
                allow: [F.ViewChannel, F.ReadMessageHistory, F.AddReactions],
                deny: [F.SendMessages, F.CreatePublicThreads, F.CreatePrivateThreads, F.SendMessagesInThreads],
              }],
            });
            done.push('channel ⭐・hall-of-fame');
          } else done.push('hall-of-fame (exists)');
        } catch (e) { failed.push(`hall-of-fame: ${e.message}`); }
        return void m.reply(`✅ ${done.join(', ')}${failed.length ? `\n⚠️ ${failed.join('\n')}` : ''}`);
      }

      if (cmd === '!makeemojis') {
        if (!isAdmin(m)) return;
        const att = m.attachments.first();
        const [x0, y0, x1, y1] = args.slice(1, 5).map(Number);
        const cols = parseInt(args[5], 10); const rows = parseInt(args[6], 10);
        const names = args.slice(7);
        if (!att || [x0, y0, x1, y1].some((v) => Number.isNaN(v)) || !cols || !rows || !names.length) {
          return void m.reply('Usage: `!makeemojis x0 y0 x1 y1 cols rows name1 name2 ...` with one image attached (x/y are 0-1 fractions).');
        }
        const buf = Buffer.from(await (await fetch(att.url)).arrayBuffer());
        const img = await Jimp.read(buf);
        const W = img.bitmap.width; const H = img.bitmap.height;
        const rx = Math.round(x0 * W); const ry = Math.round(y0 * H);
        const cw = ((x1 - x0) * W) / cols; const chh = ((y1 - y0) * H) / rows;
        const made = []; const errs = [];
        for (let i = 0; i < cols * rows && i < names.length; i++) {
          const name = names[i];
          if (name === '-') continue;
          try {
            const col = i % cols; const row = Math.floor(i / cols);
            const ix = cw * 0.04; const iy = chh * 0.04;
            const cx = Math.round(rx + col * cw + ix); const cy = Math.round(ry + row * chh + iy);
            const w = Math.max(1, Math.round(cw - 2 * ix)); const h = Math.max(1, Math.round(chh - 2 * iy));
            const cell = img.clone().crop(cx, cy, Math.min(w, W - cx), Math.min(h, H - cy)).resize(128, 128);
            const png = await cell.getBufferAsync(Jimp.MIME_PNG);
            const emoji = await m.guild.emojis.create({ attachment: png, name });
            made.push(`<:${emoji.name}:${emoji.id}>`);
          } catch (e) { errs.push(`${name}: ${e.message}`); }
        }
        return void m.reply(`${made.length ? `✅ Created: ${made.join(' ')}` : 'No emojis created.'}${errs.length ? `\n⚠️ ${errs.join('\n')}` : ''}`);
      }

      // XP gain (no XP for commands or bare $ticker lookups)
      if (c.startsWith('!') || /^(\$[A-Za-z]{1,6}\s*)+$/.test(c)) return;
      const key = `${m.guild.id}:${m.author.id}`;
      if (Date.now() - (last.get(key) || 0) < 60000) return;
      last.set(key, Date.now());
      const before = levelFrom(xp[key] || 0).level;
      xp[key] = (xp[key] || 0) + 15 + Math.floor(Math.random() * 11);
      dirty = true;
      const after = levelFrom(xp[key]).level;
      if (after > before) {
        let unlock = '';
        for (const [lvl, name] of LEVEL_ROLES) {
          if (after < lvl) continue;
          const role = m.guild.roles.cache.find((r) => r.name === name);
          if (role && m.member && !m.member.roles.cache.has(role.id)) {
            await m.member.roles.add(role).catch((e) => console.error('role add', e.message));
          }
          if (after === lvl) unlock = ` You unlocked **${name}**!`;
        }
        try { client.emit('dalba:levelup', m.member, after); } catch {}
        // Level-up payday: $50 per level, $100 per level from level 10 up
        const lvPay = after >= 10 ? 100 : 50;
        try {
          const EF = path.join(__dirname, 'econ.json');
          let E; try { E = JSON.parse(fs.readFileSync(EF, 'utf8')); } catch { E = { users: {} }; }
          E.users ||= {}; const eu = (E.users[m.author.id] ||= { cash: 100, lastWork: 0, lastDaily: 0, lastHeist: 0, won: 0, lost: 0 });
          eu.cash += lvPay; fs.writeFileSync(EF, JSON.stringify(E));
        } catch (err) { console.error('levelup pay', err.message); }
        let unlockName = '';
        for (const [lvl, name] of LEVEL_ROLES) if (after === lvl) unlockName = name;
        let png = null;
        try { png = await CARDS.levelUpCard(m.author, m.member?.displayName || m.author.username, after, unlockName); } catch (err) { console.error('levelup card', err.message); }
        const quietCh = /conference|mods-and-og/i.test(m.channel.name || '');
        const lvCh = quietCh ? (m.guild.channels.cache.find((c) => /general/i.test(c.name) && c.isTextBased?.()) || m.channel) : m.channel;
        await lvCh.send({
          content: `🏁 <@${m.author.id}> just hit **Level ${after}**!${unlock} 💵 **+$${lvPay}**`,
          files: png ? [new AB(png, { name: 'mission-passed.png' })] : [],
          allowedMentions: { users: [m.author.id] },
        }).catch(() => {});
      }
    } catch (e) { console.error('features messageCreate', e); }
  });

  client.on('messageReactionAdd', async (reaction) => {
    try {
      if (reaction.partial) await reaction.fetch();
      if (reaction.emoji.name !== '⭐' || reaction.count < STAR_MIN) return;
      let msg = reaction.message;
      if (msg.partial) msg = await msg.fetch();
      if (!msg.guild || hof[msg.id]) return;
      const hall = msg.guild.channels.cache.find((ch) => ch.name.includes('hall-of-fame'));
      if (!hall || msg.channel.id === hall.id) return;
      hof[msg.id] = Date.now();
      try { fs.writeFileSync(HOFF, JSON.stringify(hof)); } catch (e) { console.error('hof save', e.message); }
      const e = new EmbedBuilder().setColor(0xfacc15)
        .setAuthor({ name: msg.author?.username || 'Unknown', iconURL: msg.author?.displayAvatarURL() })
        .setDescription(msg.content ? msg.content.slice(0, 4000) : null)
        .addFields({ name: 'Original', value: `[Jump to message](${msg.url})` })
        .setFooter({ text: `⭐ ${reaction.count} · #${msg.channel.name}` })
        .setTimestamp(msg.createdAt);
      const img = msg.attachments.find((a) => (a.contentType || '').startsWith('image/'));
      if (img) e.setImage(img.url);
      await hall.send({ embeds: [e] });
    } catch (err) { console.error('hall of fame', err.message); }
  });
};
module.exports.resetXp = () => { xp = {}; dirty = true; saveXp(); };
module.exports.LEVEL_ROLES = LEVEL_ROLES;
