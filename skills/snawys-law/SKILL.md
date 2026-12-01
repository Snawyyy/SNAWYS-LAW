---
name: snawys-law
description: Snawy's Law - the vault rules for project notes, and for C and C++ named bools in if, RAII, modular managers, NASA Power of 10, Google C++ Style. Use whenever reading or writing project notes in the vault, writing, reviewing, or refactoring C or C++ code, or when a Snawy's Law lint violation is reported.
---

# Snawy's Law

Binding on all C and C++ code written in this workspace. A `hooks/hooks.json`
linter checks every file after it is written; these are the same rules, stated
in full so the code is right the first time.

## The first rule

`if` takes a named bool, never a raw expression - the name replaces the
comment.

```cpp
const bool is_stream_ready = stream_ != nullptr && stream_->Ready();
if (is_stream_ready) {
```

## Design

- RAII. The resource is acquired in a constructor and released in a
  destructor. No manual cleanup path, no `close()` anyone has to remember,
  no leak on early return.
- A file is about 400 lines, hard stop. Past that the file is holding more
  than one concern: split the extra concern into its own manager with its
  own header and source file.
- Separate modular managers. One manager per concern, owning its own state,
  reached through a narrow interface. Design them first, then use them - no
  logic loose at the call site that belongs inside a manager.

## Power of 10 (NASA JPL, trimmed)

1. No goto, setjmp/longjmp, recursion.
2. Every loop has a fixed upper bound.
3. Functions fit one page (~60 lines).
4. Two assertions per function minimum.
5. Declare data at the smallest possible scope.
6. Check every non-void return value and every parameter.
7. One level of pointer dereference, no function pointers.
8. All warnings on, all warnings fixed, static analysis clean.

## Google C++ Style

1. Headers self-contained, `#define` guard on each.
2. Include what you use, forward-declare sparingly.
3. No `using namespace` at namespace scope.
4. No non-const global variables, no dynamic initialization of statics.
5. Single-argument constructors are `explicit`.
6. Composition over inheritance, interfaces pure abstract.
7. No exceptions.
8. No RTTI / `dynamic_cast`.
9. `const` and `constexpr` wherever it holds.
10. `nullptr`, never `NULL` or `0`.
11. Ownership explicit, smart pointers over raw `new`/`delete`.
12. Inputs by value or const ref, outputs by return or pointer.
13. Names: `CamelCase` types, `snake_case` variables, `kConstant`, `member_`.
14. 80 columns, 2-space indent, no tabs.
15. Comments say why, not what; `TODO(name)`.
16. Avoid macros.
17. Prefer plain `int`, `<cstdint>` for exact widths, unsigned only for bit
    work.
18. `auto` only when it helps readability.

## What the linter catches

Tabs, over-80-column lines, raw `if` conditions, `goto`, `setjmp`/`longjmp`,
`NULL`, `using namespace` at file scope, `dynamic_cast`/`typeid`,
`throw`/`catch`, raw `new`/`delete`, `malloc`/`free`, `#pragma once`,
function-like macros, files over 400 lines, functions over 60 lines,
functions with fewer than two assertions, and fancy punctuation (em dash, en dash, curly quotes, ellipsis
character) anywhere in the file.

The rest - naming, `explicit`, const-correctness, ownership, loop bounds,
checked returns - is on you; the linter cannot see it.

## The vault

- Project rules, notes and lessons live in one Obsidian vault: `~/Vault`, or
  `SNAWYS_VAULT` when set.
  Not in a project CLAUDE.md: never create one or add to one.
- Layout: `Vault.md` is the map. `Projects/<name>/` holds one project, its
  entry note is `Read_First.md`. `Lessons/` holds lessons that hold across
  projects.
- A project's `Read_First.md` starts with frontmatter that lists its working
  folders under `folders:`. The session start matches the working folder
  against them and puts that project's Read_First below. No match: say so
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
