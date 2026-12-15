# Test the answer as well as the hook

Wiki: [[SL Bench]], [[SL Session text]]

- Check rule precedence with short real prompts. Before the exception in
  `rules/answering.md`, both "table" and "table of results" got one-line
  replies. With the exception first, both produced tables. A yes/no control
  still returned "Yes." and a summary stayed on one line. Check a fresh
  session too: correct startup text alone does not prove compliance.
- Use `bench/history.mjs` to choose cases, not to declare savings. Check
  source type and session concentration before generalizing. All 15 large
  reads in the first sample came from one session. [[history-profile]]
- Exact reconstruction in `bench/log-replay.mjs` proves no text was lost,
  not that the model can follow references. Keep the same prompts, model
  and settings, change one field at a time, and score against independent
  answers. Include the smaller model: Luna missed events the default model
  tracked. Keep severity and worker IDs visible. [[large-reads]]
- Report tokenizer, sample and scope. The 16.7% reduction applies to three
  real log inputs, not total spend. The 11/12 versus 8/12 accuracy result
  used two anonymized probes; repeat before claiming an accuracy gain.
