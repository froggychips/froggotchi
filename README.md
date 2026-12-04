# Froggotchi 🐸

A sleepy frog that lives in your Chrome toolbar. It gets hungry, bored and tired, and it **eats the tabs you close**.

![family on the pond](docs/family.png)

<img src="docs/popup.png" width="260" alt="popup"> <img src="docs/newtab-night.png" width="520" alt="catching a fly at night">

## How it works

- **Three stats**: food, mood, energy. They slowly go down while you're away and the frog's face shows how it feels. The toolbar icon is the same frog, drawn live.
- **Close a tab → the frog eats it.** +food, +mood, and a counter of tabs eaten. Closing a whole window doesn't count.
- **Too many tabs → it's stuffy.** More than 15 open tabs and mood drops faster.
- **Lock your screen → it falls asleep.** Unlock and it wakes up. At night (00:00–06:00) it also dozes off on its own if nobody has touched it for 20 minutes, and wakes up in the morning. Hours the browser was closed at night count as sleep.
- **Energy** comes back while sleeping or in focus mode; each caught fly gives a little too.
- **A pond on your new tab.** The frog sits on a lily pad; flies buzz by every now and then. Click a fly — the frog snaps it with its tongue. Can be turned off in settings.
- **Tongue on the toolbar.** When a closed tab gets eaten, the toolbar frog shoots out its tongue.
- **Focus mode.** "Sit with me for 25 min": the frog dozes next to you and recharges. Open a new tab during focus and it wakes up and gives you a look. Finish the 25 minutes for a mood bonus.
- **Outfits.** 50 tabs eaten — a hat, 200 — a crown, 500 — glasses.
- **Weather and night.** Rain over the frog when it's sad, sun when it's happy, a moon at night. After midnight it yawns, and after 2 AM it hints that you should go to bed.
- **Petting has limits.** Pet it and it squints happily with hearts; keep spamming and it gets annoyed.
- **It grows up.** A new frog starts as a tadpole swimming around the lily pad, becomes a froglet after a day, and an adult after 60 hours.
- **Seasons.** Snow, ice and a scarf in winter, a party hat and string lights around New Year, floating leaves in autumn, dragonflies in summer.
- **Zombie tabs.** Tabs nobody has opened for 3+ days go stale — the frog offers to eat them all at once.
- **Diary.** A weekly summary: tabs eaten, flies caught, focus sessions, when the frog usually falls asleep, best day.
- **Visits.** "Let the frog out on this page" — it hops around the corner of the current page for a minute, chasing your cursor. Uses `activeTab`: only the page you're on, only when you click.
- **Ribbit.** An optional synthesized croak (off by default).
- **Backup.** Save the frog to a file and load it back in settings.
- **Family.** Take good care of the frog for 3 days in a row and a partner swims over. Then come eggs, tadpoles and froglets; the froglets sit by the edge of the pond for a day and then hop off into the wide world.
- **Gift a froglet.** Before it leaves, a froglet can be gifted to a friend as a code or a `.froggo` file. Only froglets from your own brood — never the main frog. The friend accepts it in settings, and it lives on a small lily pad in their pond; once grown, it can become their frog's partner.
- **Reeds and cattails** around the pond, changing with the seasons.
- **Nobody dies.** If you're gone for a long time, the frog just dozes and waits for you.

Click the frog to pet it. It follows your cursor.

## Install

1. Clone the repo.
2. Open `chrome://extensions`, enable **Developer mode**.
3. **Load unpacked** → pick the repo folder.
4. Pin the frog to the toolbar.

No build step, no dependencies.

## Privacy

Permissions: `storage`, `alarms`, `idle`, `activeTab`, `scripting` (plus a new tab override). `activeTab` + `scripting` are only used when you press "Let the frog out" — the extension gets access to that one tab, at that moment. The extension counts open tabs but **can't see their URLs or titles** (it doesn't request the `tabs` permission). Nothing leaves your browser.

## Under the hood

- Manifest V3. The service worker sleeps, so nothing ticks in the background: the state stores a timestamp and is recalculated on every event (`state.js`).
- The frog is drawn procedurally on `<canvas>` (`frog.js`): eyelids, brows and mouth are parameters, so every mood is a different face without any sprite sheets.
- UI in English and Russian (`_locales/`).

## License

MIT

## All the faces

![stages](docs/stages.png)

<img src="docs/visit.png" width="600" alt="frog visiting a page">
