<p align="center">
  <img src="docs/banner.png" alt="Froggotchi — a sleepy frog tamagotchi for Chrome that eats the tabs you close and writes letters to friends" width="100%">
</p>

<p align="center">
  <b>A tiny virtual pet for your browser.</b><br>
  A sleepy frog lives in your Chrome toolbar and on your new tab page, eats the tabs you close,<br>
  naps when you lock your screen, very slowly starts a family —<br>
  and sometimes writes letters to your friends' frogs. 🐸🪷✉️
</p>

<p align="center">
  <img alt="Manifest V3" src="https://img.shields.io/badge/Chrome-Manifest%20V3-4f7a3a?logo=googlechrome&logoColor=white">
  <img alt="No dependencies" src="https://img.shields.io/badge/dependencies-0-6e8b4c">
  <img alt="No build step" src="https://img.shields.io/badge/build%20step-none-6e8b4c">
  <img alt="Privacy" src="https://img.shields.io/badge/data-stays%20in%20your%20browser-a6b982">
  <img alt="Tests" src="https://img.shields.io/badge/tests-119%20passing-6e8b4c">
  <img alt="License MIT" src="https://img.shields.io/badge/license-MIT-1d2616">
</p>

---

## Why

Most tab managers nag you. Froggotchi just gets hungry.
Close a tab — the frog eats it. Too many tabs — it's stuffy in the pond. Sit through a 25‑minute focus session — the frog dozes next to you and is proud of you afterwards. Nobody dies, there are no notifications, and nothing ever leaves your browser — unless you copy a letter code and send it to a friend yourself.

It's a **tamagotchi‑style Chrome extension**, a gentle **tab manager**, a **pomodoro / focus timer**, a tiny **to‑do list** and a **cozy new tab page** — wearing a frog costume.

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
    <td colspan="2"><img src="docs/todos.png" alt="To-do list on the new tab: finished tasks turn into flies for the frog" width="49%"> <img src="docs/idle.png" alt="The frog croaking on its own with a puffed-up throat" width="49%"></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/game.png" alt="Fly Swatter mini-game: the frog snaps flies with its tongue" width="49%"> <img src="docs/postcard.png" alt="A pond postcard with the frog family, generated as a PNG" width="49%"></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/album.png" alt="The pond album" width="49%"> <img src="docs/badges.png" alt="Badges: achievements with progress bars" width="34%"></td>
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
- **The frog has a life of its own**: every so often it scratches, looks around, croaks with a puffed‑up throat, snaps at a gnat (and sometimes misses — on purpose, obviously), dives and comes back with a droplet or a strand of seaweed, hops to a neighbouring pad, dozes off, or just stares at you when you stop moving the mouse. A hungry frog follows flies with its eyes, a sad one sighs a bubble, and with a partner they chat in little speech clouds or lean on each other. It politely stops the moment you move the mouse. Lately it also hunts dragonflies, blows bubbles, sunbathes in dark glasses, does squats, watches a pond skater, waves at a fish and stacks pebbles.
- **Errands while you're away**: when the new tab is closed the frog doesn't just sit and wait — it goes off to catch dragonflies, collect shells, visit the neighbours, watch clouds or sing in the reeds. The toolbar icon shows what it's up to; open a tab mid‑errand and it swims back. Sometimes it brings a souvenir for the shelf, rarely a golden fly. A little card tells you what you missed.
- **Toys** (the ball button in the corner): play ball, hide and seek behind reeds, a lily or a rock, feed it a gnat from your hand, or call a rain cloud — snow in winter.
- Can be turned off in settings — you get Chrome's regular new tab back.

### ⏱ Focus mode
- "**Sit with me for 25 min**" — the frog dozes next to you and recharges, the toolbar badge counts down.
- Open a new tab during focus and it wakes up and gives you *a look*.

### ✅ A to‑do list that feeds the frog
- A small panel in the corner of the new tab — collapsed to "3 of 5", opens with a click or **T**.
- **Finish a task and it turns into a fly** that the frog catches. That's a bigger treat than an ordinary fly, and it counts toward pond decor.
- Close everything for the day and **a water lily blooms** on the pond.
- "**Focus on this task**" starts a focus session with the task's name in the popup.
- Unfinished tasks simply carry over. After a week the frog sighs at one, that's all — no penalties.
- Fair play: a task has to live at least 10 minutes to count, max 5 rewarded per day, and un‑ticking/re‑ticking gives nothing.

### 🎮 Fly Swatter, FroggyMarket and postcards
- **Fly Swatter** — a 30‑second mini‑game on the new tab: click flies, the frog does the rest. Golden flies, combos up to ×5, a personal record.
- **FroggyMarket** — spend the golden flies you catch on skins for your frog: crab‑eating, tomato, glass, blue poison dart, albino, starry night, golden and more. Each comes with a real fact about the species. Looks only: no stat bonuses, no daily limits, no "today only" deals. Friends see your skin when your pond visits them.
- **Pond postcard** — save a PNG of your pond with the family, decor, season or holiday, a stamp and a postmark. Made locally, ready to share.

### ✉️ Pond mail
Everything social in Froggotchi follows one rule: **your friend can ignore it completely and nothing bad happens.** No servers, no "online" status, no streaks, no nagging.

- **Letters** — written in the popup (**… → Letter to a friend**) or in settings. One code (`POND2.…`) you send however you like. It can carry a short note (80 characters), a little **souvenir** (a shell, a pebble, a feather, an acorn, a message in a bottle or a four‑leaf clover), a snapshot of your pond so your frog swims over for a visit, and how many focus sessions you did today.
- **The shelf** — souvenirs from friends sit on a driftwood shelf by the water. Hover one to see who sent it and the note it came with.
- **Focus buddy** — if the letter says you focused today, your frog dozes on a neighbouring lily pad in your friend's pond for a couple of hours with a little sign: "Tina · focus: 4". No stat bonuses — just company.
- **Family across ponds** — gift a froglet, and later any letter from that friend tells your pond how it's doing: *"Moss and Kate are parents now! Little ones in their pond: 3."*
- **Postcards from the wide world** — froglets who left home sometimes send a line back: *"Droplet says hi! There's a snail here with a bigger house than mine."*
- Old gift (`FROG1.`) and visit (`POND1.`) codes still work — paste anything into **Settings → Pond mail**.

<table>
  <tr>
    <td width="62%"><img src="docs/letter.png" alt="A letter from a friend: a note and a seashell that goes onto the shelf"><br><img src="docs/mail-pond.png" alt="The souvenir shelf, a friend's frog dozing on a lily pad and pond news"></td>
    <td><img src="docs/popup-letter.png" alt="Writing a letter in the popup: a note, a souvenir and checkboxes"></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/souvenirs.png" alt="All six souvenirs, drawn procedurally in light and dark themes"></td>
  </tr>
</table>

### 🏅 Badges
- 19 badges with progress bars — *Night Owl*, *Tab Gourmet*, *Fly Catcher*, *Blooming Pond*, *Zombie Hunter* and more. A little toast in the popup when you earn one; the full collection lives in the album.

### 🥚 Growing up and a family
- A new frog starts as a **tadpole**, becomes a **froglet** after a day and an adult after 60 hours.
- Take good care of it for 3 days and **a partner swims over**. Then come **eggs → tadpoles → froglets**, who hop off into the wide world.
- **Gift a froglet to a friend** as a code or a `.froggo` file (your friend opens it in **Settings → Pond mail**). Only froglets from your own brood — never the main frog. It settles on a little lily pad in your friend's pond and may grow up to become their frog's partner.

### 🏡 A pond that comes alive
- **Names.** Name your frog; partners and froglets get cute names of their own (*Bloop*, *Puddle*, *Moss*…), and a gifted froglet keeps its name in your friend's pond.
- **The pond gets cozier** as you focus and eat tabs: stones, a blooming water lily, a snail, a fish under the surface, a dragonfly on the reeds, a paper lantern that glows at night.
- **Album** — everyone who ever lived in the pond (froglets who left or were gifted, guests, partners), plus the souvenir shelf, pond news and your badges.
- **Quiet pond sounds** — rain, a distant frog chorus or wind in the reeds, synthesized on the fly. Off by default; a speaker button (or **M**) on the new tab mutes it instantly.
- **Holidays**: a witch hat and pumpkins at Halloween, flowers and petals in spring, and a **birthday cake** with candles — every month during the frog's first year, then once a year.

### 🎩 Little extras
- **Outfits** for tabs eaten: a hat at 50, a crown at 200, glasses at 500.
- A **weekly diary**: tabs eaten, flies caught, focus sessions, when the frog usually falls asleep.
- **Let the frog out** on the current page for a minute — it hops around the corner and chases your cursor.
- An optional, synthesized **ribbit** (off by default).
- **Backup** the frog to a file and restore it.
- **Respects "reduce motion"**: the system setting (or `?reduced=1`) calms everything down — slower flies, no ripples or bouncing, only quiet idle moves.
- **Easy on the battery**: animations pause when the tab is hidden and drop to a few frames per second when nothing is happening.
- **Shortcuts** on the new tab: **T** — to‑dos, **M** — pond sounds, **Esc** — close whatever is open.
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

Letters, invites and gifts are plain text codes. They are created on your machine and go wherever **you** paste them; the extension never sends them anywhere. A letter contains only what you see in the form — the frog's name and look, your note, the souvenir, the pond snapshot and today's focus count. The codes aren't encrypted, so don't put secrets in notes.

## Under the hood

- **Manifest V3, plain ES modules, no build step, zero dependencies.**
- Nothing ticks in the background: the state stores timestamps and is recalculated on every event (`state.js`), so the frog keeps "living" even while the browser is closed.
- **Every frog is drawn procedurally on `<canvas>`** (`frog.js`) — eyelids, brows, mouth, palettes, outfits and the tongue are parameters, not sprites.
- Sounds are synthesized with the Web Audio API — no audio files.
- Codes (`FROG1.`, `POND1.`, `POND2.`) are base64url JSON, validated strictly on decode: wrong shape, wrong length or unknown fields → rejected, notes are shown as plain text only.
- Tests use the built‑in `node --test` with tiny `chrome.*` stubs — still zero dependencies. Run `npm test` (102 tests); a GitHub Actions workflow runs them in two time zones.

## Contributing

Ideas, bug reports and frog puns are welcome in [Issues](https://github.com/froggychips/froggotchi/issues). PRs too — keep it dependency‑free and cozy.

The new tab has a playground built in — add these to `newtab.html` to see any state without waiting days for it:

| Parameter | Shows |
|---|---|
| `?family=demo` / `?family=arrive` | partner, eggs, tadpoles, froglets and a guest / the partner swimming in |
| `?season=winter\|spring\|summer\|autumn`, `?holiday=newyear\|halloween\|birthday` | seasons and holidays |
| `?stage=tadpole\|froglet\|adult` | growth stages |
| `?decor=all` | every bit of pond decor |
| `?todos=demo`, `?bloom=1` | the to‑do panel, the lily of the day |
| `?idle=croak\|dive\|hop\|doze\|chat\|lean\|…` | a specific idle behaviour |
| `?shelf=demo`, `?buddy=demo`, `?news=demo`, `?letter=demo`, `?visit=demo` | pond mail |
| `?reduced=1` | reduce‑motion mode |

Parameters combine: `newtab.html?family=demo&season=summer&idle=chat`.

## Changelog

- **0.9** — A life of its own: errands while you're away with finds and a "what you missed" card, toys (ball, hide and seek, hand‑feeding, rain/snow), seven new idle activities.
- **0.8** — FroggyMarket: golden flies from Fly Swatter buy 10 frog skins, visible in visits too.
- **0.7** — Pond mail: letters with notes and souvenirs, the shelf, a focus buddy, news about gifted and departed froglets.
- **0.6** — To‑dos that feed the frog, idle life, Fly Swatter, postcards, visits, badges, reduce motion, tests.
- **0.5** — Names, the album, pond decor, ambient sounds with a mute button, holidays and birthdays.
- **0.4** — Family: a partner, eggs, tadpoles, froglets and gifting them to friends.
- **0.3** — Growing up, seasons, zombie tabs, the diary, letting the frog out, ribbits, backups.
- **0.2** — The pond on the new tab, focus mode, outfits, weather.

Full notes are in [Releases](https://github.com/froggychips/froggotchi/releases).

## По‑русски

**Froggotchi** — тамагочи‑лягушка для Chrome. Сонная лягушка живёт в панели браузера и на новой вкладке.

- **Ест закрытые вкладки.** Когда открыто больше 15, ей душно. «Вкладки‑зомби» можно съесть разом.
- **Чувствует.** Сытость, настроение и бодрость видны по лицу. Засыпает, когда блокируешь экран, и сама ложится ночью. Не умирает.
- **Пруд на новой вкладке**: мухи (клик — и язык), сезоны, погода по настроению, праздники, тихие звуки с кнопкой заглушения (**M**).
- **Живёт сама**: чешется, квакает, ныряет, прыгает на соседнюю кувшинку, охотится на стрекоз, пускает пузыри, загорает в тёмных очках, делает зарядку, машет рыбке, строит башенку из камушков, дремлет и смотрит на тебя, пока не трогаешь мышь.
- **Дела без тебя**: пока новая вкладка закрыта, лягушка уходит по делам — ловить стрекоз, искать ракушки, в гости к соседям, смотреть на облака. На иконке видно, чем она занята; откроешь вкладку — приплывёт обратно. Иногда приносит сувенир на полочку, изредка золотую муху. Карточка расскажет, что ты пропустил.
- **Игрушки** (кнопка‑мячик в углу): мячик, прятки за камышами, кувшинкой или камнем, покормить с руки, дождик (зимой — снежок).
- **Фокус 25 минут** — сидит рядом и дремлет.
- **Список дел** (**T**): сделанное дело превращается в муху, а когда закрыто всё за день, распускается кувшинка. Без штрафов.
- **Растёт и заводит семью**: головастик → лягушонок → взрослая, пара, икра, лягушата. Лягушонка можно подарить другу.
- **Почта пруда**: письмо с запиской и сувениром. Подарки встают на полочку у воды. После фокусов друга его лягушка дремлет у тебя на кувшинке. Приходят весточки о подаренных и ушедших лягушатах. Никаких серверов, стриков и «давно не писал».
- **ФроггиМаркет**: золотые мухи из «Мухобойки» покупают окрасы лягушки — крабоядная, томатная, стеклянная, древолаз, альбинос, звёздная ночь, золотая и другие, у каждой настоящий факт о виде. Только для красоты: без бонусов и лимитов.
- **Ещё**: имена, обживающийся пруд, альбом и 19 значков, «Мухобойка», открытка из пруда, режим «меньше движения», дневник, резервная копия.

Без серверов и аналитики, интерфейс на русском и английском. Установка — через «Загрузить распакованное» в `chrome://extensions` (см. Install выше).

## License

[MIT](LICENSE) — do whatever you like, just be nice to the frog.
