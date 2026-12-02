# DEADLOCK

A 1v1 mind-game duel arena. Six stances, blind lock-in, first to 3 of 5.
Outread your rival: Strikes break Feints, Feints bait Lunges, Guards punish
the straightforward, Breaks shatter a loaded Guard, Dashes move for free.

**Play:** https://deadlock.fayon14.workers.dev

## What's inside
- `index.html` — the whole client, one file. Practice vs THE WARDEN works
  offline; open it directly and it still plays.
- `worker.js` — Cloudflare Worker backend (classic syntax). Accounts, queue,
  WebRTC signaling with server polling fallback, moves, rounds, ELO ladder.
- `game.js`, `style.css`, `index.tmpl.html`, `build.py` — client sources and
  the build that embeds the client into both the file and the worker.
- Storage is Workers KV. Rounds and state are append-only keyed records;
  signaling uses single-writer mailbox objects; the ladder is one merged
  object. No KV list() calls anywhere, which keeps the free tier usable.

## Running the build
```
python3 build.py        # writes index.html and worker.built.js
```
Deploy `worker.built.js` as a classic Worker with a KV binding named `KV`.
