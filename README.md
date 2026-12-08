# F2L Coach

Aplikacja dla trenera speedcubingu: pomiar czasów etapów krzyża i F2L na żywo, z klawiatury. Siostrzany projekt [CFOP Driller](https://cfopdriller.grzegorzpacewicz.pl).

Adres: https://f2lcoach.grzegorzpacewicz.pl

## Funkcje
- Dwa tryby: **Cross** (sam krzyż) i **F2L** (cross, 1., 2., 3., 4. para)
- Klawiatura: `Spacja` — start i koniec kolejnego etapu, `Enter` — koniec ułożenia, `Esc` — przerwanie bez zapisu; po ułożeniu `O` / `2` / `D` — OK / +2 / DNF, `Del` — usuń, `N` — nowy scramble
- Scramble losowo-stanowe (min2phase): **krótki** (od ułożonego krzyża w trybie Cross, od ułożonego F2L w trybie F2L) albo **pełny**; wybór długości optymalnego krzyża
- Optymalny krzyż (w F2L także XCross) widoczny tylko dla trenera
- **Okno ucznia** — osobne okno z samym scramblem do przechwycenia w OBS (synchronizacja przez BroadcastChannel)
- Statystyki: ułożenia, +2, DNF, średnia, SD, single/mo3/ao5/ao12 (zasady WCA); etapy i sumy (cross + 1 para … F2L): ostatni, średnia, ao5, najlepszy
- Sesje (np. jedna na ucznia), eksport sesji do Excela
- Dane w przeglądarce (IndexedDB), działa offline (PWA)

## Uruchomienie lokalne
```bash
npx serve .
```

## Changelog

### v1.1 (2026-12-08)
- Jasne tło (widok trenera i okno ucznia; okno ucznia: klik = ciemne tło)

### v1.0 (2026-12-08)
- Pierwsza wersja
