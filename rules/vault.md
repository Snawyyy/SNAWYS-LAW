SNAWY'S LAW - VAULT

- Project rules, notes and lessons live in one Obsidian vault: {{VAULT}}.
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
- Note names are unique across the vault, except `Read_First` and `Home`,
  which every project has: link those by path,
  `[[Projects/<name>/Read_First|Read_First]]`.
