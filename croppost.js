// !croppost x0 y0 x1 y1 <message text>  (admin only, with one image attachment)
// Crops the attached image to the given fractional region and reposts it cleanly in the same channel.
const Jimp = require('jimp');
const { PermissionsBitField, AttachmentBuilder } = require('discord.js');
module.exports = (client) => {
  client.on('messageCreate', async (m) => {
    if (m.author.bot || !m.guild) return;
    if (!m.content.toLowerCase().startsWith('!croppost')) return;
    if (!m.member.permissions.has(PermissionsBitField.Flags.Administrator)) return;
    const att = m.attachments.first();
    if (!att) return m.reply('Attach an image.');
    const parts = m.content.split(/\s+/);
    const [x0, y0, x1, y1] = parts.slice(1, 5).map(Number);
    const text = m.content.split(/\s+/).slice(5).join(' ').replace(/\\n/g, '\n');
    try {
      const buf = Buffer.from(await (await fetch(att.url)).arrayBuffer());
      const img = await Jimp.read(buf);
      const W = img.bitmap.width, H = img.bitmap.height;
      img.crop(Math.round(x0 * W), Math.round(y0 * H), Math.round((x1 - x0) * W), Math.round((y1 - y0) * H));
      const out = await img.getBufferAsync(Jimp.MIME_PNG);
      const file = new AttachmentBuilder(out, { name: 'dalba-nation.png' });
      await m.channel.send({ content: text || undefined, files: [file] });
      await m.delete().catch(() => {});
    } catch (e) { m.reply(`croppost failed: ${e.message}`); }
  });
};
