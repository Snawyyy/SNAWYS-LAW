# SL Recall

The vault lines given with each prompt as `path:line` leads, paths relative
to the vault named once in the header (with `: text` only when no chunk below
shows the line), built by
`recallText` in `lib/recall.mjs`.

- Corpus (`notesFor`): every line of the session project's wiki, its memory
  folder (`memory:` from the hub, else `memoryFolderFor`: a
  `Memory/<parent>-<folder>` named after the first working folder,
  compared lowercased with runs of non `a-z0-9` read as `-`), and
  `Memory/global`. Notes anywhere else never show up.
- Ranking: BM25 (`K1` 1.2, `B` 0.75) over stemmed words; each prompt word
  weighed by how much more often the vault uses it than everyday English
  (`lib/english-words.txt`), so chat like "continue" recalls nothing.
  A line's shared words must be as telling as one word found in 1% of
  the vault's lines, or in `MIN_TELLING_LINES` 14 in a smaller vault, so
  a young vault still answers one-topic prompts.
  [[recall-floor-2026-12-18]]
  Lines naming a file that matches the task get a pointer bonus; lines
  repeated across notes (page templates) are dropped. Notes the session
  start loaded whole (`loadedNotes` in `lib/law.mjs`: the Rules page and
  hub when they fit `PART_BUDGET`) still count toward word weights but
  give no leads, since the session already holds them.
  [[recall-repeats-2026-12-15]]
- When no line ranks, `isTopicPage` in `lib/recall.mjs` accepts a single
  project page whose filename and top heading both name a full-weight
  topic word, optionally after a capitalized prefix like WWW. [[topic-page]]

## Recall lead note text: 12 lines each side, 6,000 characters total by default
- Standard: CHUNK_RADIUS 12, CHUNK_BUDGET 6,000, MAX_HITS 8 and MIN_TELLING_LINES 12. Only Muse uses the smaller excerpts and symbol fallback below.
- Muse output: lines over the score floor and near the best one, at most
  `MAX_HITS` 7, `MAX_PER_NOTE` 2, each clipped to 220 characters, then
  the note text around them (`chunksOf`, `spansOf`): `CHUNK_RADIUS` 7
  lines each side, spans of one note merged, best lead first, all under
  `CHUNK_BUDGET` 5,000 characters
  ([[Memory/snawys-law/recall-chunks-2026-12-15|recall-chunks-2026-12-15]]).
- A host's notice (`isNoticeText` in `lib/learn.mjs`) gets no leads: the
  `prompt` hook returns nothing for it.
- Once per session: note text a session was shown is not sent again
  (`session.shown`, keyed by path and line text); its lead says
  `(shown earlier this session)`. A lead whose line a chunk shows gives
  its place alone, so the text is not sent twice
  ([[Memory/snawys-law/usage-2026-12-20|usage-2026-12-20]]). State: Claude Code and Codex
  `<config>/.snawys-law-recall/<session>.json`, emptied at SessionStart
  (also resume, clear, compaction); omp per extension instance.
  [[recall-repeats-2026-12-15]]
- Delivery: Claude Code `UserPromptSubmit` hook `prompt`; omp a hidden
  `snawys-law-recall` message with the prompt.
- Judge a change with `node bench/recall-check.mjs`; see why a prompt
  recalls what it does with `--explain "<prompt>"`. [[SL Bench]]

- Constants swept 2026-12-15; the 1.8.0 values held up with agents. [[recall-sweep-2026-12-15]]
Codex sets session.isCodex for shorter previews in recallText. Other hosts retain the original text.
On the muse branch, recallText closes nonempty results with a reminder to treat excerpts as evidence, stop searching when sufficient and respect write limits. [[muse-agent-bench]]
When rank finds no ordinary lead outside loaded notes, matchesSymbol in lib/recall.mjs considers only project wiki lines with backticked flags or underscore identifiers. Partial matches need a full topic word. Normal leads always win. [[muse-agent-bench]]
