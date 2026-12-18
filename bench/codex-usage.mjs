// node bench/codex-usage.mjs rollout.jsonl [...]. Keep reviewer files separate.
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { basename } from 'node:path';

const seen = new Set();
for (const path of process.argv.slice(2)) {
  const calls = new Map();
  const totals = new Map();
  const rows = createInterface({input: createReadStream(path), crlfDelay: Infinity});
  for await (const line of rows) {
    if (!line.trim()) continue;
    const {type, payload: p} = JSON.parse(line);
    if (type === 'token_usage_record') {
      if (!p.response_id || seen.has(p.response_id)) continue;
      seen.add(p.response_id);
      const u = p.usage;
      const sum = totals.get(p.model) ?? {uncached:0, cached:0, output:0};
      sum.uncached += u.input_tokens - u.cached_input_tokens;
      sum.cached += u.cached_input_tokens;
      sum.output += u.output_tokens;
      totals.set(p.model, sum);
    }
    if (type !== 'response_item' || !p.call_id) continue;
    if (['function_call','custom_tool_call'].includes(p.type)) {
      calls.set(p.call_id, {call:calls.size+1, tool:p.name});
    }
    if (['function_call_output','custom_tool_call_output'].includes(p.type)) {
      const entry = calls.get(p.call_id);
      if (!entry) continue;
      const parts = Array.isArray(p.output) ? p.output : [p.output];
      entry.textChars = parts.reduce((n,v) => n + (typeof v === 'string' ? v : v?.text ?? '').length, 0);
    }
  }
  const results = [...calls.values()].filter(c => c.textChars !== undefined);
  console.log(JSON.stringify({file:basename(path), modelTokens:Object.fromEntries(totals),
    results:results.length, textChars:results.reduce((sum,c)=>sum+c.textChars,0),
    largest:results.sort((a,b)=>b.textChars-a.textChars).slice(0,5)}));
}
