// Card extras: !card scene picker (unlock by level), BUSTED timeout cards, milestone cards.
const fs = require('fs');
const path = require('path');
const {
  AttachmentBuilder, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, PermissionsBitField, ChannelType,
} = require('discord.js');
const CARDS = require('./cards');

const GENERAL = '1581325173855092817';
const file = (n) => path.join(__dirname, n);
const load = (n, d) => { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch { return d; } };
const save = (n, v) => { try { fs.writeFileSync(file(n), JSON.stringify(v, null, 2)); } catch (e) { console.error('save', n, e.message); } };
const isBoss = (mem) => mem && (mem.id === mem.guild.ownerId || mem.permissions.has(PermissionsBitField.Flags.Administrator));

// same XP curve as features.js
const need = (l) => 5 * l * l + 50 * l + 100;
function levelFrom(total) { let l = 0; let t = total; while (t >= need(l)) { t -= need(l); l++; } return { level: l, into: t, next: need(l) }; }
function levelOf(guildId, userId) { const xp = load('xp.json', {}); return levelFrom(xp[`${guildId}:${userId}`] || 0).level; }

function unlocked(member, level) {
  const boss = isBoss(member);
  return CARDS.SCENES.filter((s) => boss || (s.role ? member.roles.cache.some((r) => r.name === s.role) : level >= s.level));
}

const MEMBER_MARKS = [25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000, 2500, 5000, 7500, 10000];
const fmtK = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(n % 1e6 ? 1 : 0)}M` : `${Math.round(n / 1000)}K`);
const parseSubs = (s) => { const m = /([\d.]+)\s*([KMB])?/i.exec(s || ''); if (!m) return 0; return Math.round(parseFloat(m[1]) * ({ K: 1e3, M: 1e6, B: 1e9 }[(m[2] || '').toUpperCase()] || 1)); };
function durText(ms) {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} hour${h === 1 ? '' : 's'}`;
  return `${Math.round(h / 24)} days`;
}

module.exports = (client) => {
  // ---------- !card : pick your player card scene ----------
  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    const c = (m.content || '').trim().split(/\s+/)[0].toLowerCase();
    if (c === '!card' || c === '!cards' || c === '!scene') {
      const level = levelOf(m.guild.id, m.author.id);
      const open = unlocked(m.member, level);
      const prefs = load('cardprefs.json', {});
      const cur = prefs[m.author.id] || 'garage';
      const e = new EmbedBuilder().setColor(0xf97316).setTitle('🎴 Your player card scenes')
        .setDescription([
          `You're **Level ${level}**. Level up to unlock more scenes for your \`!rank\` card.`,
          '',
          ...CARDS.SCENES.map((s) => `${open.includes(s) ? '✅' : '🔒'} **${s.name}** ${s.role ? `· ${s.role} only` : s.level ? `· Level ${s.level}` : '· everyone'}${s.key === cur ? ' ← current' : ''}`),
        ].join('\n'));
      const menu = new StringSelectMenuBuilder().setCustomId(`card:pick:${m.author.id}`).setPlaceholder('Pick your scene')
        .addOptions(open.map((s) => ({ label: s.name, value: s.key, default: s.key === cur })));
      return m.reply({ embeds: [e], components: [new ActionRowBuilder().addComponents(menu)], allowedMentions: { repliedUser: false } });
    }
    if (c === '!busted' && isBoss(m.member)) {
      const arg = (m.content.split(/\s+/)[1] || '').toLowerCase();
      const st = load('cardsettings.json', { busted: true });
      if (arg === 'off' || arg === 'on') { st.busted = arg === 'on'; save('cardsettings.json', st); }
      return m.reply(`🚔 BUSTED cards are **${st.busted ? 'ON' : 'OFF'}**. (\`!busted on\` / \`!busted off\`)`);
    }
  });

  client.on('interactionCreate', async (i) => {
    if (!i.isStringSelectMenu() || !i.customId.startsWith('card:pick:')) return;
    try {
      if (i.customId.split(':')[2] !== i.user.id) return i.reply({ content: 'Type `!card` to pick your own scene.', ephemeral: true });
      const level = levelOf(i.guild.id, i.user.id);
      const key = i.values[0];
      if (!unlocked(i.member, level).some((s) => s.key === key)) return i.reply({ content: '🔒 That scene is still locked.', ephemeral: true });
      const prefs = load('cardprefs.json', {}); prefs[i.user.id] = key; save('cardprefs.json', prefs);
      const s = CARDS.SCENES.find((x) => x.key === key);
      return i.reply({ content: `🎴 Your player card is now **${s.name}**. Type \`!rank\` to show it off.`, ephemeral: true });
    } catch (e) { console.error('card pick', e.message); }
  });

  // ---------- BUSTED: timeout mugshot posted in general ----------
  client.on('guildMemberUpdate', async (a, b) => {
    try {
      if (b.user.bot) return;
      const before = a.communicationDisabledUntilTimestamp || 0;
      const after = b.communicationDisabledUntilTimestamp || 0;
      if (!(after > Date.now() && before <= Date.now())) return;
      if (!load('cardsettings.json', { busted: true }).busted) return;
      const png = await CARDS.bustedCard(b.user, b.displayName, durText(after - Date.now()));
      if (!png) return;
      const ch = await b.guild.channels.fetch(GENERAL).catch(() => null);
      if (ch) await ch.send({ content: `🚔 **BUSTED!** ${b.displayName} got hauled off to timeout.`, files: [new AttachmentBuilder(png, { name: 'busted.png' })], allowedMentions: { parse: [] } });
    } catch (e) { console.error('busted', e.message); }
  });

  // ---------- MILESTONES: members + YouTube subs ----------
  async function post(guild, png, content) {
    const ch = await guild.channels.fetch(GENERAL).catch(() => null);
    if (ch && png) await ch.send({ content, files: [new AttachmentBuilder(png, { name: 'milestone.png' })], allowedMentions: { parse: [] }, _keepCard: true });
  }
  async function checkMilestones() {
    for (const g of client.guilds.cache.values()) {
      try {
        const st = load('milestones.json', {});
        const key = g.id;
        const cur = st[key] || {};
        // members
        const mc = g.memberCount;
        const hit = MEMBER_MARKS.filter((x) => x <= mc).pop() || 0;
        if (cur.members === undefined) cur.members = hit; // first run: no post
        else if (hit > cur.members) {
          cur.members = hit;
          await post(g, await CARDS.milestoneCard(hit.toLocaleString('en-US'), 'Members', 'Thank you for building the Nation'), `🎉 **WE JUST HIT ${hit} MEMBERS!** Thank you all. Keep inviting the squad 🔥`);
        }
        // youtube subs from the stats channel name, every 10K
        const yc = g.channels.cache.find((c) => c.type === ChannelType.GuildVoice && /^🎥/.test(c.name));
        const subs = parseSubs(yc?.name.split(':')[1]);
        if (subs) {
          const mark = Math.floor(subs / 10000) * 10000;
          if (cur.yt === undefined) cur.yt = mark;
          else if (mark > cur.yt) {
            cur.yt = mark;
            await post(g, await CARDS.milestoneCard(fmtK(mark), 'YouTube subscribers', 'Thank you for riding with me'), `🎉 **JESSE JUST HIT ${fmtK(mark)} SUBSCRIBERS ON YOUTUBE!** 🔥`);
          }
        }
        st[key] = cur; save('milestones.json', st);
      } catch (e) { console.error('milestones', e.message); }
    }
  }
  client.on('guildMemberAdd', () => setTimeout(checkMilestones, 5000));
  client.once('ready', () => { setTimeout(checkMilestones, 60000); setInterval(checkMilestones, 15 * 60 * 1000); });
};

module.exports.levelOf = levelOf;
