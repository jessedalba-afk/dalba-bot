<p align="center">
  <img src="bot_avatar.png" width="120" alt="Dalba Bot avatar">
</p>

<h1 align="center">Dalba Bot</h1>

<p align="center">
  The custom Discord bot for <b>Dalba Nation</b>, the community server of
  <a href="https://www.youtube.com/@jessedalba">Jesse Dalba</a> (motorcycles, gaming, and <i>The Keys</i>).<br>
  A full Florida-flavored crime economy, a casino, pets, heists, live stock trading, moderation tools and hand-drawn art cards, all in one bot.
</p>

<p align="center">
  <img alt="Node 18+" src="https://img.shields.io/badge/node-%3E%3D18-339933?logo=node.js&logoColor=white">
  <img alt="discord.js v14" src="https://img.shields.io/badge/discord.js-v14-5865F2?logo=discord&logoColor=white">
  <img alt="Hosted on Google Cloud" src="https://img.shields.io/badge/hosted%20on-Google%20Cloud-4285F4?logo=googlecloud&logoColor=white">
  <img alt="Status" src="https://img.shields.io/badge/status-live%2024%2F7-brightgreen">
</p>

<p align="center">
  <img src="docs/card-gallery.jpg" alt="A sample of the bot's game cards" width="100%">
</p>

---

## Contents

- [What it does](#what-it-does)
- [Commands](#commands)
- [Art cards](#art-cards)
- [How it's built](#how-its-built)
- [Running it yourself](#running-it-yourself)
- [Deploying](#deploying)
- [Project layout](#project-layout)
- [Data and privacy](#data-and-privacy)

---

## What it does

Every member starts with **$100 in Dalba Bucks**. Dalba Bucks are fake money and can't be bought or cashed out. From there it's up to them: grind, gamble, invest, rob people, or get robbed.

| Area | Highlights |
|---|---|
| 💵 **Economy** | Wallet + bank, daily rewards with streaks, 8-hour random Florida jobs, a live money leaderboard that edits itself in place |
| 🎣 **Grinding** | `!fish`, `!dig`, `!scrap`, `!metaldetect`, `!dumpster`, `!panhandle`, a weekly mystery storage unit, and rare good/bad events on every one |
| 🎒 **Loot** | ~100 items with prices, a stash, and a pawn shop with stings, haggling and funny junk |
| 📈 **Trading** | Real stock and crypto prices, long and short positions, P/L tracking, `$TICKER` charts |
| 🎰 **Casino** | Blackjack, slots and roulette at fair odds, plus duels, races and a weekly lotto |
| 🔫 **Crime** | Robbing, wanted stars, bounties, snitching, bodyguards, hitmen, 9 random heists, crew bank jobs, and jail with bail, lawyers and escapes |
| 🐾 **Pets** | 8 money-making pets plus 3 exotics with special powers (pickpocketing, hunting, jailbreaks) |
| ⭐ **Community** | XP and level roles, rank cards, birthdays, invite rewards, idea voting for *The Keys*, daily "Real or Fake" Florida headlines |
| 🛡️ **Moderation** | An auto-escalating mute ladder, holds, Pinky Prison, raid lockdown, purges, a mod log, cheat detection, and a per-player money history |
| 📺 **YouTube** | Posts new uploads and live streams automatically |

---

## Commands

Members type `!help` in Discord for the full in-app guide. Mods use `!modhelp`.

<details>
<summary><b>💵 Money</b></summary>

| Command | What it does |
|---|---|
| `!daily` | Free cash every day; streaks pay more, with a bonus every 7th day |
| `!bal` · `!bank deposit all` | Check your money and keep it safe from robbers |
| `!rich` | Leaderboard |
| `!work` · `!shift` | Take a random 8-hour Florida job |
| `!fish` `!dig` `!scrap` `!metaldetect` `!dumpster` `!panhandle` | Quick cash and loot, with rare events |
| `!mysterybox` | $500 storage unit, once a week (usually a disaster) |
| `!stash` · `!pawn` | Your loot and where to sell it |
| `!give @user 50` | Send money |
| `!history` | Your last 15 money moves and what caused each one |

</details>

<details>
<summary><b>📈 Stocks and crypto</b></summary>

| Command | What it does |
|---|---|
| `!buy TSLA 50` · `!sell TSLA` · `!sell all` | Long positions |
| `!buy TSLA short 50` · `!sell short TSLA` · `!sell short all` | Short positions |
| `!portfolio` · `!price BTC` · `!traders` · `!tradehistory` | Tracking |
| `$TSLA` | Posts a chart |

</details>

<details>
<summary><b>🎰 Casino</b></summary>

| Command | What it does |
|---|---|
| `deal me in 50` → `hit me` / `stay` / `double` | Blackjack (casino channel) |
| `!slots 50` · `!roulette 50 red` | Slots and roulette (casino channel) |
| `!duel @user 50` · `!race @user 50` · `!lotto buy 1` | Player vs player and the weekly lotto |
| `!rob slots` · `!rob bj` · `!rob roulette` | Rob back half your losses at that game, then get banned from the casino |

</details>

<details>
<summary><b>🔫 Crime and jail</b></summary>

| Command | What it does |
|---|---|
| `!rob @user` | Take what's in their wallet |
| `!rob @everyone` | 20% chance to hit the whole server; fail and it's 3.5 days in max security |
| `!heist` · `!heist list` | A random heist; the bigger ones are rarer |
| `!rob bank` | Crew job on the richest player's vault (go alone and you're jailed anyway) |
| `!hit @user` | Hire a hitman on someone's bank |
| `!bounty` · `!snitch` · `!stars` · `!bodyguard` | Bounties, snitching, wanted level and protection |
| `!bail` · `!escape` · `!bribe` · `!lawyer` · `!shank` | Jail options |

</details>

<details>
<summary><b>🐾 Pets and rides</b></summary>

| Command | What it does |
|---|---|
| `!pets` | Lists your pets and collects one trip of loot from each |
| `!pets shop` · `!pets buy raccoon` · `!pets bail` | Shop, buy (max 10; an 11th replaces your cheapest), and bail out impounded pets |
| `!garage` · `!buyride` · `!ride` | Rides |

</details>

<details>
<summary><b>🛡️ Moderation (staff)</b></summary>

| Command | What it does |
|---|---|
| `!mute @user reason` | Auto-escalates 5m → 30m → 1h → 1d |
| `!hold @user reason` | Mute until the owner decides |
| `!pinky person 2h` | Pinky Prison: a pink name of shame, works on staff too |
| `!clear 20` · `!lockdown` · `!unlock` | Cleanup and raid control |
| `!history @user` | Where a player's money came from |
| `!jail` · `!pardon` · `!cash add` · `!take` | Economy admin |
| `!purge` | Find and clear out inactive members, with a 24-hour warning |

</details>

---

## Art cards

Most game results post with an illustrated card: about 400 pieces of original art, 1100×619 JPG, all starring Jesse.

- Each card's file name is its type plus a number (`dumpster_01.jpg`, `pet_raccoon_02.jpg`, `heist_win.jpg`).
- `artdeck.js` rotates through every version of a card so the same picture doesn't show twice in a row.
- To add a new version, drop `name_NN.jpg` next to the code. It's picked up on the next use, with no restart.
- Cards delete themselves after an hour to keep chat clean, and the delete times survive restarts. Welcome cards and the casino are exempt.

---

## How it's built

- **Runtime:** Node.js 18+ and [discord.js v14](https://discord.js.org/)
- **Images:** [jimp](https://github.com/jimp-dev/jimp) and [resvg-js](https://github.com/yisibl/resvg-js) for rank cards, welcome cards and charts (fonts: Anton, Inter)
- **Storage:** plain JSON files on disk. Every write follows a load → change → save pattern with no `await` in between, so two commands landing at once can't duplicate money.
- **Structure:** one `index.js` that loads about 35 feature modules. Each one registers its own commands and listeners.
- **Market data:** live quotes for stocks and crypto (`trade.js`)
- **Safety nets:** one-command data export and import through Discord (`datasync.js`), a full money audit log (`moneylog.js`), and cheat alerts posted to the mod log

---

## Running it yourself

```bash
git clone https://github.com/jessedalba-afk/dalba-bot.git
cd dalba-bot
npm install
cp .env.example .env      # then put your bot token in .env
npm start
```

**Discord setup:** in the [Developer Portal](https://discord.com/developers/applications), turn on the **Server Members** and **Message Content** privileged intents. Invite the bot with Administrator, or at least Manage Roles, Manage Messages, Moderate Members, Kick and Ban.

Server-specific IDs (channels, roles, the owner) are set near the top of the modules, so change those to point at your own server.

---

## Deploying

Production runs 24/7 on a Google Cloud **e2-micro** VM (Debian 12) as a `systemd` service:

```ini
[Service]
WorkingDirectory=/home/<user>/bot
EnvironmentFile=-/home/<user>/bot/.env
ExecStart=/usr/bin/node index.js
Restart=always
```

```bash
sudo systemctl restart dalba-bot              # apply an update
sudo journalctl -u dalba-bot -n 50 --no-pager # recent logs
```

---

## Project layout

```
index.js          entry point, moderation core, welcome flow, module loader
economy.js        wallet, bank, daily, slots, blackjack, heists
crime.js          robbing, wanted stars, jail, pawn shop
game2.js          dig/scrap/metal detect, mystery box, roulette, bank jobs, hitmen
fun3.js / fun4.js pets, fishing, dumpster diving, panhandling
rare.js           rare good/bad events
jobs.js           8-hour jobs
trade.js          stocks and crypto
items.js          item prices
moneyboard.js     live leaderboard
moneylog.js       money history + cheat detection
cleanup.js        auto-deletes command spam and old cards
admin.js          Pinky Prison, holds, admin tools
purge.js / purgecmd.js  inactive-member cleanup
youtube.js        new video and live alerts
...               ~35 modules in all
*.jpg / *.png     card art, backgrounds and emoji art
```

---

## Data and privacy

The repo has no tokens or player data in it.

- **Ignored by git:** `.env` (the bot token) and every runtime `*.json` file (balances, jail records, pets and so on).
- **Template:** `.env.example` shows which variables the bot expects.

---

<p align="center">
  Built for Dalba Nation · <a href="https://www.youtube.com/@jessedalba">youtube.com/@jessedalba</a> · © 2026 Jesse Dalba. All rights reserved.
</p>
