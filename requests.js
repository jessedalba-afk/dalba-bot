// #server-requests: button -> form -> tracked request card with staff Approve / Decline / Done
const fs = require('fs');
const path = require('path');
const {
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle,
  StringSelectMenuBuilder, PermissionsBitField,
} = require('discord.js');

const FILE = path.join(__dirname, 'requests.json');
const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return { next: 1, items: {} }; } };
const save = (d) => { try { fs.writeFileSync(FILE, JSON.stringify(d)); } catch (e) { console.error('requests save', e.message); } };
const isStaff = (mem) => mem && (mem.id === mem.guild.ownerId || mem.permissions.has(PermissionsBitField.Flags.ManageMessages) || mem.permissions.has(PermissionsBitField.Flags.Administrator));
const findCh = (g) => g.channels.cache.find((c) => c.isTextBased?.() && /server-requests/i.test(c.name));
const queueCh = (g) => g.channels.cache.find((c) => c.isTextBased?.() && /request-queue/i.test(c.name)) || g.channels.cache.find((c) => c.isTextBased?.() && /moderator-only/i.test(c.name));

const TYPES = {
  feature: '🧩 New feature or bot command',
  channel: '📁 New channel or category',
  role: '🏷️ Role request or change',
  event: '🎉 Event or giveaway idea',
  fix: '🛠️ Something is broken',
  other: '💬 Other',
};
const STATUS = {
  open: { label: '🟡 Under review', color: 0xeab308 },
  approved: { label: '🟢 Approved', color: 0x22c55e },
  declined: { label: '🔴 Declined', color: 0xef4444 },
  done: { label: '✅ Completed', color: 0x3b82f6 },
};

function panel() {
  const e = new EmbedBuilder().setColor(0x1f2937).setTitle('📮 Server Requests')
    .setDescription([
      'Want something added or changed in **Dalba Nation**? Submit it here and the staff team will review it.',
      '',
      '**What you can request**',
      Object.values(TYPES).map((t) => `• ${t}`).join('\n'),
      '',
      '**How it works**',
      '1. Click **Submit a request** and fill out the short form',
      '2. It goes privately to the staff team with a tracking number',
      '3. Staff mark it 🟢 Approved, 🔴 Declined, or ✅ Completed',
      '4. You get a DM with the decision',
      '',
      '-# One request per idea, please. Game ideas for The Keys go in #game-ideas with `!suggest`.',
    ].join('\n'));
  const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('sreq:new').setLabel('Submit a request').setEmoji('📮').setStyle(ButtonStyle.Primary));
  return { embeds: [e], components: [row] };
}
function card(r) {
  const s = STATUS[r.status];
  const e = new EmbedBuilder().setColor(s.color).setTitle(`Request #${r.id} · ${r.title}`)
    .addFields(
      { name: 'Type', value: TYPES[r.type] || TYPES.other, inline: true },
      { name: 'Status', value: s.label, inline: true },
      { name: 'Submitted by', value: `<@${r.user}>`, inline: true },
      { name: 'Details', value: r.details.slice(0, 1024) },
    ).setTimestamp(r.at);
  if (r.why) e.addFields({ name: 'Why it would help', value: r.why.slice(0, 1024) });
  if (r.note) e.addFields({ name: `Staff note${r.by ? ` (from ${r.byName})` : ''}`, value: r.note.slice(0, 1024) });
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`sreq:approved:${r.id}`).setLabel('Approve').setStyle(ButtonStyle.Success).setDisabled(r.status === 'approved' || r.status === 'done'),
    new ButtonBuilder().setCustomId(`sreq:declined:${r.id}`).setLabel('Decline').setStyle(ButtonStyle.Danger).setDisabled(r.status === 'declined' || r.status === 'done'),
    new ButtonBuilder().setCustomId(`sreq:done:${r.id}`).setLabel('Mark done').setStyle(ButtonStyle.Secondary).setDisabled(r.status === 'done'),
  );
  return { embeds: [e], components: [row], allowedMentions: { parse: [] } };
}

module.exports = (client) => {
  const GUIDE = [
    ['🚀 Getting Started', 0xf97316, [
      '`!help` · every command in one place',
      '`!rank` · your player card and level · `!card` change its scene',
      '`!id` · your Florida Man driver license',
      '`!birthday 07/04` · birthday shoutout + role on your day',
      '`!floridaman 07/04` · your Florida Man headline',
      'Just chatting earns XP: **Rider** at 5, **Road Captain** at 15, **Legend** at 30',
    ]],
    ['💵 Money', 0x22c55e, [
      '`!daily` · free cash every day',
      '`!work` · get a random Florida job. **8-hour shift, $50–$1,000, no quitting.** You\'re locked out of everything until it ends',
      '`!shift` · check your shift · `!bal` · your wallet · `!bank deposit 500` · keep money safe from robbers · `!buy TSLA 500` · `!sell TSLA all` · `!short TSLA 500` · `!cover TSLA all` · `!portfolio` · paper trading with real prices · `!rich` · leaderboard',
      '`!give @user 500` · send money · `!shop` / `!buy` · roles and VIP casino parties',
    ]],
    ['🎰 Casino', 0xa855f7, [
      'Type **deal me in 100**, then **hit me**, **stay** or **double**. 50/50 table, every tie goes to you',
      '`!gamble` · every gambling game · `!bjstats` · your record · `!slots 100` · `!heist` with a crew',
      '`!rob bj` · steal back half your blackjack losses (banned 24h)',
      '`!lotto buy 5` · drawing every Sunday at 12:30pm',
    ]],
    ['🔫 Crime', 0xef4444, [
      '`!rob @user` · steal their cash, earn wanted ⭐ · get caught and you go to jail (1h minimum). Sometimes the cops chase you: pick the right escape route',
      '🧠 `!psycho` · your Mental State: 😇 Saint → 🙂 → 😬 → 🤪 → 🌴 Florida Man → 🔪 Psychopath → 👹 UNREDEEMABLE (shows next to your name)',
      '`!stars` · your heat · `!bounty @user 500` · `!bounties` · `!snitch @user`',
      '`!shank @user` · `!stash` / `!pawn` · sell loot · `!bodyguard` · 24h protection',
    ]],
    ['🚔 Jail', 0xf59e0b, [
      '`!bail` or `!bail @friend` · `!escape` · `!bribe 300` · `!lawyer` · `!shank`',
      '⚖️ **Jury trials:** every time someone gets booked, chat votes Guilty (+30 min) or Innocent (half off)',
    ]],
    ['🎲 Fun', 0x3b82f6, [
      '`!duel @user 500` · winner takes the pot',
      '`!race @user 500` · street race for cash, or `!race @user` for pride (winner can take your stuff or call the cops) · `!garage` 20 rides · `!buyride hp4`',
      '`!fish` · `!dumpster` · `!panhandle` · quick cash and junk for your stash, then `!pawn` it',
      '`!pets` · buy raccoons, peacocks or pelicans that steal for you, then `!pets` collects from all of them',
      '**REAL or FAKE** Florida Man headline every day at 3pm in general',
      '**Kingpin of the Week** every Sunday: richest, most wanted, most jailed',
    ]],
    ['📮 Community', 0x64748b, [
      '🤝 `!recruit` · invite friends with YOUR link: **$200** each when they stay 24h, rank-up bonuses up to $10,000, top recruiter wins $2,000 every Sunday',
      '🚀 **/bump** pays **$200** per site (DISBOARD, DH Bump, Discadia). Bump all 3 within 5 min and it pays **$750 total** · `!bumpall` checklist · `!bumps` leaderboard',
      '`!suggest your idea` · game ideas for The Keys (top ones go to Jesse every Sunday)',
      'Server requests · use the button in the server requests channel',
      'Want your stuff in The Keys? Check the get-in-the-game channel',
    ]],
  ];
  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    if ((m.content || '').trim().toLowerCase() === '!commandsguide' && isStaff(m.member)) {
      const head = new EmbedBuilder().setColor(0x111827).setTitle('📖 Dalba Nation Commands').setDescription('Everything you need to know. Type any command in chat. Casino games work in the casino channel.');
      const embeds = [head, ...GUIDE.map(([t, col, lines]) => new EmbedBuilder().setColor(col).setTitle(t).setDescription(lines.map((l) => `• ${l}`).join('\n')))];
      await m.channel.send({ embeds: embeds.slice(0, 10) }).catch(() => {});
      return m.delete().catch(() => {});
    }
    if ((m.content || '').trim().toLowerCase() === '!requestpanel' && isStaff(m.member)) {
      const ch = findCh(m.guild) || m.channel;
      await ch.send(panel()).catch(() => {});
      return m.delete().catch(() => {});
    }
  });

  client.on('interactionCreate', async (i) => {
    try {
      if (i.isButton() && i.customId === 'sreq:new') {
        const menu = new StringSelectMenuBuilder().setCustomId('sreq:type').setPlaceholder('What kind of request is this?')
          .addOptions(Object.entries(TYPES).map(([v, l]) => ({ label: l.replace(/^\S+\s/, ''), value: v, emoji: l.split(' ')[0] })));
        return i.reply({ content: 'Pick a category:', components: [new ActionRowBuilder().addComponents(menu)], ephemeral: true });
      }
      if (i.isStringSelectMenu() && i.customId === 'sreq:type') {
        const type = i.values[0];
        const modal = new ModalBuilder().setCustomId(`sreq:form:${type}`).setTitle('Server Request').addComponents(
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('title').setLabel('Short title').setStyle(TextInputStyle.Short).setMaxLength(80).setRequired(true).setPlaceholder('e.g. Add a #car-builds channel')),
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('details').setLabel('What exactly do you want?').setStyle(TextInputStyle.Paragraph).setMaxLength(1000).setRequired(true)),
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('why').setLabel('Why would it help the server? (optional)').setStyle(TextInputStyle.Paragraph).setMaxLength(500).setRequired(false)),
        );
        return i.showModal(modal);
      }
      if (i.isModalSubmit() && i.customId.startsWith('sreq:form:')) {
        const type = i.customId.split(':')[2];
        const d = load(); const id = d.next++;
        const r = { id, type, title: i.fields.getTextInputValue('title').trim(), details: i.fields.getTextInputValue('details').trim(), why: (i.fields.getTextInputValue('why') || '').trim(), user: i.user.id, at: Date.now(), status: 'open' };
        const ch = queueCh(i.guild);
        const msg = ch ? await ch.send(card(r)).catch(() => null) : null;
        if (!msg) return i.reply({ content: 'Couldn\'t send your request. Tell a mod.', ephemeral: true });
        r.msg = msg.id; r.ch = ch.id; d.items[id] = r; save(d);
        return i.reply({ content: `✅ Request **#${id}** sent to the staff team. You'll get a DM when they decide.`, ephemeral: true });
      }
      if (i.isButton() && /^sreq:(approved|declined|done):\d+$/.test(i.customId)) {
        if (!isStaff(i.member)) return i.reply({ content: 'Only staff can update requests.', ephemeral: true });
        const [, status, id] = i.customId.split(':');
        const modal = new ModalBuilder().setCustomId(`sreq:note:${status}:${id}`).setTitle(`${STATUS[status].label.replace(/^\S+\s/, '')}: request #${id}`).addComponents(
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('note').setLabel('Note to the member (optional)').setStyle(TextInputStyle.Paragraph).setMaxLength(500).setRequired(false)),
        );
        return i.showModal(modal);
      }
      if (i.isModalSubmit() && i.customId.startsWith('sreq:note:')) {
        const [, , status, id] = i.customId.split(':');
        const d = load(); const r = d.items[id]; if (!r) return i.reply({ content: 'Request not found.', ephemeral: true });
        r.status = status; r.note = (i.fields.getTextInputValue('note') || '').trim() || r.note; r.by = i.user.id; r.byName = i.member.displayName; save(d);
        await i.update(card(r)).catch(async () => { const ch = await client.channels.fetch(r.ch).catch(() => null); const msg = ch && await ch.messages.fetch(r.msg).catch(() => null); if (msg) await msg.edit(card(r)).catch(() => {}); await i.reply({ content: 'Updated.', ephemeral: true }).catch(() => {}); });
        const u = await client.users.fetch(r.user).catch(() => null);
        if (u) u.send(`📮 Your Dalba Nation request **#${r.id} · ${r.title}** is now **${STATUS[status].label}**.${r.note ? `\n> ${r.note}` : ''}`).catch(() => {});
      }
    } catch (e) { console.error('requests', e.message); }
  });
};
