# Large reads

Wiki: [[SL Bench]]

The 15 large reads in [[history-profile]] came from one session. Three
pasted log reads accounted for 95,002 characters, seven files for 90,369
and five web pages for 83,623. One page appeared three times across
prompts. This does not show whether the first copy was still in context.

`bench/history.mjs` previously linked by result entry (null for all 15).
The matching `callId` identifies the exact call and result instead. Use
that pair to distinguish log repetition from code that needs full context.

`bench/log-replay.mjs` replayed 139 read results: 542,781 to 522,365
characters. The three pasted log reads went from 95,002 to 74,586
(-21.5%). Two folded and both reconstructed exactly. The third stayed
verbatim because the saving was below 10%. No paid model run: these are
input characters, not billed tokens or a test of answer accuracy.

`lib/logs.mjs` matches identical messages after HH:MM:SS. The omp
`context` hook changes only the outbound copy of `.log` and pasted reads;
`:raw` bypasses it. Other hosts can pipe text to `hooks/snawys.mjs log`.

## Token and answer check

Counted the original three pasted reads locally with `gpt-tokenizer`
`o200k_base`, before and after `compactLog`: 9,900 to 6,951, 10,748 to
8,447, and 9,979 unchanged. Total 30,627 to 25,377 (-5,250, 17.1%).
These are log input tokens only, not session cost.

Two changed logs supplied event timing, order and repetition patterns.
Shifted clocks and replaced all messages with synthetic worker events,
assigning one recurring event per log as an error. Four independent
default-model completions, one per log and format, answered the same six
questions per pair: error count, first and last error time, another
worker's count and second timestamp, and worker after the final error.
Exact match against computed keys: 12/12 raw and 12/12 folded. Small
sample; not a test of diagnosis or general accuracy.

OpenAI Codex GPT-5.6 Luna, low reasoning, no tools, same two questions
in four fresh sessions: raw 6/6 and 4/6, folded 2/6 and 3/6. Both folded
answers missed the last error time and the worker immediately after it.
Lossless reconstruction does not imply equal model accuracy. Do not
recommend the current labels for Luna without retesting.

Controlled rerun on Luna low, same two probes: raw 10/12, labels alone
3/12, adding only severity and worker ID after each repeated label 12/12.
That variant took 11,289 vs 12,736 raw o200k_base tokens on synthetic
logs. `lib/logs.mjs` `compactLog` now keeps recognized severity and
worker fields beside the label. `bench/log-replay.mjs` expands from
the first occurrence, not from later field summaries.

Production replay: 139 reads, both folded logs reconstructed exactly.
Real log tokens 30,627 to 25,503 (-16.7%). Fresh Luna low run on the
same anonymized probes: raw 8/12, folded 11/12 (one worker count missed).
Variation across runs rules out claiming a general accuracy gain.
