// Mod log: posts deletes, edits, joins/leaves, mutes, holds, bans, role changes and AutoMod hits
// to the private #mod-log channel. Also: !help and !lockpings.
const { EmbedBuilder, PermissionsBitField } = require('discord.js');

const SKIP_CHANNELS = new Set(['1581326616745877515']); // moderator-only
const cut = (s, n = 1000) => (s && s.length > n ? s.slice(0, n) + '…' : s || '*(no text)*');

module.exports = (client) => {
  function logChannel(guild) {
    return guild?.channels.cache.find((c) => c.isTextBased?.() && /mod-log/i.test(c.name));
  }
  async function log(guild, color, title, fields = [], desc) {
    try {
      const ch = logChannel(guild);
      if (!ch) return;
      const e = new EmbedBuilder().setColor(color).setTitle(title).setTimestamp();
      if (desc) e.setDescription(cut(desc, 3500));
      if (fields.length) e.addFields(fields.map((f) => ({ name: f[0], value: cut(String(f[1])), inline: !!f[2] })));
      await ch.send({ embeds: [e], allowedMentions: { parse: [] }, _keepCard: true });
    } catch (err) { console.error('modlog', err.message); }
  }
  client.modlog = log;
  const who = (u) => (u ? `<@${u.id}> (${u.tag || u.username})` : 'unknown');
  const skip = (ch) => !ch || SKIP_CHANNELS.has(ch.id) || /mod-log/i.test(ch.name || '');

  client.on('messageDelete', (m) => {
    if (!m.guild || m.author?.bot || skip(m.channel) || m.author?.id === m.guild.ownerId) return;
    if (/^!(devpanel|rolepanel|ticketpanel)\b/i.test(m.content || '')) return;
    const files = [...(m.attachments?.values() || [])].map((a) => a.url).join('\n');
    log(m.guild, 0xef4444, '🗑️ Message deleted', [
      ['User', who(m.author), true], ['Channel', `<#${m.channel.id}>`, true],
      ...(files ? [['Attachments', files]] : []),
    ], m.partial ? '*(old message, text not saved)*' : m.content);
  });

  client.on('messageDeleteBulk', (msgs, ch) => {
    if (skip(ch)) return;
    log(ch.guild, 0xef4444, `🧹 ${msgs.size} messages cleared`, [['Channel', `<#${ch.id}>`, true]]);
  });

  client.on('messageUpdate', (a, b) => {
    if (!b.guild || b.author?.bot || skip(b.channel) || a.partial || a.content === b.content || b.author?.id === b.guild.ownerId) return;
    log(b.guild, 0xf59e0b, '✏️ Message edited', [
      ['User', who(b.author), true], ['Channel', `<#${b.channel.id}>`, true],
      ['Before', a.content], ['After', b.content], ['Jump', b.url],
    ]);
  });

  client.on('guildMemberAdd', (mem) => {
    const days = Math.floor((Date.now() - mem.user.createdTimestamp) / 86400000);
    log(mem.guild, 0x22c55e, '📥 Member joined', [
      ['User', who(mem.user), true], ['Account age', `${days} day${days === 1 ? '' : 's'}${days < 7 ? ' ⚠️ new account' : ''}`, true],
      ['Members now', mem.guild.memberCount, true],
    ]);
  });

  client.on('guildMemberRemove', (mem) => {
    log(mem.guild, 0x6b7280, '📤 Member left', [
      ['User', who(mem.user), true],
      ['Roles', mem.roles?.cache?.filter((r) => r.name !== '@everyone').map((r) => r.name).join(', ') || 'none', true],
    ]);
  });

  client.on('guildMemberUpdate', (a, b) => {
    if (b.id === b.guild.ownerId) return;
    const before = a.communicationDisabledUntilTimestamp || 0;
    const after = b.communicationDisabledUntilTimestamp || 0;
    if (after !== before) {
      if (after > Date.now()) log(b.guild, 0xf97316, '🔇 Member muted', [['User', who(b.user), true], ['Until', `<t:${Math.floor(after / 1000)}:f> (<t:${Math.floor(after / 1000)}:R>)`, true]]);
      else if (before > Date.now()) log(b.guild, 0x22c55e, '🔊 Member unmuted', [['User', who(b.user), true]]);
    }
    if (a.partial) return;
    const added = b.roles.cache.filter((r) => !a.roles.cache.has(r.id));
    const removed = a.roles.cache.filter((r) => !b.roles.cache.has(r.id));
    if (added.size || removed.size) {
      log(b.guild, 0x3b82f6, '🎭 Roles changed', [
        ['User', who(b.user), true],
        ...(added.size ? [['Added', added.map((r) => r.name).join(', '), true]] : []),
        ...(removed.size ? [['Removed', removed.map((r) => r.name).join(', '), true]] : []),
      ]);
    }
    if (a.nickname !== b.nickname) log(b.guild, 0x8b5cf6, '🏷️ Nickname changed', [['User', who(b.user), true], ['Before', a.nickname || '(none)', true], ['After', b.nickname || '(none)', true]]);
  });

  client.on('guildBanAdd', (ban) => log(ban.guild, 0x991b1b, '🔨 Member banned', [['User', who(ban.user), true], ['Reason', ban.reason || 'none', true]]));
  client.on('guildBanRemove', (ban) => log(ban.guild, 0x22c55e, '♻️ Ban removed', [['User', who(ban.user), true]]));

  client.on('autoModerationActionExecution', (ex) => {
    if (ex.userId === ex.guild.ownerId) return;
    if (ex.action.type !== 1) return;
    log(ex.guild, 0xdc2626, '🛡️ AutoMod blocked a message', [
      ['User', `<@${ex.userId}>`, true], ['Channel', ex.channelId ? `<#${ex.channelId}>` : '?', true],
      ['Caught', ex.matchedKeyword || ex.matchedContent || '?', true], ['Message', ex.content || '(hidden)'],
    ]);
  });

  client.on('messageCreate', async (m) => {
    if (m.author.bot || !m.guild) return;
    const cmd = m.content.trim().split(/\s+/)[0].toLowerCase();

    // !help = everything a regular member can do. Mod and Jesse commands live in !modhelp (index.js).
    if (cmd === '!help' || cmd === '!commands') {
      const e = new EmbedBuilder().setColor(0xf97316).setTitle('🏍️ Dalba Nation · how to play')
        .setDescription('Everyone starts with **$100** Dalba Bucks (fake money). Get rich, climb the leaderboard, don\'t get robbed.')
        .addFields(
          { name: '🚀 Start here', value: '`!daily` free cash every day · `!bal` your money · `!bank deposit all` keeps it safe from robbers · `!rich` who\'s on top · `!id` your Florida Man license' },
          { name: '💵 Make money', value: '`!fish` · `!dig` · `!scrap` · `!metaldetect` · `!dumpster` · `!panhandle` quick cash any time (loot goes to `!stash`, sell it with `!pawn`)\n`!mysterybox` $500 storage unit, once a week (usually a disaster) · `!daily` streaks pay more every day\n`!work` random Florida job: 8-hour shift, pays when it ends, no casino or robbing while you\'re on the clock (`!shift` to check)\n`!heist` start a random heist, from a gas station to the gold vault (big ones are rare, `!heist list` for odds) · `!give @user 50` send money' },
          { name: '📈 Stocks & crypto (live prices)', value: '`!buy TSLA 50` buy · `!sell TSLA` sell · `!sell all` sell every stock\n`!buy TSLA short 50` bet it goes DOWN · `!sell short TSLA` close it · `!sell short all` close every short\n`!portfolio` what you hold · `!price BTC` · `!traders` best traders · `!tradehistory`\nOr just type `$TSLA` or `$BTC` for a chart' },
          { name: '🎰 Casino (50/50 odds)', value: 'In the casino channel: say **deal me in 50**, then **hit me** / **stay** / **double** · `!slots 50` · `!roulette 50 red` · `!bjstats`\nAnywhere: `!duel @user 50` · `!race @user 50` · `!lotto buy 1` (drawn Sunday) · `!gamble` lists it all' },
          { name: '🔫 Crime & jail', value: '`!rob @user` take what\'s in their wallet · `!rob @everyone` 20% chance to hit everyone, fail = 3.5 days locked up · `!rob slots` / `!rob bj` / `!rob roulette` half your losses there back (casino ban: blackjack 24h, slots & roulette 48h) · `!history` your money history · `!hit @user` hire a hitman on someone\'s bank · `!rob bank` crew cracks the richest player\'s vault (fail and you\'re humiliated + jailed) · `!bounty @user 50` · `!bounties` · `!snitch @user` · `!stars` your wanted level · `!bodyguard`\nIn jail: `!bail` · `!escape` · `!bribe 300` · `!lawyer` · `!shank`' },
          { name: '🐾 Pets & rides', value: '`!pets` shows your pets and collects what they stole · `!pets shop` 8 pets + 3 exotics with special powers · `!pets buy raccoon` · `!pets bail`\n`!garage` · `!buyride` · `!ride`' },
          { name: '⭐ Levels & fun', value: 'Chatting earns XP and unlocks roles · `!rank` your card · `!top` leaderboard · `!card` change your card scene\n`!birthday 7/14` · `!floridaman 07/04` · `!psycho` your mental state · daily **Real or Fake** headline in general at 3pm' },
          { name: '🤝 Bring friends', value: '`!recruit` get paid for every friend you invite who stays 24h · `!invites` · `!recruits`' },
          { name: '🔑 The Keys (Jesse\'s game)', value: '`!suggest your idea` and the server votes on it · `!topideas` · want your stuff in the game? check #get-in-the-game' },
          { name: '🎭 Server', value: 'Pick roles in #pick-your-roles · open a ticket in #support · new videos post in #new-videos' },
        )
        .setFooter({ text: 'Stay active: people who never chat or play get cleared out.' });
      return m.reply({ embeds: [e], allowedMentions: { repliedUser: false } }).catch(() => {});
    }

    // !lockpings: only Admin + Moderator can tag @everyone/@here/roles (Jesse only)
    if (cmd === '!lockpings') {
      if (m.author.id !== m.guild.ownerId && !m.member.permissions.has('Administrator')) return;
      const ME = PermissionsBitField.Flags.MentionEveryone;
      const myTop = m.guild.members.me.roles.highest.position;
      const done = []; const fail = [];
      for (const r of m.guild.roles.cache.values()) {
        if (/^(admin|moderator)$/i.test(r.name) || r.managed) continue;
        const needs = r.permissions.has(ME) || r.mentionable;
        if (!needs) continue;
        if (r.position >= myTop) { fail.push(r.name); continue; }
        try {
          await r.edit({ permissions: r.permissions.remove(ME), mentionable: false }, 'Only Jesse + mods can ping roles/everyone');
          done.push(r.name);
        } catch (e) { fail.push(`${r.name} (${e.message})`); }
      }
      return m.reply(`✅ Locked pings on: ${done.join(', ') || 'nothing needed'}${fail.length ? `\n⚠️ Couldn't change: ${fail.join(', ')}` : ''}`).catch(() => {});
    }
  });
};
