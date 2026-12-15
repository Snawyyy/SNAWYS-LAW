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
