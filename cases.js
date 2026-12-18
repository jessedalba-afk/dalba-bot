// Bannable-offense "holds": mute until Jesse decides. Bots never ban on their own.
//  - AutoMod "Hate Speech" filter trigger  -> automatic hold
//  - !hold @user <reason>  (mods)          -> manual hold for something bannable
// A hold = 28-day timeout (Discord max). Jesse gets a DM with the exact reason + Release / Ban buttons.
const fs = require('fs');
const path = require('path');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionsBitField } = require('discord.js');
const FILE = path.join(__dirname, 'cases.json');
let cases = []; try { cases = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(cases, null, 1)); } catch (e) { console.error('cases save', e.message); } };
const HOLD_MS = 28 * 24 * 60 * 60 * 1000;
const isBoss = (member, guild) => member && (member.id === guild.ownerId || member.permissions.has(PermissionsBitField.Flags.Administrator));
const recent = new Map(); // dedupe automod events per user

async function openCase(guild, member, { reason, by, evidence, channelId }) {
  const id = cases.length + 1;
  const c = { id, guildId: guild.id, userId: member.id, tag: member.user.tag, reason, by, evidence: (evidence || '').slice(0, 900), channelId, at: Date.now(), status: 'held' };
  cases.push(c); save();
  try { await member.timeout(HOLD_MS, `Case #${id}: ${reason}`.slice(0, 500)); }
  catch (e) { c.status = 'hold-failed'; save(); console.error('hold timeout failed', e.message); }
  const prior = cases.filter((x) => x.guildId === guild.id && x.userId === member.id && x.id !== id).length;
  const embed = new EmbedBuilder()
    .setTitle(`🚨 Case #${id}: ${member.user.tag} is on hold`)
    .setColor(0xef4444)
    .setThumbnail(member.user.displayAvatarURL())
    .addFields(
      { name: 'User', value: `<@${member.id}> (${member.id})`, inline: false },
      { name: 'Exact reason', value: reason.slice(0, 1000), inline: false },
      { name: 'Flagged by', value: by, inline: true },
      { name: 'Where', value: channelId ? `<#${channelId}>` : 'n/a', inline: true },
      { name: 'Previous cases', value: String(prior), inline: true },
    )
    .setFooter({ text: c.status === 'held' ? 'Muted until you decide. Nobody else can release or ban.' : '⚠️ Could not mute them (role above the bot?)' })
    .setTimestamp();
  if (evidence) embed.addFields({ name: 'Message', value: '```' + evidence.replace(/`/g, "'").slice(0, 900) + '```' });
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`case:release:${id}`).setLabel('Release (unmute)').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`case:ban:${id}`).setLabel('Ban').setStyle(ButtonStyle.Danger),
  );
  try { const owner = await guild.fetchOwner(); await owner.send({ embeds: [embed], components: [row] }); }
  catch (e) { console.error('DM to owner failed', e.message); }
  return c;
}

module.exports = (client) => {
  // Jesse: AutoMod should only block the message, never time anyone out. Strip timeout actions from every rule on startup.
  client.once('ready', async () => {
    for (const g of client.guilds.cache.values()) {
      const rules = await g.autoModerationRules.fetch().catch(() => null); if (!rules) continue;
      for (const r of rules.values()) { // Jesse: allow "cunt" through Discord's commonly-flagged-words preset
        if (r.triggerType === 4) {
          const allow = [...new Set([...(r.triggerMetadata?.allowList || []), 'cunt', 'cunts', 'cunty'])];
          if (allow.length !== (r.triggerMetadata?.allowList || []).length) await r.edit({ triggerMetadata: { presets: r.triggerMetadata.presets, allowList: allow } }, 'Jesse: allow cunt').then(() => console.log('AutoMod allow list updated on', r.name)).catch((e) => console.error('automod allow', r.name, e.message));
        }
      }
      for (const r of rules.values()) {
        if (!r.actions.some((a) => a.type === 3)) continue;
        const keep = r.actions.filter((a) => a.type !== 3).map((a) => ({ type: a.type, metadata: a.type === 2 ? { channel: a.metadata.channelId } : a.type === 1 ? { customMessage: a.metadata.customMessage ?? undefined } : {} }));
        await r.setActions(keep.length ? keep : [{ type: 1 }], 'Jesse: block only, no timeouts').then(() => console.log('AutoMod timeout removed from', r.name)).catch((e) => console.error('automod edit', r.name, e.message));
      }
    }
  });
  // Automatic holds from the AutoMod hate-speech filter
  client.on('autoModerationActionExecution', async (ex) => {
    try {
      return; // Jesse: no automatic mutes/holds. AutoMod only blocks the message.
      if (ex.action.type !== 1) return; // only react once (on the "block message" action)
      const rule = ex.autoModerationRule || (await ex.guild.autoModerationRules.fetch(ex.ruleId).catch(() => null));
      if (!rule || !/hate/i.test(rule.name)) return;
      const key = ex.guild.id + ':' + ex.userId;
      if (Date.now() - (recent.get(key) || 0) < 15000) return;
      recent.set(key, Date.now());
      const member = await ex.guild.members.fetch(ex.userId).catch(() => null);
      if (!member || member.user.bot || isBoss(member, ex.guild)) return;
      await openCase(ex.guild, member, {
        reason: `AutoMod "${rule.name}" caught: "${ex.matchedKeyword || ex.matchedContent || 'blocked term'}"`,
        by: 'AutoMod (automatic)',
        evidence: ex.content,
        channelId: ex.channelId,
      });
    } catch (e) { console.error('automod hold', e.message); }
  });

  // Manual holds by mods: !hold @user reason
  client.on('messageCreate', async (m) => {
    if (m.author.bot || !m.guild) return;
    if (!/^!hold\b/i.test(m.content)) return;
    if (!m.member.permissions.has(PermissionsBitField.Flags.ModerateMembers)) return m.reply('Mods only.');
    const target = m.mentions.members.first();
    const reason = m.content.replace(/^!hold\s*/i, '').replace(/<@!?\d+>/g, '').trim();
    if (!target || !reason) return m.reply('Usage: `!hold @user exact reason`. This is for bannable stuff only; it mutes them until Jesse decides.');
    if (isBoss(target, m.guild)) return m.reply("Can't hold an admin.");
    const c = await openCase(m.guild, target, { reason, by: `${m.author.tag} (mod)`, channelId: m.channel.id });
    return m.reply(`🚨 **${target.user.tag}** is on hold (Case #${c.id}). Muted until Jesse decides.`);
  });

  // Release / Ban buttons (Jesse only)
  client.on('interactionCreate', async (i) => {
    if (!i.isButton() || !i.customId.startsWith('case:')) return;
    const [, action, idStr] = i.customId.split(':');
    const c = cases.find((x) => x.id === Number(idStr));
    if (!c) return i.reply({ content: 'Case not found.', ephemeral: true });
    const guild = client.guilds.cache.get(c.guildId);
    if (!guild) return i.reply({ content: 'Server not found.', ephemeral: true });
    const clicker = await guild.members.fetch(i.user.id).catch(() => null);
    if (!isBoss(clicker, guild)) return i.reply({ content: 'Only Jesse can decide this.', ephemeral: true });
    if (c.status !== 'held' && c.status !== 'hold-failed') return i.reply({ content: `Already handled: ${c.status}.`, ephemeral: true });
    try {
      if (action === 'release') {
        const mem = await guild.members.fetch(c.userId).catch(() => null);
        if (mem) await mem.timeout(null, `Case #${c.id} released by ${i.user.tag}`);
        c.status = 'released';
      } else if (action === 'ban') {
        await guild.members.ban(c.userId, { reason: `Case #${c.id}: ${c.reason} (banned by ${i.user.tag})`.slice(0, 500) });
        c.status = 'banned';
      }
      c.decidedAt = Date.now(); save();
      await i.update({ components: [], content: action === 'ban' ? `🔨 Banned **${c.tag}** (Case #${c.id}).` : `🔊 Released **${c.tag}** (Case #${c.id}).` });
    } catch (e) { i.reply({ content: `Failed: ${e.message}`, ephemeral: true }).catch(() => {}); }
  });
};
