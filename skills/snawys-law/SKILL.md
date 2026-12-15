---
name: snawys-law
description: Snawy's Law - the vault rules for project notes, memory, lessons and docs. Use whenever reading or writing project notes in the vault.
---

# Snawy's Law

## The vault

- Project rules, memory, lessons and docs live in one Obsidian vault, Claude
  Brain: `SNAWYS_VAULT`, or `~/Vault` when unset. Not in a project
  CLAUDE.md: never create one or add to one.
- Layout. `Start Here.md` explains it; `Index.md` lists every project with
  its working folder.
  - `Projects/<name>.md`: one project's rules, its working folder in the
    frontmatter as `project: "<path>"`.
  - `Projects/<Name>/`: a project wiki. The hub `<Name>.md` holds the
    `project:` path and links every page. `<P> Rules.md` holds the rules,
    `<P> Updates.md` the changes by day, newest first, `<P> Roadmap.md` the
    planned work and known issues, and one page per feature. Page names
    start with the project's short prefix (`WWW Sound`) so links stay unique.
  - Each note stays near 250 lines. A note that grows past that is split
    by topic into linked pages, so a lead opens a short page, not a long
    one.
  - `Memory/<folder>/`: memory notes, one folder per project, named after
    its working folder (`gamedev-World-Wide-Web-C`), each with a `MEMORY.md`
    index. `Memory/MEMORY.md` lists the folders. `Memory/global/` holds
    lessons for every project.
  - `Docs/`: docs and research worth keeping beyond one project.
  - `Global/`: copies of the global rules, refreshed by `sync.sh`.
- The session start matches the working folder against each project's
  `project:` path and loads that project's note, or its Rules page and hub.
  No match: say so in one line and ask which project, or offer to make one.
- Each prompt comes with the vault lines that share its words, as
  `file:line` leads into the wiki and the memory notes.
- Change the vault through the `vault` MCP tools, not shell commands:
  vault_create, vault_append (at the end of a section), vault_replace. Read
  it with them (vault_read of a whole note, one section, or the outline,
  vault_search, vault_backlinks, vault_list, vault_projects) or open a
  lead's file directly. The one shell command is `sync.sh`.
- Before any work, read the project's rules (loaded at session start),
  then the notes the leads point to, then the pages the task needs. Read a
  whole `MEMORY.md` only for broad work the leads do not cover.
- Before writing a tool, a script or a fix, search the whole vault, every
  project, for one that already works. Reuse it or link it.
- Write as you go, when it happens:
  - A rule change goes in the project's note or Rules page.
  - A decision, finding, path or root cause goes in
    `Memory/<folder>/<slug>.md`, with a one-line pointer in that folder's
    `MEMORY.md`. A new folder also goes in `Memory/MEMORY.md`. A lesson for
    every project goes in `Memory/global/`, linking the project it came
    from.
  - A change that lands in a wiki project goes in `<P> Updates.md`, and the
    feature page it touched gets fixed, or a new feature gets a page. A
    memory note links its page with a `Wiki: [[page]]` line.
  - Link related notes with `[[links]]`, across projects too.
- A new project note, or a change to the global rules: run `sync.sh` in the
  vault to rebuild `Index.md`.
- A repo can carry its own vault, the law vault: a `law-vault/` folder in
  the repo, used when a session works in the repo (unless `SNAWYS_VAULT`
  is set). Its hub lists `..` as the working folder and names its memory
  folder with `memory: Memory/<folder>`. It is part of the repo: commit its
  notes with the repo's own rules (a branch per change), not on the vault's
  `main`.
- The vault is a local git repo with no remote. When the user says "done",
  commit the vault: `git -C <vault> add -A`, then one commit with a plain
  subject that says what changed in the notes, straight on `main`. No
  branches in the vault, never push.
- Note names are unique across the vault: wiki pages carry the project
  prefix, memory notes a plain slug.
