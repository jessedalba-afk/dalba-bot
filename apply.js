// Developer applications for The Keys: button -> form -> private review channel -> Accept/Deny.
const fs = require('fs');
const path = require('path');
const {
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder,
  TextInputBuilder, TextInputStyle, PermissionsBitField, ChannelType,
} = require('discord.js');

const STORE = path.join(__dirname, 'apps.json');
const load = () => { try { return JSON.parse(fs.readFileSync(STORE, 'utf8')); } catch { return { next: 1, apps: {} }; } };
const save = (s) => { try { fs.writeFileSync(STORE, JSON.stringify(s, null, 2)); } catch (e) { console.error('apps save', e.message); } };
const ROLE_NAME = '🛠️ Developer';
const REAPPLY_DAYS = 14;

module.exports = (client) => {
  let db = load();
  const isBoss = (mem) => mem && (mem.id === mem.guild.ownerId || mem.permissions.has(PermissionsBitField.Flags.Administrator));
  const reviewChannel = (g) => g.channels.cache.find((c) => c.isTextBased?.() && /dev-applications/i.test(c.name));
  async function devRole(g) {
    let r = g.roles.cache.find((x) => x.name === ROLE_NAME);
    if (!r) r = await g.roles.create({ name: ROLE_NAME, color: 0x3b82f6, hoist: true, reason: 'Developer team for The Keys' });
    return r;
  }

  client.on('messageCreate', async (m) => {
    if (m.author.bot || !m.guild || m.content.trim().toLowerCase() !== '!devpanel') return;
    if (!isBoss(m.member)) return;
    await devRole(m.guild).catch((e) => console.error('dev role', e.message));
    const e = new EmbedBuilder()
      .setColor(0x3b82f6)
      .setTitle('🛠️ Join the Dev Team for The Keys')
      .setDescription([
        "**The Keys** is the indie game Jesse is building, and we're putting together a small, serious dev team.",
        '',
        '**Open positions**',
        '💻 Programmer (Unreal Engine 5 · C++ / Blueprints)',
        '🎨 3D Artist / Modeler (vehicles, environments, props)',
        '🏃 Animator · 🗺️ Level Designer · 🖥️ UI/UX',
        '🔊 Sound Design / Music · 🧪 QA Tester',
        '',
        '**Requirements**',
        '• A portfolio, GitHub, ArtStation or past work we can look at',
        '• 16+ and able to commit a few hours every week',
        '• You keep unreleased work private (no leaks)',
        '• Good attitude, takes feedback, finishes what they start',
        '',
        '**How it works**',
        '1️⃣ Press **Apply** below and fill out the form (about 3 minutes)',
        '2️⃣ The bot opens a **private thread** just for you. Drop clips, screenshots and videos of your work in there',
        '3️⃣ Jesse personally reviews every application and its clips',
        '4️⃣ You get the decision in your thread + DM. Accepted devs get the 🛠️ Developer role',
        '',
        `*One application at a time. If you're not accepted you can apply again after ${REAPPLY_DAYS} days.*`,
      ].join('\n'))
      .setFooter({ text: 'Dalba Nation · The Keys Development' });
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('devapp:open').setLabel('Apply to be a Developer').setEmoji('📝').setStyle(ButtonStyle.Primary),
    );
    await m.channel.send({ embeds: [e], components: [row] });
    m.delete().catch(() => {});
  });

  client.on('interactionCreate', async (i) => {
    try {
      // open the form
      if (i.isButton() && i.customId === 'devapp:open') {
        const mine = Object.values(db.apps).filter((a) => a.userId === i.user.id);
        if (mine.some((a) => a.status === 'pending')) return i.reply({ content: '⏳ You already have an application waiting. Jesse will DM you with the decision.', ephemeral: true });
        if (i.member.roles.cache.some((r) => r.name === ROLE_NAME)) return i.reply({ content: "✅ You're already on the dev team.", ephemeral: true });
        const lastDeny = mine.filter((a) => a.status === 'denied').sort((a, b) => b.decidedAt - a.decidedAt)[0];
        if (lastDeny && Date.now() - lastDeny.decidedAt < REAPPLY_DAYS * 86400000) {
          return i.reply({ content: `You can apply again <t:${Math.floor((lastDeny.decidedAt + REAPPLY_DAYS * 86400000) / 1000)}:R>.`, ephemeral: true });
        }
        const f = (id, label, style, ph, max, req = true) => new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setPlaceholder(ph).setMaxLength(max).setRequired(req));
        const modal = new ModalBuilder().setCustomId('devapp:submit').setTitle('The Keys: Developer Application').addComponents(
          f('role', 'Which position are you applying for?', TextInputStyle.Short, 'e.g. UE5 Programmer, 3D Artist, Animator', 100),
          f('exp', 'Your experience and skills', TextInputStyle.Paragraph, 'Engines/tools you use, how long, what you have made or shipped', 1000),
          f('links', 'Portfolio links (optional)', TextInputStyle.Paragraph, 'GitHub, ArtStation, YouTube... You upload clips in your private thread next', 500, false),
          f('info', 'Age, timezone, hours per week', TextInputStyle.Short, 'e.g. 22, EST, 10 hrs/week', 100),
          f('why', 'Why do you want to work on The Keys?', TextInputStyle.Paragraph, 'What would you bring to the team?', 1000),
        );
        return i.showModal(modal);
      }

      // form submitted
      if (i.isModalSubmit() && i.customId === 'devapp:submit') {
        const get = (k) => i.fields.getTextInputValue(k);
        const id = db.next++;
        const app = { id, userId: i.user.id, tag: i.user.tag, role: get('role'), exp: get('exp'), links: get('links'), info: get('info'), why: get('why'), status: 'pending', at: Date.now() };
        db.apps[id] = app; save(db);
        const ch = reviewChannel(i.guild);
        const days = Math.floor((Date.now() - i.user.createdTimestamp) / 86400000);
        const e = new EmbedBuilder().setColor(0xf59e0b).setTitle(`📝 Developer Application #${id}`)
          .setThumbnail(i.user.displayAvatarURL())
          .addFields(
            { name: 'Applicant', value: `<@${i.user.id}> (${i.user.tag})`, inline: true },
            { name: 'Account age', value: `${days} days`, inline: true },
            { name: 'Position', value: app.role },
            { name: 'Experience & skills', value: app.exp },
            { name: 'Portfolio', value: app.links || '(none, see clips thread)' },
            { name: 'Age · timezone · hours', value: app.info },
            { name: 'Why The Keys', value: app.why },
          ).setFooter({ text: 'Status: pending' }).setTimestamp();
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`devapp:accept:${id}`).setLabel('Accept').setEmoji('✅').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId(`devapp:deny:${id}`).setLabel('Deny').setEmoji('❌').setStyle(ButtonStyle.Danger),
        );
        // private thread for clips of their work
        let thread = null;
        try {
          thread = await i.channel.threads.create({
            name: `📝 App #${id} · ${i.user.username}`.slice(0, 95),
            type: ChannelType.PrivateThread, invitable: false, autoArchiveDuration: 10080,
            reason: `Developer application #${id}`,
          });
          await thread.members.add(i.user.id);
          await thread.send({
            content: `<@${i.user.id}> thanks for applying to the dev team for **The Keys**! 🛠️\n\n**Drop clips, screenshots, videos or files of your work right here.** The more you show, the better. Only you, Jesse and the mods can see this thread.\n\nYou'll get the decision in here.`,
            allowedMentions: { users: [i.user.id] },
          });
          app.thread = thread.id; save(db);
          e.addFields({ name: '🎬 Work clips', value: `<#${thread.id}>` });
        } catch (err) { console.error('devapp thread', err.message); }
        if (ch) { const msg = await ch.send({ content: '🆕 New developer application', embeds: [e], components: [row] }); app.msg = msg.id; save(db); }
        else console.error('No #dev-applications channel');
        return i.reply({ content: `✅ **Application #${id} received!**${thread ? `\n👉 Now upload clips of your work in your private thread: <#${thread.id}>` : ''}\nJesse reviews every application personally.`, ephemeral: true });
      }

      // accept / deny
      if (i.isButton() && /^devapp:(accept|deny):\d+$/.test(i.customId)) {
        if (!isBoss(i.member)) return i.reply({ content: 'Only Jesse can decide this.', ephemeral: true });
        const [, act, id] = i.customId.split(':');
        const app = db.apps[id];
        if (!app || app.status !== 'pending') return i.reply({ content: 'Already decided.', ephemeral: true });
        app.status = act === 'accept' ? 'accepted' : 'denied'; app.decidedAt = Date.now(); app.by = i.user.id; save(db);
        const mem = await i.guild.members.fetch(app.userId).catch(() => null);
        if (act === 'accept' && mem) await mem.roles.add(await devRole(i.guild), `Dev application #${id} accepted`).catch((e) => console.error('dev role add', e.message));
        const dm = act === 'accept'
          ? `🛠️ **You're in!** Your application to join the dev team for **The Keys** was accepted. You now have the Developer role in Dalba Nation. Welcome to the team! 🧡`
          : `Thanks for applying to the dev team for **The Keys**. We're not moving forward right now, but keep building and you can apply again in ${REAPPLY_DAYS} days.`;
        let dmOk = true; await mem?.send(dm).catch(() => { dmOk = false; });
        if (app.thread) {
          const th = await i.guild.channels.fetch(app.thread).catch(() => null);
          if (th) { await th.send(`<@${app.userId}> ${dm}`).catch(() => {}); await th.setLocked(true).catch(() => {}); await th.setArchived(true).catch(() => {}); }
        }
        const e = EmbedBuilder.from(i.message.embeds[0])
          .setColor(act === 'accept' ? 0x22c55e : 0xef4444)
          .setFooter({ text: `Status: ${app.status} by ${i.user.username}${mem ? '' : ' (user left the server)'}${dmOk ? '' : ' · DM failed'}` });
        return i.update({ embeds: [e], components: [] });
      }
    } catch (e) {
      console.error('devapp', e.message);
      if (!i.replied && !i.deferred) i.reply({ content: 'Something went wrong, try again.', ephemeral: true }).catch(() => {});
    }
  });
};
