// Move the bot's saved data between hosts through Discord itself.
// Old host: Jesse types !exportdata in #mod-log -> bot posts its data files there.
// New host: on first start (no imported.flag), the bot finds the latest export in #mod-log,
// downloads the files, writes imported.flag and restarts so everything loads the imported data.
const fs = require('fs');
const path = require('path');
const { AttachmentBuilder, PermissionsBitField } = require('discord.js');

const FILES = ['xp.json', 'invites.json', 'mutes.json', 'cases.json', 'apps.json', 'hof.json', 'yt.json', 'live.json', 'weekly.json', 'birthdays.json', 'socials.json', 'orders.json', 'cardprefs.json', 'cardsettings.json', 'milestones.json', 'cards_state.json', 'lvl_state.json', 'econ.json', 'fmday.json', 'rof.json', 'ideas.json', 'crime.json', 'lotto.json', 'kingpin.json', 'pets.json', 'jobs.json', 'requests.json', 'garage.json', 'grind.json', 'bumps.json', 'moneyboard.json', 'recruit.json', 'recruitboard.json', 'psycho.json', 'pinky.json', 'tradelog.json', 'game2.json', 'moneylog.json'];
const FLAG = path.join(__dirname, 'imported.flag');
const TAG = '📦 DATA EXPORT';

module.exports = (client) => {
  const logChannel = (g) => g.channels.cache.find((c) => c.isTextBased?.() && /mod-log/i.test(c.name));

  client.on('messageCreate', async (m) => {
    if (m.author.bot || !m.guild || m.content.trim().toLowerCase() !== '!exportdata') return;
    if (m.author.id !== m.guild.ownerId && !m.member.permissions.has(PermissionsBitField.Flags.Administrator)) return;
    const files = FILES.filter((f) => fs.existsSync(path.join(__dirname, f)))
      .map((f) => new AttachmentBuilder(fs.readFileSync(path.join(__dirname, f)), { name: f }));
    const ch = logChannel(m.guild) || m.channel;
    await ch.send({ content: `${TAG} (${files.length} files). The bot on the new host loads this automatically.`, files });
    if (ch.id !== m.channel.id) m.react('✅').catch(() => {});
  });

  // automatic daily backup: same export as !exportdata, posted to #mod-log once a day
  const BK = path.join(__dirname, 'backup_state.json');
  async function autoBackup() {
    try {
      const today = new Date().toISOString().slice(0, 10);
      let st = {}; try { st = JSON.parse(fs.readFileSync(BK, 'utf8')); } catch {}
      if (st.last === today) return;
      for (const g of client.guilds.cache.values()) {
        const ch = logChannel(g); if (!ch) continue;
        // one .tgz with every save file (kept separate from the !exportdata posts the host-move importer reads)
        const have = FILES.filter((f) => fs.existsSync(path.join(__dirname, f))); if (!have.length) continue;
        const out = path.join(require('os').tmpdir(), `dalba-backup-${today}.tgz`);
        require('child_process').execFileSync('tar', ['czf', out, '-C', __dirname, ...have]);
        await ch.send({ content: `🗄️ **Daily backup ${today}** (${have.length} save files). Keep these; any one of them can restore the bot's data.`, files: [new AttachmentBuilder(out, { name: `dalba-backup-${today}.tgz` })] });
        try { fs.unlinkSync(out); } catch {}
      }
      fs.writeFileSync(BK, JSON.stringify({ last: today }));
    } catch (e) { console.error('auto backup', e.message); }
  }
  client.once('ready', () => { setTimeout(autoBackup, 5 * 60e3); setInterval(autoBackup, 60 * 60e3); });

  client.once('ready', async () => {
    if (fs.existsSync(FLAG)) return;
    try {
      for (const g of client.guilds.cache.values()) {
        const ch = logChannel(g);
        if (!ch) continue;
        const msgs = await ch.messages.fetch({ limit: 100 });
        const exp = msgs.find((x) => x.author.id === client.user.id && x.content.startsWith(TAG) && x.attachments.size);
        if (!exp) { console.log('No data export found; starting fresh'); fs.writeFileSync(FLAG, 'none'); return; }
        for (const a of exp.attachments.values()) {
          if (!FILES.includes(a.name)) continue;
          const buf = Buffer.from(await (await fetch(a.url)).arrayBuffer());
          fs.writeFileSync(path.join(__dirname, a.name), buf);
          console.log('Imported', a.name, buf.length, 'bytes');
        }
        fs.writeFileSync(FLAG, new Date().toISOString());
        console.log('Data import done, restarting to load it');
        setTimeout(() => process.exit(1), 1500);
        return;
      }
    } catch (e) { console.error('data import failed', e.message); }
  });
};
