# F2L Coach

Aplikacja dla trenera (komputer, klawiatura): pomiar etapów krzyża i F2L ucznia na żywo. Siostrzany projekt CFOP Driller (repo cfopdriller) — ten sam stack.

## Stack
- Vanilla JS/CSS/HTML, IndexedDB, localStorage, Service Worker (network-first)
- xlsx.js z CDN ładowany leniwie przy eksporcie

## Struktura
- `index.html` — widok trenera (3 kolumny: statystyki sesji / scramble + timer + etapy / statystyki etapów), modal ułożenia, modal pomocy
- `student.html` — okno ucznia: sam scramble, czcionka dopasowana do okna, jasne tło, klik = ciemne (`localStorage studentDark`); dane z `BroadcastChannel('f2lcoach')` i `localStorage studentScramble`
- `js/scrambler.js` — kopia z cfopdriller (warianty `c0` = Cross, `cf` = F2L; `generate(v, want, short)`), dodatkowo `hint.xcross` dla `cf`. Zmiany w solverze przenosić między repo
- `js/lib/min2phase.js` — solver (cs0x7f, MIT)
- `js/db.js` — IndexedDB `f2lcoach`: `sessions` {id, name, created, lastUsed}, `solves` {id, sessionId, mode, scramble, short, splits[], penalty, date, opt, xopt} (indeks `sessionId`)
- `js/stats.js` — `STAGES`, `eff` (kary, DNF = Infinity), średnie WCA, `stageTimes` / `sumTimes` (bez DNF; w ułożeniu zakończonym Enterem wcześniej ostatni zapisany etap pomijany)
- `js/app.js` — korekta etapu ±0,1 s w modalu ułożenia (`adjustSplit`, etapy niezależnie); stany `ready` → `timing` → `done`; Spacja start/split (w F2L 5. split kończy), Enter koniec, Esc przerwanie; po zakończeniu nowy scramble + publikacja do okna ucznia

## Ustawienia (localStorage)
`mode` (cross/f2l/pairs — Pary: wariant `cross` scramblera, krzyż ułożony; w `solves.mode` też `pairs`, `splits` = 4 pary), `short` (on/off), `len` (0 = losowa), `showOpt`, `session`

## Trzymanie kostki
Żółty U, zielony F, biały krzyż na dole

## Deploy
GitHub Pages + Cloudflare: `f2lcoach.grzegorzpacewicz.pl` (CNAME)

## Wydanie nowej wersji
- Wersja i data w modalu pomocy (`.version`)
- Wpis w Changelog w `README.md`
- Po zmianie pliku JS/CSS podbij `?v=N` w `index.html` i w `ASSETS` w `sw.js` (oraz `CACHE_NAME`)
