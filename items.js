// Everything you can find (fishing, dumpster diving, panhandling) and what the pawn shop pays for it
const PRICES = {
  '🐟 a mullet': 30, '🐠 a red snapper': 80, '🐟 a largemouth bass': 120, '🐡 a pufferfish': 60, '🦈 a baby shark': 300, '🐟 a giant tarpon': 600,
  '👢 a soggy boot': 5, '🛒 a shopping cart': 25, '🦷 somebody\'s dentures': 40, '📼 a VHS tape': 10, '🚧 a traffic cone': 15, '🩲 a pair of tighty-whities': 1,
  '🛥️ a jet ski': 900, '📟 an ankle monitor (still beeping)': 50, '🎰 a slot machine': 400,
  '📺 a flat-screen TV': 450, '🍕 half a pizza': 5, '🪑 a gaming chair': 120, '🧸 a creepy doll': 30, '🎮 a broken game console': 80,
  '👟 one sneaker': 10, '🪞 a cracked mirror': 15, '🛏️ a mattress (stained)': 40, '🖼️ a weird painting': 200, '🦩 a pink lawn flamingo': 120,
  '📀 Shrek 2 on DVD': 250, '🌀 a fidget spinner': 5, '🐕 a Shiba Inu plush': 40, '🔊 a Bluetooth speaker still playing music': 60, '🪧 a "Live Laugh Love" sign': 8, '🐔 a rubber chicken': 15, '🧱 an indestructible brick phone': 75,
  '🌭 a half-eaten hot dog': 3, '🕶️ knockoff sunglasses': 20, '🧢 a sweaty trucker hat': 12,
  // !dig
  '🦴 a suspicious bone': 20, '🥫 a 1987 time capsule (mostly Tab soda)': 60, '🗝️ a rusty skeleton key': 40, '🏺 a clay pot full of bottle caps': 90, '🪖 an old army helmet': 150, '🧳 a buried suitcase of Beanie Babies': 250,
  '💍 a wedding ring with a note that says NEVER AGAIN': 400, '📦 a sealed Nintendo 64': 700, '🪙 a Spanish gold doubloon': 900, '🦕 a dinosaur bone': 2500,
  // !scrap
  '🔌 a spool of copper wire': 120, '🚿 a bag of brass plumbing': 90, '🪜 an aluminum ladder': 60, '📡 an old satellite dish': 80, '⚙️ a catalytic converter': 350,
  // !metaldetect
  '🔑 car keys to a 2004 Kia': 40, '🥫 400 bottle caps': 5, '💍 a class ring from 1994': 150, '⚓ a tiny anchor': 70, '🪙 a 1964 silver dollar': 250, '📱 a sandy iPhone': 300, '⌚ a gold watch': 300, '🔔 a sunken ship\'s bell': 1200,
  // !mysterybox junk
  '🥤 4,000 empty Monster cans': 8, '👰 eleven wedding dresses': 30, '🧍 a mannequin wearing your exact outfit': 15, '📚 every phone book from 1998': 3, '🧦 one sock (crusty)': 1, '🎄 a box of broken Christmas lights': 4,
  // more fish / dumpster / panhandle / dig / scrap / metal
  '🐟 a catfish with a mustache': 90, '🐠 a lionfish': 140, '🐟 a 40 lb grouper': 450, '🐡 a pufferfish that looks mad at you': 70,
  '🛞 a bald tire': 20, '🎸 a guitar with 1 string': 60, '🖥️ a 2003 Dell desktop': 35, '🏆 a 3rd place bowling trophy': 25, '🧸 a Furby that won\'t stop talking': 45,
  '🚽 a toilet': 15, '🔋 a car battery': 60, '📡 a metal detector somebody else lost': 120, '🧸 a buried Beanie Baby (soaking wet)': 5,
  // NULL items: worth $0, the pawn guy roasts you
  '🩴 one flip-flop': 0, '🎈 a deflated birthday balloon': 0, '🥫 a can of beans (expired 2009)': 0, '🧳 a suitcase full of wet socks': 0,
  '🧾 a CVS receipt 6 feet long': 0, '🥡 an empty takeout box': 0, '📎 a single paperclip': 0, '🧀 a single Kraft single': 0, '🪙 a Chuck E. Cheese token': 0, '🎫 an expired bus pass': 0,
  '🪨 a regular rock': 0, '🪱 a worm named Steve': 0, '🍗 a KFC chicken bone': 0, '🧱 a single brick': 0, '🧷 a safety pin': 0, '🥫 a crushed Pepsi can': 0, '💍 a Ring Pop ring (already eaten)': 0,
  '🧦 one sock (crusty)': 0, '📚 every phone book from 1998': 0,
  // rare event finds
  '🐟 the Golden Tarpon': 6000, '🎮 a sealed PS5': 500, '💎 a diamond necklace': 6000, '👑 the Pirate King\'s crown': 9000, '🏍️ a barn-find 1970 chopper': 9000, '📿 a thick gold chain': 900, '💎 a 1715 emerald ring': 8000,
};
const price = (name) => (name in PRICES ? PRICES[name] : null);
module.exports = { PRICES, price };
