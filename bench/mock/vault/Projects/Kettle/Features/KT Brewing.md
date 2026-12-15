# KT Brewing

How long each tea steeps. `src/brew.js`.

- Base steep times (`STEEP_SECONDS`): green 120 s, white 150 s, oolong
  180 s, black 240 s, herbal 300 s.
- `steepSeconds` throws on an unknown tea kind; `kettle list` shows the
  known ones.
- Strength (`--strong`, `--mild`) changes the time; see the code.
