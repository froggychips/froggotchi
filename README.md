# Froggotchi 🐸

A sleepy frog that lives in your Chrome toolbar. It gets hungry, bored and tired, and it **eats the tabs you close**.

![faces](docs/faces.png)

<img src="docs/popup.png" width="260" alt="popup">

## How it works

- **Three stats**: food, mood, energy. They slowly go down while you're away and the frog's face shows how it feels. The toolbar icon is the same frog, drawn live.
- **Close a tab → the frog eats it.** +food, +mood, and a counter of tabs eaten. Closing a whole window doesn't count.
- **Too many tabs → it's stuffy.** More than 15 open tabs and mood drops faster.
- **Lock your screen → it falls asleep.** Unlock and it wakes up.
- **Nobody dies.** If you're gone for a long time, the frog just dozes and waits for you.

Click the frog to pet it. It follows your cursor.

## Install

1. Clone the repo.
2. Open `chrome://extensions`, enable **Developer mode**.
3. **Load unpacked** → pick the repo folder.
4. Pin the frog to the toolbar.

No build step, no dependencies.

## Privacy

Permissions: `storage`, `alarms`, `idle`. The extension counts open tabs but **can't see their URLs or titles** (it doesn't request the `tabs` permission). Nothing leaves your browser.

## Under the hood

- Manifest V3. The service worker sleeps, so nothing ticks in the background: the state stores a timestamp and is recalculated on every event (`state.js`).
- The frog is drawn procedurally on `<canvas>` (`frog.js`): eyelids, brows and mouth are parameters, so every mood is a different face without any sprite sheets.
- UI in English and Russian (`_locales/`).

## License

MIT
