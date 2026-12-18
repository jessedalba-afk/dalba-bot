// Invite tracker: credits whoever's invite link a new member used.
// Commands: !invites [@user]   !recruits (top 10 leaderboard)
const fs = require('fs');
const path = require('path');
const { EmbedBuilder } = require('discord.js');
const FILE = path.join(__dirname, 'invites.json');
let data = {}; // { guildId: { inviterId: [memberId, ...] } }
try { data = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(data)); } catch (e) { console.error('invites save', e.message); } };
const cache = new Map(); // guildId -> Map(code -> {uses, inviterId})

async function snapshot(guild) {
  try {
    const invs = await guild.invites.fetch();
    const m = new Map();
    invs.forEach((i) => m.set(i.code, { uses: i.uses || 0, inviterId: i.inviter?.id, bot: !!i.inviter?.bot }));
    cache.set(guild.id, m);
    return m;
  } catch (e) { console.error('invite fetch failed (needs Manage Server):', e.message); return null; }
}

module.exports = (client) => {
  client.once('ready', async () => { for (const g of client.guilds.cache.values()) await snapshot(g); console.log('Invite tracker ready'); });
  client.on('inviteCreate', (i) => { const m = cache.get(i.guild.id) || new Map(); m.set(i.code, { uses: i.uses || 0, inviterId: i.inviter?.id, bot: !!i.inviter?.bot }); cache.set(i.guild.id, m); });
  client.on('inviteDelete', (i) => { cache.get(i.guild?.id)?.delete(i.code); });

  client.on('guildMemberAdd', async (member) => {
    if (member.user.bot) return;
    const before = cache.get(member.guild.id) || new Map();
    const after = await snapshot(member.guild);
    if (!after) return;
    let used = null;
    for (const [code, inv] of after) {
      const prev = before.get(code)?.uses ?? 0;
      if (inv.uses > prev) { used = inv; break; }
    }
    if (!used || !used.inviterId || used.bot || used.inviterId === member.id) return;
    const g = (data[member.guild.id] ||= {});
    const list = (g[used.inviterId] ||= []);
    if (!list.includes(member.id)) { list.push(member.id); save(); client.emit('recruited', member, used.inviterId); }
  });

  client.on('messageCreate', async (m) => {
    if (m.author.bot || !m.guild) return;
    const c = m.content.trim().toLowerCase();
    const g = data[m.guild.id] || {};
    if (c === '!invites' || c.startsWith('!invites ')) {
      const user = m.mentions.users.first() || m.author;
      const n = (g[user.id] || []).length;
      return m.reply({ content: `📨 **${user.username}** has recruited **${n}** ${n === 1 ? 'person' : 'people'} to Dalba Nation.`, allowedMentions: { repliedUser: false } });
    }
    if (c === '!recruits' || c === '!inviteboard') {
      const rows = Object.entries(g).map(([id, l]) => [id, l.length]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 10);
      const medals = ['🥇', '🥈', '🥉'];
      const desc = rows.length
        ? rows.map(([id, n], i) => `${medals[i] || `**${i + 1}.**`} <@${id}> — **${n}** recruit${n === 1 ? '' : 's'}`).join('\n')
        : 'No recruits yet. Make your own invite with **Invite People** and be the first. 👀';
      const e = new EmbedBuilder().setTitle('🏍️ Recruit for the Nation — Leaderboard').setColor(0xf97316).setDescription(desc)
        .setFooter({ text: 'Contest ends Jan 11, 2027 · Use your OWN invite link so it counts' });
      return m.reply({ embeds: [e], allowedMentions: { repliedUser: false, users: [] } });
    }
  });
};
