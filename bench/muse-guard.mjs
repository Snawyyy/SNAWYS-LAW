// Limit omp to fixture paths. Inference needs localhost, but reads must never fetch URLs.
import { resolve } from 'node:path';
export default function guard(pi) {
  pi.on('tool_call', ({ toolName, input }) => {
    const path = input.path || '';
    const file = path.replace(/(?::(?:raw|\d+(?:-\d*)?))+$/, '');
    const isLocal = !file.includes(':') && /^\/mock(?:\/|$)/.test(resolve(file));
    const isRead = toolName === 'read' && (isLocal || path === 'skill://snawys-law');
    // omp's freeform patch has no path field. Only the scratch src mount is writable in /mock.
    const isEdit = toolName === 'edit';
    if (!isRead && !isEdit && toolName !== 'vault_append') {
      return {
        block: true,
        reason: 'Only fixture reads, source edits and enabled vault operations allowed.',
      };
    }
  });
}
