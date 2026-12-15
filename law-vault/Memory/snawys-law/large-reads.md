# Large reads

Wiki: [[SL Bench]]

The 15 large reads in [[history-profile]] came from one session. Three
pasted log reads accounted for 95,002 characters, seven files for 90,369
and five web pages for 83,623. One page appeared three times across
prompts. This does not show whether the first copy was still in context.

`bench/history.mjs` previously linked by result entry (null for all 15).
The matching `callId` identifies the exact call and result instead. Use
that pair to distinguish log repetition from code that needs full context.
