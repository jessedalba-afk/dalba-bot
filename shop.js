// Dalba Shop: people order custom work for The Keys right in Discord.
// !shoppanel posts the menu. Each order opens a private thread with Jesse,
// Jesse accepts / sends price + payment link / marks paid / delivered.
const fs = require('fs');
const path = require('path');
const {
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType,
  ModalBuilder, TextInputBuilder, TextInputStyle, PermissionsBitField,
} = require('discord.js');

const CARDS = require('./cards');
const { AttachmentBuilder } = require('discord.js');
const FILE = path.join(__dirname, 'orders.json');
const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return { next: 1, orders: {} }; } };
const save = (v) => { try { fs.writeFileSync(FILE, JSON.stringify(v, null, 2)); } catch (e) { console.error('orders save', e.message); } };
const isBoss = (mem) => mem && (mem.id === mem.guild.ownerId || mem.permissions.has(PermissionsBitField.Flags.Administrator));

const PRODUCTS = {
  item: { emoji: '🏍️', label: 'Your item in The Keys', price: '$100', color: 0xf97316,
    blurb: 'Your bike, car, chain, sign, logo or other item modeled and placed in the game. **You also get the 3D model** to use in your own games.' },
  billboard: { emoji: '🪧', label: 'Billboard / shop sign', price: '$50 – $150', color: 0x22c55e,
    blurb: 'Your business, channel or brand on a billboard or storefront in the game world. Price depends on size and spot.' },
  radio: { emoji: '📻', label: 'Song on the in-game radio', price: '$25 – $75', color: 0xa855f7,
    blurb: 'Your track on The Keys radio stations, GTA style. You must own the rights to the song.' },
  custom: { emoji: '💬', label: 'Custom request', price: 'Quote', color: 0x3b82f6,
    blurb: 'Got another idea? Promo, collab, something wild? Ask and Jesse will quote you.' },
};

function panel() {
  const e = new EmbedBuilder().setColor(0xf97316).setTitle('🛒 GET IN THE GAME')
    .setDescription([
      'Want a piece of **The Keys**? Order custom work straight from Jesse. Every order helps fund the game.',
      '',
      ...Object.values(PRODUCTS).map((p) => `${p.emoji} **${p.label}** · **${p.price}**\n${p.blurb}`),
      '',
      '**How it works**',
      '1. Tap a button below and tell us what you want',
      '2. A private chat opens with Jesse. Drop your reference pics there',
      '3. Jesse confirms the final price and sends you a payment link',
      '4. Work starts after payment. You get updates in your chat',
      '',
      '*People / faces aren\'t available yet. Only send logos, brands or music you own or have permission to use.*',
    ].join('\n'));
  const row = new ActionRowBuilder().addComponents(Object.entries(PRODUCTS).map(([k, p]) =>
    new ButtonBuilder().setCustomId(`shop:buy:${k}`).setLabel(p.label.replace('Your item in The Keys', 'Put my item in')).setEmoji(p.emoji)
      .setStyle(k === 'item' ? ButtonStyle.Success : ButtonStyle.Secondary)));
  return { embeds: [e], components: [row] };
}

function modal(kind) {
  const p = PRODUCTS[kind];
  const m = new ModalBuilder().setCustomId(`shop:form:${kind}`).setTitle(`${p.label} (${p.price})`.slice(0, 45));
  const q = {
    item: [['what', 'What is it?', 'e.g. my black 2019 R1 with yellow wheels', TextInputStyle.Short, true],
      ['details', 'Details (colors, mods, where in the game)', 'Anything that matters. You can upload pics after', TextInputStyle.Paragraph, true]],
    billboard: [['what', 'Business / channel / brand name', 'e.g. Dave\'s Garage', TextInputStyle.Short, true],
      ['details', 'What should it say or show?', 'Text, logo, vibe. Upload the logo after', TextInputStyle.Paragraph, true]],
    radio: [['what', 'Artist + song name', 'e.g. Lil Example - Night Ride', TextInputStyle.Short, true],
      ['details', 'Link to the song + confirm you own it', 'SoundCloud / Spotify / YouTube link', TextInputStyle.Paragraph, true]],
    custom: [['what', 'What do you want?', 'Short version', TextInputStyle.Short, true],
      ['details', 'Tell us more', 'The more detail the better', TextInputStyle.Paragraph, true]],
  }[kind];
  q.push(['budget', 'Budget / timeline (optional)', 'e.g. $100, need it by March', TextInputStyle.Short, false]);
  q.push(['contact', 'Other way to reach you (optional)', 'IG / email', TextInputStyle.Short, false]);
  m.addComponents(q.map(([id, label, ph, style, req]) => new ActionRowBuilder().addComponents(
    new TextInputBuilder().setCustomId(id).setLabel(label).setPlaceholder(ph).setStyle(style).setRequired(req).setMaxLength(style === TextInputStyle.Short ? 150 : 1000))));
  return m;
}

const STATUS = {
  new: '🟡 Waiting for Jesse',
  accepted: '🟢 Accepted · waiting on payment',
  paid: '💵 Paid · in progress',
  delivered: '📦 Delivered',
  declined: '⛔ Declined',
};
function staffRow(id, st) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`shop:set:${id}:accepted`).setLabel('Accept + send price').setEmoji('✅').setStyle(ButtonStyle.Success).setDisabled(st !== 'new'),
    new ButtonBuilder().setCustomId(`shop:set:${id}:paid`).setLabel('Mark paid').setEmoji('💵').setStyle(ButtonStyle.Primary).setDisabled(!['new', 'accepted'].includes(st)),
    new ButtonBuilder().setCustomId(`shop:set:${id}:delivered`).setLabel('Delivered').setEmoji('📦').setStyle(ButtonStyle.Secondary).setDisabled(st !== 'paid'),
    new ButtonBuilder().setCustomId(`shop:set:${id}:declined`).setLabel('Decline').setEmoji('⛔').setStyle(ButtonStyle.Danger).setDisabled(['delivered', 'declined'].includes(st)),
  );
}
function orderEmbed(o) {
  const p = PRODUCTS[o.kind];
  return new EmbedBuilder().setColor(p.color).setTitle(`🛒 Order #${o.id} · ${p.label}`)
    .addFields(
      { name: 'Customer', value: `<@${o.user}>`, inline: true },
      { name: 'List price', value: p.price, inline: true },
      { name: 'Status', value: STATUS[o.status] + (o.price ? `\nPrice: **${o.price}**` : ''), inline: true },
      { name: 'What', value: o.what || '-' },
      { name: 'Details', value: (o.details || '-').slice(0, 1024) },
      ...(o.budget ? [{ name: 'Budget / timeline', value: o.budget }] : []),
      ...(o.contact ? [{ name: 'Other contact', value: o.contact }] : []),
    ).setTimestamp(o.at);
}

module.exports = (client) => {
  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    const cmd = (m.content || '').trim().split(/\s+/)[0].toLowerCase();
    if (cmd === '!shoppanel' && isBoss(m.member)) {
      await m.channel.send(panel());
      return m.delete().catch(() => {});
    }
    if (cmd === '!orders' && isBoss(m.member)) {
      const d = load();
      const open = Object.values(d.orders).filter((o) => !['delivered', 'declined'].includes(o.status));
      const e = new EmbedBuilder().setColor(0xf97316).setTitle(`🛒 Open orders (${open.length})`)
        .setDescription(open.length ? open.map((o) => `**#${o.id}** ${PRODUCTS[o.kind].emoji} ${o.what.slice(0, 50)} · <@${o.user}> · ${STATUS[o.status]}${o.thread ? ` · <#${o.thread}>` : ''}`).join('\n') : 'No open orders.');
      return m.reply({ embeds: [e], allowedMentions: { parse: [] } });
    }
  });

  client.on('interactionCreate', async (i) => {
    try {
      // buy button -> form
      if (i.isButton() && i.customId.startsWith('shop:buy:')) {
        const kind = i.customId.split(':')[2];
        if (!PRODUCTS[kind]) return;
        const d = load();
        const mine = Object.values(d.orders).filter((o) => o.user === i.user.id && ['new', 'accepted'].includes(o.status));
        if (mine.length >= 3) return i.reply({ content: 'You already have 3 orders waiting. Finish those first in your order chats.', ephemeral: true });
        return i.showModal(modal(kind));
      }

      // form submit -> private thread + log
      if (i.isModalSubmit() && i.customId.startsWith('shop:form:')) {
        const kind = i.customId.split(':')[2];
        const get = (k) => { try { return i.fields.getTextInputValue(k).trim(); } catch { return ''; } };
        await i.deferReply({ ephemeral: true });
        const d = load();
        const o = { id: d.next++, kind, user: i.user.id, what: get('what'), details: get('details'), budget: get('budget'), contact: get('contact'), status: 'new', at: Date.now() };
        const t = await i.channel.threads.create({
          name: `🛒 Order #${o.id} · ${i.user.username}`.slice(0, 95), type: ChannelType.PrivateThread,
          invitable: false, autoArchiveDuration: 10080, reason: `Shop order #${o.id}`,
        });
        await t.members.add(i.user.id);
        await t.members.add(i.guild.ownerId).catch(() => {});
        o.thread = t.id;
        d.orders[o.id] = o; save(d);
        await t.send({
          content: `<@${i.user.id}> thanks for the order! 🔥 Drop your **reference pics / logo / files** right here.\n<@${i.guild.ownerId}> new order.\n\nJesse will confirm the final price and send you a payment link here. Nothing is charged until then.`,
          embeds: [orderEmbed(o)], components: [staffRow(o.id, o.status)],
          allowedMentions: { users: [...new Set([i.user.id, i.guild.ownerId])] },
        });
        client.modlog?.(i.guild, 0xf97316, `🛒 New order #${o.id}`, [['Customer', `<@${i.user.id}>`, true], ['Type', PRODUCTS[kind].label, true], ['Chat', `<#${t.id}>`, true], ['What', o.what.slice(0, 200), false]]);
        return i.editReply(`✅ Order **#${o.id}** sent! Your private chat with Jesse: <#${t.id}>. Upload your pics there.`);
      }

      // Jesse's status buttons
      if (i.isButton() && i.customId.startsWith('shop:set:')) {
        if (!isBoss(i.member)) return i.reply({ content: 'Only Jesse can update orders.', ephemeral: true });
        const [, , id, st] = i.customId.split(':');
        const d = load(); const o = d.orders[id];
        if (!o) return i.reply({ content: 'Order not found.', ephemeral: true });
        if (st === 'accepted') {
          // ask for price + payment link
          const m = new ModalBuilder().setCustomId(`shop:accept:${id}`).setTitle(`Accept order #${id}`);
          m.addComponents(
            new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('price').setLabel('Final price').setPlaceholder('$100').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(30)),
            new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('link').setLabel('Payment link (PayPal / Cash App / Stripe…)').setPlaceholder('https://…').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(300)),
            new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('note').setLabel('Note to the customer (optional)').setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(800)),
          );
          return i.showModal(m);
        }
        o.status = st; save(d);
        await i.update({ embeds: [orderEmbed(o)], components: [staffRow(o.id, o.status)] });
        const msg = {
          paid: `💵 Payment received for order **#${o.id}**. Thank you! Work is starting, updates will land here.`,
          delivered: `📦 Order **#${o.id}** is delivered! Thanks for supporting The Keys. 🔑`,
          declined: `Sorry, Jesse can't take order **#${o.id}**. Nothing was charged.`,
        }[st];
        if (msg) await i.channel.send({ content: `<@${o.user}> ${msg}`, allowedMentions: { users: [o.user] } });
        client.modlog?.(i.guild, 0xf97316, `🛒 Order #${o.id}: ${STATUS[st]}`, [['Customer', `<@${o.user}>`, true]]);
        if (st === 'delivered') {
          // NOW IN THE KEYS showcase: uses the latest picture Jesse posted in the order chat (if any)
          try {
            const msgs = await i.channel.messages.fetch({ limit: 50 });
            const pic = msgs.filter((x) => x.author.id === i.guild.ownerId).map((x) => [...x.attachments.values()].find((a) => /image\//.test(a.contentType || '') || /\.(png|jpe?g|webp)$/i.test(a.name || ''))).find(Boolean);
            const cust = await i.guild.members.fetch(o.user).catch(() => null);
            const user = cust?.user || await client.users.fetch(o.user);
            const png = await CARDS.showcaseCard(user, cust?.displayName || user.username, o.what, PRODUCTS[o.kind].label, pic?.url);
            const shopCh = i.channel.parent;
            if (png && shopCh) await shopCh.send({ content: `🔑 **NOW IN THE KEYS!** ${PRODUCTS[o.kind].emoji} Order #${o.id} by <@${o.user}> is in the game. Want yours in? Tap a button above 👆`, files: [new AttachmentBuilder(png, { name: 'now-in-the-keys.png' })], allowedMentions: { users: [o.user] } });
          } catch (e) { console.error('showcase', e.message); }
        }
        if (['delivered', 'declined'].includes(st)) await i.channel.setLocked(true).then(() => i.channel.setArchived(true)).catch(() => {});
        return;
      }

      if (i.isModalSubmit() && i.customId.startsWith('shop:accept:')) {
        if (!isBoss(i.member)) return i.reply({ content: 'Only Jesse can update orders.', ephemeral: true });
        const id = i.customId.split(':')[2];
        const d = load(); const o = d.orders[id];
        if (!o) return i.reply({ content: 'Order not found.', ephemeral: true });
        o.status = 'accepted'; o.price = i.fields.getTextInputValue('price').trim(); save(d);
        const link = i.fields.getTextInputValue('link').trim();
        const note = i.fields.getTextInputValue('note').trim();
        await i.reply({
          content: [`<@${o.user}> ✅ Jesse accepted order **#${o.id}**!`, `**Price: ${o.price}**`, link ? `Pay here: ${link}` : 'Jesse will drop the payment link here.', note ? `\n${note}` : '', '\nPost a screenshot here once you\'ve paid.'].join('\n'),
          allowedMentions: { users: [o.user] },
        });
        const starter = (await i.channel.messages.fetch({ limit: 50 })).find((x) => x.author.id === client.user.id && x.embeds[0]?.title?.startsWith(`🛒 Order #${o.id}`));
        if (starter) await starter.edit({ embeds: [orderEmbed(o)], components: [staffRow(o.id, o.status)] });
        client.modlog?.(i.guild, 0xf97316, `🛒 Order #${o.id} accepted`, [['Customer', `<@${o.user}>`, true], ['Price', o.price, true]]);
      }
    } catch (e) {
      console.error('shop', e.message);
      if (i.isRepliable() && i.deferred) i.editReply('Something went wrong, try again or open a ticket.').catch(() => {});
      else if (i.isRepliable() && !i.replied) i.reply({ content: 'Something went wrong, try again or open a ticket.', ephemeral: true }).catch(() => {});
    }
  });
};
