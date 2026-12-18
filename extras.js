// Welcome cards, pick-your-roles, live counters, OG countdown, game-idea voting, support tickets.
const fs = require('fs');
const path = require('path');
const {
  AttachmentBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ChannelType, PermissionsBitField,
} = require('discord.js');

const GENERAL = '1581325173855092817';
const GAME_IDEAS = '1581325076010373230';
const YT_URL = 'https://www.youtube.com/@jessedalba?hl=en&gl=US&persist_hl=1&persist_gl=1';
const OG_CUTOFF = Date.parse('2027-01-11T23:59:59-05:00');

const SELF_ROLES = [
  { key: 'bikers', name: '🏍️ Bikers', color: 0xf97316, label: 'Bikers', emoji: '🏍️' },
  { key: 'gamers', name: '🎮 Gamers', color: 0x8b5cf6, label: 'Gamers', emoji: '🎮' },
  { key: 'degens', name: '📈 Degens', color: 0x22c55e, label: 'Degens', emoji: '📈' },
];
// Keys Testers is NOT self-assign: hand-picked by Jesse/mods with !tester @user (not tied to donations, per GoFundMe rules)
const TESTER = { name: '🔑 Keys Testers', color: 0xeab308 };
const GOFUNDME = process.env.GOFUNDME_URL || 'https://gofund.me/1fa9c5264';
const testerHow = () => GOFUNDME
  ? `Donate to the GoFundMe (${GOFUNDME}), then open a ticket in #support with your receipt and a mod will add you.`
  : 'Donate to the GoFundMe (link in Jesse\'s bio), then open a ticket in #support with your receipt and a mod will add you.';
function rolePanel() {
  const e = new EmbedBuilder().setColor(0xf97316).setTitle('🎭 Pick your roles')
    .setDescription([
      'Tap a button to add or remove a role. It colors your name and gets you pinged for the stuff you care about.',
      '',
      '🏍️ **Bikers**: rides, bikes, meetups',
      '🎮 **Gamers**: gaming sessions and streams',
      '📈 **Degens**: trading talk and big market moves',
      '',
      '🔑 **The Keys Testers** (early builds and playtests) are hand-picked by Jesse from active members.',
      `Want to help the game get made? ${GOFUNDME}`,
    ].join('\n'));
  const row = new ActionRowBuilder().addComponents(SELF_ROLES.map((r) =>
    new ButtonBuilder().setCustomId(`selfrole:${r.key}`).setLabel(r.label).setEmoji(r.emoji).setStyle(ButtonStyle.Secondary)));
  return { embeds: [e], components: [row] };
}

const isBoss = (mem) => mem && (mem.id === mem.guild.ownerId || mem.permissions.has(PermissionsBitField.Flags.Administrator));
const isMod = (mem) => mem && (isBoss(mem) || mem.permissions.has(PermissionsBitField.Flags.ModerateMembers));

// ---------- welcome card ----------
let Resvg = null;
try { ({ Resvg } = require('@resvg/resvg-js')); } catch (e) { console.error('resvg not available', e.message); }
// All card backgrounds: card_*.jpg (8 designs), fallback welcome_bg.jpg. A random one is used per member.
const BGS = (() => {
  try {
    const files = fs.readdirSync(__dirname).filter((f) => /^card_.+\.jpg$/i.test(f)).sort();
    const list = (files.length ? files : ['welcome_bg.jpg']).map((f) => fs.readFileSync(path.join(__dirname, f)).toString('base64'));
    console.log(`Welcome cards: ${list.length} designs`);
    return list;
  } catch (e) { console.error('welcome bgs', e.message); return []; }
})();
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function welcomeCard(member, n) {
  if (!Resvg || !BGS.length) return null;
  const BG = BGS[nextCard()];
  let avatar = '';
  try {
    const r = await fetch(member.user.displayAvatarURL({ extension: 'png', size: 256 }));
    avatar = Buffer.from(await r.arrayBuffer()).toString('base64');
  } catch {}
  let name = (member.displayName || member.user.username).replace(/[^\x20-\x7EÀ-ɏ]/g, '').trim() || member.user.username;
  if (name.length > 20) name = name.slice(0, 19) + '…';
  const nameSize = name.length > 14 ? 58 : 72;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1100" height="799">
  <defs>
    <clipPath id="c"><circle cx="105" cy="709" r="70"/></clipPath>
    <filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000" flood-opacity="0.9"/></filter>
    <linearGradient id="o" x1="0" x2="1"><stop offset="0" stop-color="#ff7a18"/><stop offset="1" stop-color="#ff2e63"/></linearGradient>
    <linearGradient id="bar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#140a24"/><stop offset="1" stop-color="#07040f"/></linearGradient>
  </defs>
  <rect x="0" y="0" width="1100" height="799" fill="url(#bar)"/>
  <image href="data:image/jpeg;base64,${BG}" x="0" y="0" width="1100" height="619" preserveAspectRatio="xMidYMid slice"/>
  <rect x="0" y="619" width="1100" height="5" fill="url(#o)"/>
  <rect x="0" y="794" width="1100" height="5" fill="url(#o)"/>
  <circle cx="105" cy="709" r="77" fill="url(#o)"/>
  <circle cx="105" cy="709" r="73" fill="#0b0614"/>
  ${avatar ? `<image href="data:image/png;base64,${avatar}" x="35" y="639" width="140" height="140" clip-path="url(#c)"/>` : ''}
  <text x="208" y="672" font-family="Inter" font-weight="800" font-size="22" letter-spacing="5" fill="#ffb347">WELCOME TO DALBA NATION</text>
  <text x="205" y="${nameSize > 64 ? 752 : 748}" font-family="Anton" font-size="${nameSize}" fill="#ffffff" filter="url(#sh)">${esc(name.toUpperCase())}</text>
  <rect x="868" y="652" width="200" height="44" rx="22" fill="url(#o)"/>
  <text x="968" y="682" text-anchor="middle" font-family="Inter" font-weight="800" font-size="22" fill="#ffffff">MEMBER #${n}</text>
  <text x="1068" y="752" text-anchor="end" font-family="Inter" font-weight="800" font-size="19" fill="#a1a1aa">GLAD YOU PULLED UP</text>
</svg>`;
  const png = new Resvg(svg, {
    font: { fontFiles: [path.join(__dirname, 'Anton.ttf'), path.join(__dirname, 'InterXB.otf')], loadSystemFonts: false, defaultFontFamily: 'Inter' },
  }).render().asPng();
  return png;
}

// Straight rotation: card 1, 2, 3 ... last, then back to 1. Position survives restarts.
const DECK_FILE = path.join(__dirname, 'cards_state.json');
function nextCard() {
  let st; try { st = JSON.parse(fs.readFileSync(DECK_FILE, 'utf8')); } catch { st = { last: -1 }; }
  const pick = ((Number.isInteger(st.last) ? st.last : -1) + 1) % BGS.length;
  try { fs.writeFileSync(DECK_FILE, JSON.stringify({ last: pick })); } catch {}
  return pick;
}

// ---------- counters ----------
async function ytSubs() {
  try {
    const html = await (await fetch(YT_URL, { headers: {
      'accept-language': 'en-US,en;q=0.9', cookie: 'SOCS=CAI; CONSENT=YES+cb',
      'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
    } })).text();
    const w = /([\d.,]+)\s*(thousand|million|billion)\s+subscribers/i.exec(html);
    if (w) return w[1] + { thousand: 'K', million: 'M', billion: 'B' }[w[2].toLowerCase()];
    const m = /([\d.,]+\s?[KMB]?) subscribers/i.exec(html);
    if (!m) { const k = html.search(/subscriber|abonn|suscript/i); console.error('yt subs not found; hint:', k > 0 ? html.slice(k - 80, k + 40).replace(/[^\w .,:"-]/g, '') : 'none'); }
    return m ? m[1].replace(/\s/g, '') : null;
  } catch { return null; }
}
// Instagram / TikTok follower counts. Handles + last known counts live in socials.json.
// !setsocial instagram <handle> · !setsocial tiktok <handle> · !setstat instagram 12.3K (manual override)
const SOC_FILE = path.join(__dirname, 'socials.json');
const loadSoc = () => { try { return JSON.parse(fs.readFileSync(SOC_FILE, 'utf8')); } catch { return { instagram: 'jessedalba', tiktok: 'JesseDalba', ig: null, tt: null }; } };
const saveSoc = (v) => { try { fs.writeFileSync(SOC_FILE, JSON.stringify(v, null, 2)); } catch {} };
const compact = (n) => n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.?0+$/, '')}M` : n >= 1e3 ? `${(n / 1e3).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, '')}K` : String(n);
const UA2 = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
async function igFollowers(h) {
  if (!h) return null;
  try {
    const r = await fetch(`https://i.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(h)}`, { headers: { 'x-ig-app-id': '936619743392459', 'user-agent': UA2 } });
    const j = await r.json();
    const n = j?.data?.user?.edge_followed_by?.count;
    if (typeof n === 'number') return compact(n);
  } catch {}
  try {
    const html = await (await fetch(`https://www.instagram.com/${encodeURIComponent(h)}/`, { headers: { 'user-agent': UA2, 'accept-language': 'en-US' } })).text();
    const m = /content="([\d.,]+[KMB]?) Followers/i.exec(html);
    if (m) return m[1].replace(/,/g, '').replace(/^(\d+)$/, (x) => compact(+x));
  } catch {}
  return null;
}
async function ttFollowers(h) {
  if (!h) return null;
  try {
    const html = await (await fetch(`https://www.tiktok.com/@${encodeURIComponent(h)}?lang=en`, { headers: { 'user-agent': UA2, 'accept-language': 'en-US' } })).text();
    const m = /"followerCount":(\d+)/.exec(html);
    if (m) return compact(+m[1]);
  } catch {}
  return null;
}

function daysLeft() {
  const ms = OG_CUTOFF - Date.now();
  if (ms <= 0) return null;
  return Math.max(1, Math.floor(ms / 86400000));
}

module.exports = (client) => {
  // ---- welcome card on join (posted to general, after the text welcome) ----
  client.on('guildMemberAdd', async (member) => {
    if (member.user.bot) return;
    try {
      const png = await welcomeCard(member, member.guild.memberCount);
      if (!png) return;
      const ch = await member.guild.channels.fetch(GENERAL);
      await ch.send({ files: [new AttachmentBuilder(png, { name: 'welcome.png' })], _keepCard: true }); // new-member cards are never auto-deleted
    } catch (e) { console.error('welcome card', e.message); }
  });

  // ---- counters + countdown: voice channels named 👥 / 🎥 / ⏳ ----
  async function updateCounters() {
    for (const g of client.guilds.cache.values()) {
      try {
        const chans = g.channels.cache.filter((c) => c.type === ChannelType.GuildVoice);
        const set = async (re, name) => {
          const c = chans.find((x) => re.test(x.name));
          if (c && name && c.name !== name) await c.setName(name).catch((e) => console.error('counter', e.message));
        };
        await set(/^👥/, `👥 Members: ${g.memberCount.toLocaleString('en-US')}`);
        const subs = await ytSubs();
        if (subs) await set(/^🎥/, `🎥 YouTube: ${subs}`);
        const soc = loadSoc();
        const ig = (await igFollowers(soc.instagram)) || soc.ig;
        const tt = (await ttFollowers(soc.tiktok)) || soc.tt;
        if (ig !== soc.ig || tt !== soc.tt) saveSoc({ ...soc, ig, tt });
        const stats = g.channels.cache.find((x) => x.type === ChannelType.GuildCategory && /SERVER STATS/i.test(x.name));
        const ensure = async (re, name) => {
          if (chans.find((x) => re.test(x.name)) || !stats) return;
          await g.channels.create({ name, type: ChannelType.GuildVoice, parent: stats.id, reason: 'Stats counter' })
            .then((c) => c.lockPermissions().catch(() => {})).catch((e) => console.error('counter create', e.message));
        };
        if (ig) { await ensure(/^📸/, `📸 Instagram: ${ig}`); await set(/^📸/, `📸 Instagram: ${ig}`); }
        if (tt) { await ensure(/^🎵/, `🎵 TikTok: ${tt}`); await set(/^🎵/, `🎵 TikTok: ${tt}`); }
        const d = daysLeft();
        await set(/^⏳/, d ? `⏳ OG closes in ${d} day${d === 1 ? '' : 's'}` : '⏳ OG is closed');
      } catch (e) { console.error('counters', e.message); }
    }
  }
  client.once('ready', async () => {
    // Update the already-posted role panel (Testers button removed: GoFundMe donors only)
    try {
      const ch = await client.channels.fetch('1581480470019964958');
      const msgs = await ch.messages.fetch({ limit: 30 });
      const panel = msgs.find((x) => x.author.id === client.user.id && x.embeds[0]?.title === '🎭 Pick your roles');
      if (panel && panel.embeds[0]?.description !== rolePanel().embeds[0].data.description) { await panel.edit(rolePanel()); console.log('Role panel updated'); }
      const tr = ch.guild.roles.cache.find((x) => x.name === TESTER.name);
      if (tr) console.log(`Keys Testers holders: ${tr.members.map((x) => x.user.username).join(', ') || 'none'}`);
    } catch (e) { console.error('role panel update', e.message); }
  });
  client.once('ready', () => { setTimeout(updateCounters, 15000); setInterval(updateCounters, 10 * 60 * 1000); });

  // ---- game idea voting ----
  client.on('messageCreate', async (m) => {
    if (m.author.bot || !m.guild || m.channel.id !== GAME_IDEAS) return;
    if (m.content.startsWith('!')) return;
    try {
      await m.react('👍'); await m.react('👎');
      const title = (m.content.split('\n')[0] || 'Idea').replace(/[*_`~|<>@#]/g, '').trim().slice(0, 80) || 'Idea';
      await m.startThread({ name: `💬 ${title}`, autoArchiveDuration: 10080 }).catch(() => {});
    } catch (e) { console.error('idea vote', e.message); }
  });

  client.on('messageCreate', async (m) => {
    if (m.author.bot || !m.guild) return;
    const cmd = m.content.trim().split(/\s+/)[0].toLowerCase();

    // !topideas: best game ideas by votes
    if (cmd === '!topideas') {
      try {
        const ch = await m.guild.channels.fetch(GAME_IDEAS);
        const msgs = await ch.messages.fetch({ limit: 100 });
        const scored = msgs.filter((x) => !x.author.bot && x.content).map((x) => {
          const up = (x.reactions.cache.get('👍')?.count || 1) - 1;
          const down = (x.reactions.cache.get('👎')?.count || 1) - 1;
          return { x, score: up - down, up, down };
        }).sort((a, b) => b.score - a.score).slice(0, 5);
        if (!scored.length) return m.reply('No ideas yet. Drop one in #game-ideas!');
        const e = new EmbedBuilder().setColor(0xf97316).setTitle('💡 Top game ideas for The Keys')
          .setDescription(scored.map((s, i) => `**${i + 1}.** ${s.x.content.split('\n')[0].slice(0, 120)}\n> 👍 ${s.up} · 👎 ${s.down} · by <@${s.x.author.id}> · [jump](${s.x.url})`).join('\n\n'));
        return m.reply({ embeds: [e], allowedMentions: { parse: [] } });
      } catch (e) { return m.reply(`Couldn't load ideas: ${e.message}`).catch(() => {}); }
    }

    if (cmd === '!updatecounters' && isBoss(m.member)) { await updateCounters(); return m.react('✅').catch(() => {}); }

    if (cmd === '!testwelcome' && isBoss(m.member)) {
      const png = await welcomeCard(m.member, m.guild.memberCount).catch((e) => { m.reply(`Card failed: ${e.message}`); return null; });
      if (png) return m.channel.send({ files: [new AttachmentBuilder(png, { name: 'welcome.png' })] });
    }

    // socials for the stats counters (Jesse only)
    if (cmd === '!setsocial' && isBoss(m.member)) {
      const [, plat, handle] = m.content.trim().split(/\s+/);
      const key = /^(ig|insta|instagram)$/i.test(plat || '') ? 'instagram' : /^(tt|tiktok)$/i.test(plat || '') ? 'tiktok' : null;
      if (!key || !handle) return m.reply('Use: `!setsocial instagram <handle>` or `!setsocial tiktok <handle>`');
      const soc = loadSoc(); soc[key] = handle.replace(/^@/, ''); saveSoc(soc);
      await updateCounters();
      const v = loadSoc()[key === 'instagram' ? 'ig' : 'tt'];
      return m.reply(v ? `✅ ${key} set to @${soc[key]}: **${v}** followers.` : `✅ ${key} set to @${soc[key]}, but I couldn't read the count from here. Set it by hand: \`!setstat ${key} 12.3K\``);
    }
    if (cmd === '!setstat' && isBoss(m.member)) {
      const [, plat, val] = m.content.trim().split(/\s+/);
      const key = /^(ig|insta|instagram)$/i.test(plat || '') ? 'ig' : /^(tt|tiktok)$/i.test(plat || '') ? 'tt' : null;
      if (!key || !val) return m.reply('Use: `!setstat instagram 12.3K` or `!setstat tiktok 50K`');
      const soc = loadSoc(); soc[key] = val.toUpperCase(); saveSoc(soc);
      await updateCounters();
      return m.react('✅').catch(() => {});
    }

    // !tester @user: give/remove Keys Testers (mods + Jesse only)
    if (cmd === '!tester' && isMod(m.member)) {
      const target = m.mentions.members.first();
      if (!target) return m.reply('Use: `!tester @user` (toggles 🔑 Keys Testers)');
      let role = m.guild.roles.cache.find((x) => x.name === TESTER.name);
      if (!role) role = await m.guild.roles.create({ name: TESTER.name, color: TESTER.color, reason: 'Keys Testers' });
      if (target.roles.cache.has(role.id)) {
        await target.roles.remove(role, `by ${m.author.tag}`);
        return m.reply(`Removed 🔑 Keys Testers from ${target}.`);
      }
      await target.roles.add(role, `Tester, by ${m.author.tag}`);
      client.modlog?.(m.guild, 0xeab308, '🔑 Tester added', [['User', `${target}`, true], ['By', `${m.author}`, true]]);
      return m.reply(`🔑 ${target} is now a **Keys Tester**. Welcome to the test crew!`);
    }

    // !rolepanel: posts the pick-your-roles buttons (Jesse only)
    if (cmd === '!rolepanel' && isBoss(m.member)) {
      for (const r of SELF_ROLES) {
        if (!m.guild.roles.cache.find((x) => x.name === r.name)) {
          await m.guild.roles.create({ name: r.name, color: r.color, mentionable: false, reason: 'Self-assign role' }).catch((e) => console.error('role create', e.message));
        }
      }
      await m.channel.send(rolePanel());
      return m.delete().catch(() => {});
    }

    // !ticketpanel: posts the support ticket button (Jesse only)
    if (cmd === '!ticketpanel' && isBoss(m.member)) {
      const e = new EmbedBuilder().setColor(0x3b82f6).setTitle('🎫 Need help? Open a ticket')
        .setDescription([
          'Press the button below to open a **private chat with Jesse and the mods**.',
          '',
          'Use it for:',
          '• Reporting someone or something',
          '• Appealing a mute',
          '• Questions about the server, the contest or The Keys',
          '• Anything you don\'t want to post in public',
          '',
          '*Please don\'t open tickets just to say hi.*',
        ].join('\n'));
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('ticket:open').setLabel('Open a ticket').setEmoji('🎫').setStyle(ButtonStyle.Primary));
      await m.channel.send({ embeds: [e], components: [row] });
      return m.delete().catch(() => {});
    }
  });

  // ---- buttons ----
  client.on('interactionCreate', async (i) => {
    if (!i.isButton()) return;
    try {
      if (i.customId === 'selfrole:testers') {
        return i.reply({ content: '🔑 The Keys Testers are hand-picked by Jesse from active members. Stay active in the server!', ephemeral: true });
      }
      if (i.customId.startsWith('selfrole:')) {
        const def = SELF_ROLES.find((r) => r.key === i.customId.split(':')[1]);
        const role = def && i.guild.roles.cache.find((x) => x.name === def.name);
        if (!role) return i.reply({ content: 'That role is missing, tell a mod.', ephemeral: true });
        if (i.member.roles.cache.has(role.id)) {
          await i.member.roles.remove(role, 'Self-role');
          return i.reply({ content: `Removed **${role.name}**.`, ephemeral: true });
        }
        await i.member.roles.add(role, 'Self-role');
        return i.reply({ content: `✅ You're now **${role.name}**!`, ephemeral: true });
      }

      if (i.customId === 'ticket:open') {
        const open = i.channel.threads.cache.find((t) => !t.archived && t.name.endsWith(`· ${i.user.username}`));
        if (open) return i.reply({ content: `You already have a ticket open: <#${open.id}>`, ephemeral: true });
        const t = await i.channel.threads.create({
          name: `🎫 Ticket · ${i.user.username}`.slice(0, 95), type: ChannelType.PrivateThread,
          invitable: false, autoArchiveDuration: 10080, reason: `Ticket for ${i.user.tag}`,
        });
        await t.members.add(i.user.id);
        const modRole = i.guild.roles.cache.find((r) => r.name === 'Moderator');
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('ticket:close').setLabel('Close ticket').setEmoji('🔒').setStyle(ButtonStyle.Danger));
        await t.send({
          content: `<@${i.user.id}> thanks for reaching out! Tell us what's going on and a mod or Jesse will answer here.${modRole ? `\n<@&${modRole.id}>` : ''}`,
          components: [row],
          allowedMentions: { users: [i.user.id], roles: modRole ? [modRole.id] : [] },
        });
        client.modlog?.(i.guild, 0x3b82f6, '🎫 Ticket opened', [['User', `<@${i.user.id}>`, true], ['Thread', `<#${t.id}>`, true]]);
        return i.reply({ content: `✅ Ticket opened: <#${t.id}>`, ephemeral: true });
      }

      if (i.customId === 'ticket:close') {
        if (!i.channel?.isThread()) return;
        const opener = i.channel.name.endsWith(`· ${i.user.username}`);
        if (!opener && !isMod(i.member)) return i.reply({ content: 'Only the person who opened it or a mod can close this.', ephemeral: true });
        await i.reply({ content: `🔒 Ticket closed by <@${i.user.id}>.`, allowedMentions: { parse: [] } });
        client.modlog?.(i.guild, 0x6b7280, '🔒 Ticket closed', [['Thread', `<#${i.channel.id}>`, true], ['By', `<@${i.user.id}>`, true]]);
        await i.channel.setLocked(true).catch(() => {});
        await i.channel.setArchived(true).catch(() => {});
      }
    } catch (e) {
      console.error('extras button', e.message);
      if (!i.replied && !i.deferred) i.reply({ content: 'Something went wrong, try again.', ephemeral: true }).catch(() => {});
    }
  });
};
