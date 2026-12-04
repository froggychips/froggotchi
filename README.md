<p align="center">
  <img src="docs/banner.png" alt="Froggotchi — a sleepy frog tamagotchi for Chrome that eats the tabs you close" width="100%">
</p>

<p align="center">
  <b>A tiny virtual pet for your browser.</b><br>
  A sleepy frog lives in your Chrome toolbar and on your new tab page, eats the tabs you close,<br>
  naps when you lock your screen, and very slowly starts a family. 🐸🪷
</p>

<p align="center">
  <img alt="Manifest V3" src="https://img.shields.io/badge/Chrome-Manifest%20V3-4f7a3a?logo=googlechrome&logoColor=white">
  <img alt="No dependencies" src="https://img.shields.io/badge/dependencies-0-6e8b4c">
  <img alt="No build step" src="https://img.shields.io/badge/build%20step-none-6e8b4c">
  <img alt="Privacy" src="https://img.shields.io/badge/data-stays%20in%20your%20browser-a6b982">
  <img alt="License MIT" src="https://img.shields.io/badge/license-MIT-1d2616">
</p>

---

## Why

Most tab managers nag you. Froggotchi just gets hungry.
Close a tab — the frog eats it. Too many tabs — it's stuffy in the pond. Sit through a 25‑minute focus session — the frog dozes next to you and is proud of you afterwards. Nobody dies, there are no notifications, and nothing ever leaves your browser.

It's a **tamagotchi‑style Chrome extension**, a gentle **tab manager**, a **pomodoro / focus timer** and a **cozy new tab page** — wearing a frog costume.

## Meet the frog

![The pond on a new tab: the frog, its partner, eggs, tadpoles and froglets](docs/family.png)

<table>
  <tr>
    <td width="34%"><img src="docs/popup.png" alt="Toolbar popup with stats, weather and focus button"></td>
    <td><img src="docs/newtab-night.png" alt="Catching a fly with the tongue at night"><br><img src="docs/newtab-winter.png" alt="Winter pond with snow, reeds and string lights"></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/birthday.png" alt="Birthday on the pond: party hats, a cake with candles and confetti" width="49%"> <img src="docs/decor.png" alt="A fully settled pond: stones, lantern, snail, blooming lily, fish and dragonfly" width="49%"></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/album.png" alt="The pond album" width="60%"></td>
  </tr>
</table>

## Features

### 🐸 A frog with feelings
- **Food, mood and energy** slowly change over time; the frog's face shows exactly how it feels — droopy eyelids, worried brows, a smug little smile.
- The **toolbar icon is the frog itself**, drawn live, and it shoots out its tongue when it eats a tab.
- **Pet it** and it squints happily with hearts. Pet it twenty times in a row and it gets annoyed.
- **Sleep**: lock your screen and it naps; at night it falls asleep on its own and wakes up in the morning.
- **Nobody dies.** Away for a week? The frog just dozed and waited for you.

### 🗂 Tabs, but friendlier
- **Closed tabs become food.** Closing a whole window doesn't count.
- **More than 15 open tabs** and the pond gets stuffy.
- **Zombie tabs** — tabs nobody has opened for 3+ days — can be eaten all at once.
- The extension **never sees your URLs or page titles** (no `tabs` permission).

### 🪷 A pond on your new tab
- A lily pad, ripples, reeds and cattails. Flies buzz by — **click one and the frog snaps it with its tongue**.
- **Seasons**: snow, ice and a knitted scarf in winter, string lights and a party hat around New Year, floating leaves in autumn, dragonflies in summer.
- **Weather follows mood**: rain when the frog is sad, sun when it's happy, a moon at night.
- Can be turned off in settings — you get Chrome's regular new tab back.

### ⏱ Focus mode
- "**Sit with me for 25 min**" — the frog dozes next to you and recharges, the toolbar badge counts down.
- Open a new tab during focus and it wakes up and gives you *a look*.

### 🥚 Growing up and a family
- A new frog starts as a **tadpole**, becomes a **froglet** after a day and an adult after 60 hours.
- Take good care of it for 3 days and **a partner swims over**. Then come **eggs → tadpoles → froglets**, who hop off into the wide world.
- **Gift a froglet to a friend** as a code or a `.froggo` file. Only froglets from your own brood — never the main frog. It settles on a little lily pad in your friend's pond and may grow up to become their frog's partner.

### 🏡 A pond that comes alive
- **Names.** Name your frog; partners and froglets get cute names of their own (*Bloop*, *Puddle*, *Moss*…), and a gifted froglet keeps its name in your friend's pond.
- **The pond gets cozier** as you focus and eat tabs: stones, a blooming water lily, a snail, a fish under the surface, a dragonfly on the reeds, a paper lantern that glows at night.
- **Album** — everyone who ever lived in the pond: froglets who left or were gifted, guests, partners.
- **Quiet pond sounds** — rain, a distant frog chorus or wind in the reeds, synthesized on the fly. Off by default; a speaker button (or **M**) on the new tab mutes it instantly.
- **Holidays**: a witch hat and pumpkins at Halloween, flowers and petals in spring, and a **birthday cake** with candles — every month during the frog's first year, then once a year.

### 🎩 Little extras
- **Outfits** for tabs eaten: a hat at 50, a crown at 200, glasses at 500.
- A **weekly diary**: tabs eaten, flies caught, focus sessions, when the frog usually falls asleep.
- **Let the frog out** on the current page for a minute — it hops around the corner and chases your cursor.
- An optional, synthesized **ribbit** (off by default).
- **Backup** the frog to a file and restore it.
- English and Russian UI.

<p align="center"><img src="docs/stages.png" alt="All the faces: tadpole, froglet and adult in different palettes and outfits" width="80%"></p>

## Install

Froggotchi isn't in the Chrome Web Store (yet) — it's a toy. Installing takes a minute:

1. `git clone https://github.com/froggychips/froggotchi.git`
2. Open `chrome://extensions` and switch on **Developer mode** (top right).
3. Click **Load unpacked** and pick the `froggotchi` folder.
4. Pin the frog to the toolbar and open a new tab. 🐸

Or grab the zip from the [latest release](https://github.com/froggychips/froggotchi/releases/latest), unzip it and load that folder.

To update: `git pull` (or download the new zip), then press ⟳ on the extension card.

## Privacy

Everything lives in `chrome.storage` in your browser. No servers, no analytics, no network requests.

| Permission | Why |
|---|---|
| `storage` | to remember the frog |
| `alarms` | to wake up every few minutes and recalculate stats |
| `idle` | to fall asleep when you lock the screen |
| `activeTab`, `scripting` | only when you press "Let the frog out" — access to that one tab, at that moment |
| new tab override | the pond (can be switched off) |

Open tabs are only **counted** — the extension can't read their addresses or titles.

## Under the hood

- **Manifest V3, plain ES modules, no build step, zero dependencies.**
- Nothing ticks in the background: the state stores timestamps and is recalculated on every event (`state.js`), so the frog keeps "living" even while the browser is closed.
- **Every frog is drawn procedurally on `<canvas>`** (`frog.js`) — eyelids, brows, mouth, palettes, outfits and the tongue are parameters, not sprites.
- Sounds are synthesized with the Web Audio API — no audio files.

## Contributing

Ideas, bug reports and frog puns are welcome in [Issues](https://github.com/froggychips/froggotchi/issues). PRs too — keep it dependency‑free and cozy.

## По‑русски

**Froggotchi** — тамагочи‑лягушка для Chrome. Сонная лягушка живёт в панели браузера и на новой вкладке, ест закрытые вкладки, засыпает, когда блокируешь экран, сидит с тобой 25 минут в режиме фокуса, растёт из головастика, со временем заводит семью, а лягушонка можно подарить другу. У всех есть имена, пруд постепенно обживается (камни, улитка, рыбка, фонарик), есть альбом, тихие звуки пруда с кнопкой заглушения и праздники — от Хэллоуина до дня рождения лягушки с тортиком. Без серверов и аналитики, интерфейс на русском и английском. Установка — через «Загрузить распакованное» в `chrome://extensions`.

## License

[MIT](LICENSE) — do whatever you like, just be nice to the frog.
