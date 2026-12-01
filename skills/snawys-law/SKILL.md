---
name: snawys-law
description: Snawy's Law - the vault rules for project notes, and for C and C++ named bools for compound conditions, one manager per concern, no exceptions or RTTI, small files, plain punctuation. Use whenever reading or writing project notes in the vault, or writing, reviewing, or refactoring C or C++ code.
---

# Snawy's Law

1. A compound `if` condition (`&&`, `||`, `?:`) goes into a named `const
   bool` first; the name replaces the comment.
2. One manager per concern, owning its own state behind a narrow interface.
   Logic that belongs inside a manager does not sit at the call site.
3. No exceptions, no RTTI (`dynamic_cast`, `typeid`). Return a status;
   `qobject_cast` is fine.
4. A file past about 400 lines holds more than one concern: split one out
   into its own manager.
5. Plain keyboard punctuation in code and comments: no em dash, en dash,
   curly quotes, or ellipsis character.

```cpp
const bool is_stream_ready = stream_ != nullptr && stream_->Ready();
if (is_stream_ready) {
```

## The vault

- Project rules, notes and lessons live in one Obsidian vault: `~/Vault`, or
  `SNAWYS_VAULT` when set.
  Not in a project CLAUDE.md: never create one or add to one.
- Layout: `Vault.md` is the map. `Projects/<name>/` or `Projects/<name>.md`
  holds one project. A folder's entry note is `Read_First.md`, or else its
  hub `<name>.md` plus any `* Rules.md` beside it. `Lessons/` holds lessons
  that hold across projects.
- A project's entry note starts with frontmatter that lists its working
  folders under `folders:`, or names one with `project: <path>`. The session
  start matches the working folder against them and puts that project's
  notes below. No match: say so
  in one line and ask which project, or offer to make one.
- Work the vault through the `vault` MCP tools, not shell commands:
  vault_projects, vault_list, vault_read (a whole note, one section, or the
  outline), vault_search, vault_backlinks, vault_create, vault_append (at
  the end of a section), vault_replace.
- Read the project's Read_First before any work, then the notes the task
  needs.
- Before writing a tool, a script or a fix, search the whole vault, every
  project, for one that already works. Reuse it or link it.
- Write as you go: a new rule, decision, finding, path or root cause goes in
  the right note when it happens, dated. A lesson another project could use
  goes in `Lessons/<topic>.md`, linking the project it came from.
- The vault is a local git repo with no remote. When the user says "done",
  commit the vault: `git -C <vault> add -A`, then one commit with a plain
  subject that says what changed in the notes, straight on `main`. No
  branches in the vault, never push.
- Note names are unique across the vault, except `Read_First` and `Home`,
  which every project has: link those by path,
  `[[Projects/<name>/Read_First|Read_First]]`.
