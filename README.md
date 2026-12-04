# Froggotchi 🐸

A sleepy frog that lives in your Chrome toolbar. It gets hungry, bored and tired, and it **eats the tabs you close**.

![new tab](docs/newtab.png)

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
- **Nobody dies.** If you're gone for a long time, the frog just dozes and waits for you.

Click the frog to pet it. It follows your cursor.

## Install

1. Clone the repo.
2. Open `chrome://extensions`, enable **Developer mode**.
3. **Load unpacked** → pick the repo folder.
4. Pin the frog to the toolbar.

No build step, no dependencies.

## Privacy

Permissions: `storage`, `alarms`, `idle` (plus a new tab override). The extension counts open tabs but **can't see their URLs or titles** (it doesn't request the `tabs` permission). Nothing leaves your browser.

## Under the hood

- Manifest V3. The service worker sleeps, so nothing ticks in the background: the state stores a timestamp and is recalculated on every event (`state.js`).
- The frog is drawn procedurally on `<canvas>` (`frog.js`): eyelids, brows and mouth are parameters, so every mood is a different face without any sprite sheets.
- UI in English and Russian (`_locales/`).

## License

MIT

## All the faces

![faces](docs/faces-all.png)
