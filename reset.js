// !videopoll Idea 1 | Idea 2 | Idea 3  (staff) — server votes on Jesse's next video, 24h, results posted in general
// !resetserver CONFIRM (owner only) — wipes every text channel (pinned + button panels kept) and posts a simple explainer at the top of each
const fs = require('fs');
const path = require('path');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionsBitField, AttachmentBuilder } = require('discord.js');

const GENERAL = '1581325173855092817';
const loadJ = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')); } catch { return d; } };
const saveJ = (f, v) => { try { fs.writeFileSync(path.join(__dirname, f), JSON.stringify(v)); } catch (e) { console.error('save', f, e.message); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TWO_WEEKS = 14 * 24 * 3600e3 - 60e3;

// simple "what is this channel for" text, matched by channel name
const EXPLAIN = [
  [/general/i, '💬 GENERAL CHAT', 'The main hangout. Talk about anything, say hi, meet people.\n\n**Start here:** type `!help` to see everything the bot can do.'],
  [/welcome/i, '👋 WELCOME', 'New people get welcomed here.\n\n**1.** Read the rules\n**2.** Pick your roles\n**3.** Say hi in general'],
  [/rules/i, '📜 DALBA NATION RULES', [
    'Motorcycles, gaming, YouTube and **The Keys**. Keep it fun, keep it real.',
    '',
    '**1. Respect everyone.** Debate ideas, not people. No harassment or bullying.',
    '**2. No hate speech.** Racism, slurs, extremist stuff = instant ban.',
    '**3. No threats.** Not even "jokes" about hurting real people.',
    '**4. No NSFW.** Keep every channel clean.',
    '**5. No spam, links or self-promo.** No ads, DM spam or follow-begging.',
    '**6. No scams.** The team will NEVER DM you for money or passwords. Report anyone who does.',
    '**7. Use the right channels.** Ideas → game-ideas · bugs → bug-reports · bike pics → rides-and-bikes',
    '**8. Don\'t mess with server/channel names, icons or roles** unless you\'re staff.',
    '**9. Follow Discord\'s rules:** https://discord.com/guidelines',
    '**10. Mods have the final say.** Disagree? DM a mod calmly.',
    '',
    '⚠️ **Warning → timeout → kick → ban.** Hate, threats or scams = instant ban.',
    'By chatting here, you agree to these rules.',
  ].join('\n')],
  [/announce/i, '📢 ANNOUNCEMENTS', 'Official news from Jesse: updates, videos, streams and drops.\nOnly Jesse posts here. Turn on notifications so you don\'t miss anything.'],
  [/support-the-game/i, '💸 SUPPORT THE GAME', 'Help fund **The Keys**, the game Jesse is building.\nEvery dollar goes straight into making it.'],
  [/pick-your-roles|roles/i, '🎭 PICK YOUR ROLES', 'Tap the buttons to pick your roles and choose which pings you want.'],
  [/^.{0,4}support$|ticket/i, '🎫 SUPPORT', 'Need a mod? Open a ticket here and someone will help you.'],
  [/get-in-the-game/i, '🛒 GET IN THE GAME', 'Want your name or stuff inside **The Keys**? This is how.'],
  [/commands/i, '📖 COMMANDS', 'Every bot command in one place. Short version: type `!help` anywhere.'],
  [/recruit/i, '🤝 HALL OF RECRUITERS', 'Everyone who\'s grown Dalba Nation, live. Invite friends with YOUR link and get **$200** each.\n`!recruit` to see your rank.'],
  [/leaderboard/i, '💰 LEADERBOARD', 'The richest people in the server, live. Updates every 2 minutes.\nWant to be on it? `!work` · `!fish` · `!race` · **deal me in 100**'],
  [/devlog/i, '🔑 DEVLOG', 'Behind-the-scenes updates on **The Keys** while Jesse builds it.'],
  [/game-ideas/i, '💡 GAME IDEAS · THE KEYS', 'Every idea above is saved and being read. Thank you for helping shape the game. 🧡\n\n**How it works from here:**\n**1.** Type `!suggest your idea` (one idea per message)\n**2.** The server votes on it with reactions\n**3.** The top ideas go straight to Jesse every Sunday\n\nThe best ones end up in **The Keys**.'],
  [/bug/i, '🐛 BUG REPORTS', 'Something broken in the bot or the game? Post what happened and what you typed.'],
  [/devteam|dev-team/i, '🛠 JOIN THE DEV TEAM', 'Want to help build **The Keys**? Apply here.'],
  [/new-videos|videos/i, '📺 NEW VIDEOS', 'Jesse\'s new YouTube videos post here automatically.\nWatch it, drop a comment, then talk about it in the thread under the post.'],
  [/rides|bikes/i, '🏍 RIDES & BIKES', 'Show off your ride: bikes, cars, builds, crashes.\nThink you\'re faster? `!race @someone 500`'],
  [/clips|memes/i, '🎬 CLIPS & MEMES', 'Post your clips and memes. Memes of Jesse\'s videos are extra welcome.'],
  [/degen|trading/i, '📈 DEGEN TRADING', 'Stocks, crypto and bad decisions. Not financial advice.'],
  [/florida-man/i, '🌴 FLORIDA MAN', 'The wildest Florida Man headlines and clips.\nDaily REAL or FAKE game at 3pm in general.'],
  [/bump/i, '🚀 BUMP = FREE MONEY', 'Type `/bump`, pick a site from the popup, repeat for each one.\n**$200** per site · **$750** if you do all 3 within 5 minutes.\n`!bumpall` shows which ones are ready.'],
  [/mods-and-og|^.{0,4}og-?lounge|^.{0,4}og$/i, '👑 MODS & OG', 'Hangout for OG members and mods.'],
  [/casino/i, '🎰 CASINO', 'Type **deal me in 100** to play blackjack, then **hit me**, **stay** or **double**.\n`!slots 100` · `!lotto buy 5` · `!bjstats`'],
  [/county-jail|jail/i, '🚔 COUNTY JAIL', 'Mugshots and **jury trials** happen here. Vote guilty or innocent when someone gets booked.\nLocked up? `!bail` · `!escape` · `!bribe 300` · `!lawyer`'],
  [/scanner/i, '📻 POLICE SCANNER', 'Live crime reports from around the server. Read only.'],
  [/request-queue/i, '📮 REQUEST QUEUE (staff)', 'Member requests land here. Approve, decline or mark done.'],
  [/server-requests|requests/i, '📮 SERVER REQUESTS', 'Want a new feature or something changed? Tap the button and fill out the form.\nJesse reads every request.'],
  [/mod-log|modlog/i, '📋 MOD LOG (staff)', 'Automatic log of deletes, edits, mutes and bans.'],
  [/moderator|mod-only|staff/i, '🛡 MOD CHAT (staff)', 'Private chat for the mod team.'],
  [/dev-applications|applications/i, '📥 DEV APPLICATIONS (staff)', 'Dev team applications come in here.'],
];
// info channels: Jesse's and the bot's real posts (guides, panels, how-tos) are kept, chatter is wiped
const SKIP_CH = /rides|bikes|clips|memes|game-ideas/i;
const KEEP_CH = /recruit|welcome|support-the-game|pick-your-roles|^.{0,4}support$|get-in-the-game|commands|leaderboard|server-requests|devlog/i;

// banner art + color per channel for the explainers
const ART_CH = [[/casino/i, 'casino_win'], [/county-jail/i, 'jury'], [/scanner/i, 'chase'], [/bump/i, 'bump'], [/leaderboard/i, 'kingpin'], [/recruit/i, 'recruit'],
  [/welcome/i, 'recruit'], [/florida-man/i, 'card_fm2'], [/announce/i, 'race_bike'], [/new-videos/i, 'test'], [/clips|memes/i, 'race_crash'], [/rides|bikes/i, 'race_bike'], [/degen/i, 'casino_bust'],
  [/game-ideas|devlog|get-in-the-game|support-the-game/i, 'job'], [/server-requests/i, 'report']];
const artFor = (ch) => (ART_CH.find(([re]) => re.test(ch.name)) || [])[1];
const colorFor = (ch) => (/mod|log|queue|applications/i.test(ch.name) ? 0x64748b : /jail|scanner|rules/i.test(ch.name) ? 0xef4444 : /casino|leaderboard|bump/i.test(ch.name) ? 0xfacc15 : 0xf97316);
const explainFor = (ch) => EXPLAIN.find(([re]) => re.test(ch.name)) || [null, `# ${ch.name}`, ch.topic || 'Chat about this topic here.'];

module.exports = (client) => {

  const pic = (kind) => { const f = fs.readdirSync(__dirname).filter((x) => new RegExp(`^${kind}_\\d+\\.jpg$`).test(x)); return f.length ? new AttachmentBuilder(path.join(__dirname, require('./artdeck').next(kind, f)), { name: 'hype.jpg' }) : null; };
  const WHATS_NEW = [
    '💼 **Jobs** · `!work` for a random Florida job (8 hours, $50–$1,000)',
    '🎣 **Grind** · `!fish` · `!dumpster` · `!panhandle` · sell what you find with `!pawn`',
    '🎰 **Casino** · type **deal me in 100** for blackjack · `!slots 100` · `!lotto buy 5`',
    '🔫 **Crime** · `!rob @user` · police chases · bounties · `!snitch` (careful, it can get people SWATTED and you jailed)',
    '⚖️ **Jail** · every arrest gets a **jury trial**: chat votes guilty or innocent',
    '🧠 **Mental State** · crimes push you from 😇 Saint all the way to 👹 UNREDEEMABLE, and it shows next to your name · `!psycho`',
    '🏁 **Street races** · `!race @user 500` · 20 rides in `!garage`',
    '⚔️ **Duels & pets** · `!duel @user 500` · `!pets`',
    '🤝 **Recruit** · `!recruit` · **$200** for every friend you bring who stays',
    '🚀 **Bump** · `/bump` in the bump channel · **$200** per site, **$750** for all 3',
    '💰 **Rich list** · live in the leaderboard channel',
  ];
  async function postHype(g) {
    const gen = g.channels.cache.get(GENERAL);
    const yt = 'https://www.youtube.com/@jessedalba'; const gfm = process.env.GOFUNDME_URL || 'https://gofund.me/1fa9c5264';
    if (gen) {
      const e = new EmbedBuilder().setColor(0xef4444).setTitle('🚨 THE BIG UPDATE IS LIVE 🚨')
        .setDescription([
          'Chat got wiped clean. Fresh start. **Say hi** 👇',
          '',
          'I put **hours** into this. The whole server is a game now: make money, rob people, race, go to jail, get put on trial, climb the rich list. And your cash is going to matter: it\'s getting used for **exclusive stuff in The Keys** that nobody else can get.',
          '',
          WHATS_NEW.join('\n'),
          '',
          '**But it only works if you\'re active.** If nobody talks, the server dies. Chime in right here in general, play, invite your friends (you literally get paid for it).',
          '',
          '🛑 **That\'s the last big update for now.** Want something added? Put it in the server requests channel. I\'ll be reading every one and building the best ideas.',
          '',
          `🎥 Support me on YouTube: ${yt}`,
          `🎮 Help fund The Keys: ${gfm}`,
          '',
          'Type `!help` to start. Let\'s go. 🏍️',
        ].join('\n'));
      const a = pic('race_bike'); if (a) e.setImage('attachment://hype.jpg');
      await gen.send({ content: '@everyone', embeds: [e], files: a ? [a] : [], allowedMentions: { parse: ['everyone'] } }).catch(() => {});
    }
    const ann = g.channels.cache.find((c) => /announce/i.test(c.name));
    if (ann) await ann.send({ content: '@everyone', allowedMentions: { parse: ['everyone'] }, embeds: [new EmbedBuilder().setColor(0xf97316).setTitle('🆕 WHAT\'S IN THE SERVER NOW').setDescription(`${WHATS_NEW.join('\n')}\n\nEverything: \`!help\` or the commands channel.`)] }).catch(() => {});
  }

  // new bot avatar: applied once when bot_avatar.png changes
  client.once('ready', async () => {
    try {
      const f = path.join(__dirname, 'bot_avatar.png'); if (!fs.existsSync(f)) return;
      const sz = fs.statSync(f).size; const st = loadJ('avatar_state.json', {});
      if (st.size === sz) return;
      await client.user.setAvatar(f); saveJ('avatar_state.json', { size: sz, at: Date.now() }); console.log('Bot avatar updated');
    } catch (e) { console.error('avatar', e.message); }
  });

  // ---------- ACTIVITY CHECK: !activitycheck (staff) · tap ✅ within 24h, active people get the role, staff get the lurker list ----------
  const checks = new Map();
  client.on('interactionCreate', async (i) => {
    if (!i.isButton() || !i.customId.startsWith('actv:')) return;
    const C = checks.get(i.customId.split(':')[1]); if (!C) return i.reply({ content: 'This check is over.', ephemeral: true }).catch(() => {});
    if (C.has(i.user.id)) return i.reply({ content: '✅ Already checked in.', ephemeral: true }).catch(() => {});
    C.add(i.user.id);
    let role = i.guild.roles.cache.find((x) => x.name === '✅ Active'); if (!role) role = await i.guild.roles.create({ name: '✅ Active', reason: 'activity check' }).catch(() => null);
    if (role) i.member.roles.add(role).catch(() => {});
    return i.reply({ content: `✅ You're checked in. **${C.size}** people so far.`, ephemeral: true }).catch(() => {});
  });
  async function activityCheck(g, ch) {
    let role = g.roles.cache.find((x) => x.name === '✅ Active');
    if (role) { await g.members.fetch().catch(() => {}); for (const mem of role.members.values()) await mem.roles.remove(role).catch(() => {}); }
    const e = new EmbedBuilder().setColor(0x22c55e).setTitle('✅ ACTIVITY CHECK')
      .setDescription('Still here? Tap the button within **24 hours** to check in and get the **✅ Active** role.\nPeople who don\'t check in get marked as lurkers. 👀').setFooter({ text: 'Dalba Nation · activity check' });
    const msg = await ch.send({ content: '@everyone', embeds: [e], allowedMentions: { parse: ['everyone'] } }).catch(() => null); if (!msg) return;
    await msg.edit({ components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`actv:${msg.id}`).setLabel("I'm here").setEmoji('✅').setStyle(ButtonStyle.Success))] }).catch(() => {});
    checks.set(msg.id, new Set());
    setTimeout(async () => {
      const C = checks.get(msg.id) || new Set(); checks.delete(msg.id);
      await msg.edit({ components: [] }).catch(() => {});
      await g.members.fetch().catch(() => {});
      const humans = g.members.cache.filter((x) => !x.user.bot);
      const lurk = humans.filter((x) => !C.has(x.id));
      ch.send(`✅ **Activity check closed.** ${C.size} of ${humans.size} checked in. Thanks for being here 🧡`).catch(() => {});
      const mod = g.channels.cache.find((c) => /moderator|mod-only/i.test(c.name));
      if (mod) mod.send({ content: `👀 **Lurkers from the activity check (${lurk.size}):**\n${[...lurk.values()].map((x) => x.displayName).join(', ').slice(0, 1900) || 'none'}\n-# Nobody was kicked. Up to you what to do with this.`, allowedMentions: { parse: [] } }).catch(() => {});
    }, 24 * 3600e3);
  }
  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot || !/^!activitycheck\b/i.test((m.content || '').trim())) return;
    if (!(m.member.id === m.guild.ownerId || m.member.permissions.has(PermissionsBitField.Flags.ManageMessages))) return;
    activityCheck(m.guild, m.guild.channels.cache.get(GENERAL) || m.channel); m.delete().catch(() => {});
  });

  // ---------- VIDEO POLL ----------
  const polls = new Map();
  client.on('interactionCreate', async (i) => {
    if (!i.isButton() || !i.customId.startsWith('vpoll:')) return;
    const [, id, idx] = i.customId.split(':'); const P = polls.get(id);
    if (!P) return i.reply({ content: 'This poll is closed.', ephemeral: true }).catch(() => {});
    P.votes[i.user.id] = Number(idx);
    const counts = P.opts.map((_, k) => Object.values(P.votes).filter((v) => v === k).length);
    return i.reply({ content: `🗳️ Vote counted for **${P.opts[idx]}**. Current: ${P.opts.map((o, k) => `${o} (${counts[k]})`).join(' · ')}`, ephemeral: true }).catch(() => {});
  });

  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    const raw = (m.content || '').trim();
    const isStaff = m.member && (m.member.id === m.guild.ownerId || m.member.permissions.has(PermissionsBitField.Flags.ManageMessages));

    if (/^!videopoll\b/i.test(raw) && isStaff) {
      const opts = raw.replace(/^!videopoll\s*/i, '').split('|').map((x) => x.trim()).filter(Boolean).slice(0, 5);
      if (opts.length < 2) return m.reply('`!videopoll Idea one | Idea two | Idea three`').catch(() => {});
      const gen = m.guild.channels.cache.get(GENERAL) || m.channel;
      const e = new EmbedBuilder().setColor(0xef4444).setTitle('🎥 YOU PICK JESSE\'S NEXT VIDEO')
        .setDescription(`${opts.map((o, k) => `**${k + 1}.** ${o}`).join('\n')}\n\nVoting closes in **24 hours**. The winner is the next video.`);
      const msg = await gen.send({ content: '@everyone', embeds: [e], allowedMentions: { parse: ['everyone'] } }).catch(() => null); if (!msg) return;
      await msg.edit({ components: [new ActionRowBuilder().addComponents(opts.map((o, k) => new ButtonBuilder().setCustomId(`vpoll:${msg.id}:${k}`).setLabel(`${k + 1}. ${o}`.slice(0, 78)).setStyle(ButtonStyle.Primary)))] }).catch(() => {});
      polls.set(msg.id, { opts, votes: {} });
      if (gen.id !== m.channel.id) m.react('✅').catch(() => {});
      setTimeout(async () => {
        const P = polls.get(msg.id); polls.delete(msg.id); if (!P) return;
        const counts = P.opts.map((_, k) => Object.values(P.votes).filter((v) => v === k).length);
        const best = counts.indexOf(Math.max(...counts));
        await msg.edit({ components: [] }).catch(() => {});
        gen.send(`🎥 **The server has spoken!** Next video: **${P.opts[best]}** (${counts[best]} votes)\n${P.opts.map((o, k) => `${o}: ${counts[k]}`).join(' · ')}`).catch(() => {});
      }, 24 * 3600e3);
      return;
    }

    // ---------- ECONOMY RESET ONLY (no channels touched): everyone back to the $100 start ----------
    if (/^!reseteconomy\b/i.test(raw)) {
      if (m.author.id !== m.guild.ownerId) return;
      if (!/\bCONFIRM\b/.test(raw)) return m.reply('⚠️ This wipes ALL money, banks, stocks, pets, rides, jail records and stashes for everyone (XP/levels, recruit and bump stats are kept). A backup is saved first. Type `!reseteconomy CONFIRM` to do it.').catch(() => {});
      const ECON_FILES = ['econ.json', 'crime.json', 'garage.json', 'grind.json', 'lotto.json', 'kingpin.json', 'pets.json', 'jobs.json', 'psycho.json', 'tradelog.json', 'game2.json'];
      const dir = path.join(__dirname, 'backups', `econ-${new Date().toISOString().replace(/[:.]/g, '-')}`);
      try { fs.mkdirSync(dir, { recursive: true }); for (const f of ECON_FILES) { const src = path.join(__dirname, f); if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dir, f)); } }
      catch (e) { return m.reply(`Backup failed (${e.message}), so I did NOT reset anything.`).catch(() => {}); }
      for (const f of ECON_FILES) { try { fs.unlinkSync(path.join(__dirname, f)); } catch {} }
      { const mb = loadJ('moneyboard.json', {}); saveJ('moneyboard.json', { msgId: mb.msgId, msgIds: mb.msgIds }); }
      try { const { strip } = require('./psycho'); await m.guild.members.fetch().catch(() => {}); for (const mem of m.guild.members.cache.values()) { if (mem.nickname && mem.manageable && strip(mem.nickname) !== mem.nickname) { const b = strip(mem.nickname); await mem.setNickname(b === (mem.user.globalName || mem.user.username) ? null : b).catch(() => {}); } } } catch {}
      try { const jr = m.guild.roles.cache.find((x) => x.name === '🚔 County Jail'); if (jr) { await m.guild.members.fetch().catch(() => {}); for (const mem of jr.members.values()) await mem.roles.remove(jr).catch(() => {}); } } catch {}
      return m.reply(`💸 **Economy reset.** Everyone is back to the **$100** start: wallets, banks, stocks, pets, rides, jail and stashes wiped. XP and levels kept.\n-# Backup saved on the bot host in \`backups/${path.basename(dir)}\`.`).catch(() => {});
    }

    // ---------- FULL SERVER RESET ----------
    if (/^!resetserver\b/i.test(raw)) {
      if (m.author.id !== m.guild.ownerId) return;
      if (!/\bCONFIRM\b/.test(raw)) return m.reply('⚠️ This wipes EVERY text channel (pinned messages and button panels are kept). Type `!resetserver CONFIRM` to do it.').catch(() => {});
      // fresh economy: money + all game stats back to zero (XP/levels are kept)
      for (const f of ['econ.json', 'crime.json', 'garage.json', 'grind.json', 'lotto.json', 'kingpin.json', 'pets.json', 'jobs.json', 'psycho.json']) { try { fs.unlinkSync(path.join(__dirname, f)); } catch {} }
      { const b = loadJ('bumps.json', {}); saveJ('bumps.json', { sites: b.sites || {}, users: {}, week: {}, sweep: {}, remindId: b.remindId || '', reminded: b.reminded || 0 }); }
      { const r = loadJ('recruit.json', {}); saveJ('recruit.json', { pending: r.pending || {}, users: {}, week: {} }); }
      { const mb = loadJ('moneyboard.json', {}); saveJ('moneyboard.json', { msgId: mb.msgId, msgIds: mb.msgIds }); }
      try { const { strip } = require('./psycho'); await m.guild.members.fetch().catch(() => {}); for (const mem of m.guild.members.cache.values()) { if (mem.nickname && mem.manageable && strip(mem.nickname) !== mem.nickname) { const b = strip(mem.nickname); await mem.setNickname(b === (mem.user.globalName || mem.user.username) ? null : b).catch(() => {}); } } } catch {}
      try { const jr = m.guild.roles.cache.find((x) => x.name === '🚔 County Jail'); if (jr) { await m.guild.members.fetch().catch(() => {}); for (const mem of jr.members.values()) await mem.roles.remove(jr).catch(() => {}); } } catch {}
      const chans = m.guild.channels.cache.filter((c) => c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement)
        .sort((a, b) => (a.parent?.position ?? -1) - (b.parent?.position ?? -1) || a.position - b.position);
      let total = 0; const done = [];
      for (const ch of chans.values()) {
        const me = ch.permissionsFor(m.guild.members.me);
        if (!me?.has(PermissionsBitField.Flags.ViewChannel) || !me.has(PermissionsBitField.Flags.ManageMessages)) continue;
        let n = 0;
        const keepAll = SKIP_CH.test(ch.name); // rides/clips: nothing deleted, explainer just goes underneath
        for (let round = 0; round < (keepAll ? 0 : 100); round++) {
          const batch = await ch.messages.fetch({ limit: 100 }).catch(() => null); if (!batch?.size) break;
          const keepInfo = KEEP_CH.test(ch.name);
          const targets = batch.filter((x) => !x.pinned && !(x.author.id === client.user.id && x.components?.length) && !(ch.id === m.channel.id && x.id === m.id)
            && !(keepInfo && (x.author.id === client.user.id || x.author.id === m.guild.ownerId) && ((x.content || '').length >= 150 || x.embeds?.length || x.attachments?.size)));
          if (!targets.size) break;
          const fresh = targets.filter((x) => Date.now() - x.createdTimestamp < TWO_WEEKS);
          const stale = targets.filter((x) => Date.now() - x.createdTimestamp >= TWO_WEEKS);
          if (fresh.size) { const r = await ch.bulkDelete(fresh, true).catch(() => null); n += r ? r.size : 0; }
          for (const x of stale.values()) { await x.delete().then(() => n++).catch(() => {}); await sleep(1100); }
          if (fresh.size + stale.size < targets.size) break;
        }
        total += n;
        const [, title, body] = explainFor(ch);
        if (ch.id !== GENERAL) {
          const ex = new EmbedBuilder().setColor(colorFor(ch)).setTitle(title).setDescription(`${body}\n\u200b`)
            .setFooter({ text: 'Dalba Nation · type !help for every command', iconURL: m.guild.iconURL() || undefined });
          const kind = artFor(ch); const a = kind ? pic(kind) : null; if (a) ex.setImage('attachment://hype.jpg');
          const pm = await ch.send({ content: '@everyone', embeds: [ex], files: a ? [a] : [], allowedMentions: { parse: ['everyone'] } }).catch(() => null);
          if (pm) pm.pin().then(() => sleep(800)).then(() => ch.messages.fetch({ limit: 3 })).then((r) => r?.filter((x) => x.type === 6).forEach((x) => x.delete().catch(() => {}))).catch(() => {});
        }
        done.push(`${ch.name} (${n})`);
        await sleep(400);
      }
      saveJ('reset_log.json', { at: Date.now(), total, done });
      m.author.send(`🧹 Server reset done. Deleted **${total}** messages across **${done.length}** channels.`).catch(() => {});
      m.delete().catch(() => {});
      await postHype(m.guild);
      return;
    }
  });
};
module.exports.EXPLAIN = EXPLAIN;
