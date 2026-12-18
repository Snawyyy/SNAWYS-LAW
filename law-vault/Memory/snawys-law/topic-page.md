# Finding a feature by title

Wiki: [[SL Recall]]

"lets work on the clouds today." in World Wide Web gave no leads even
after vault selection was fixed. In lib/recall.mjs, rank counted cloud
as a full topic but its frequency across the wiki put the evidence at
4.3, below the rarity cutoff. The Kettle alarm prompt failed the same way.
isTopicPage now lets one matching wiki title through when no line ranks.

2026-12-18, bench/recall-check.mjs with SNAWYS_VAULT set to the shared
vault, from the plugin checkout. Original suite 79/102 facts in recall
before and 80/102 after, from the alarm probe. The new clouds probe
adds 0/2 before and 2/2 after. Total 82/104 after, zero noisy probes
on both runs. In Codex the default vault path was missing and the MCP
server used the plugin cache as cwd. See [[SL Vault MCP server]].
