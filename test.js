// !test — proves the bot is alive with a random "Jesse doing tech support" picture
const fs = require('fs');
const path = require('path');
const { EmbedBuilder, AttachmentBuilder } = require('discord.js');

const LINES = [
  'Bot is online. Jesse duct-taped the servers back together.',
  'All systems go. Do not ask what that smoke is.',
  'Still alive. The pelican in tech support says hi.',
  'Online and working. The wrench fixed it, like always.',
  'Bot is up. Running on energy drinks and bad decisions.',
];

function upStr(ms) {
  const m = Math.floor(ms / 60000); const h = Math.floor(m / 60); const d = Math.floor(h / 24);
  if (d) return `${d}d ${h % 24}h`; if (h) return `${h}h ${m % 60}m`; return `${m}m`;
}

module.exports = (client) => {
  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    if (!/^!test\s*$/i.test((m.content || '').trim())) return;
    const files = fs.readdirSync(__dirname).filter((f) => /^test_\d+\.jpg$/.test(f));
    const e = new EmbedBuilder()
      .setColor(0x22c55e)
      .setTitle('✅ BOT IS ONLINE')
      .setDescription(LINES[Math.floor(Math.random() * LINES.length)])
      .addFields(
        { name: 'Ping', value: `${Math.max(0, Math.round(client.ws.ping))}ms`, inline: true },
        { name: 'Uptime', value: upStr(client.uptime || 0), inline: true },
      );
    const opts = { embeds: [e] };
    if (files.length) {
      const f = require('./artdeck').next('test', files);
      opts.files = [new AttachmentBuilder(path.join(__dirname, f), { name: 'test.jpg' })];
      e.setImage('attachment://test.jpg');
    }
    m.reply(opts).catch(() => {});
  });
};
