---
description: Rebasing a branch with a Payload migration — take main's generated files, roll back and regenerate the branch migration last, and prove the snapshot matches the config.
scope: "src/migrations/**"
stacks:
  payload: ">=3 <4"
---

# Payload migration reconciliation on rebase

**Why:** `payload migrate:create` never reads the database. It diffs the **filename-newest `.json` snapshot** in the migrations directory against the schema built from the config, and commits that config-derived schema as the next snapshot. Git merges migration files by filename and most CI checks are static, so two branches can each merge cleanly with green checks and leave main with a snapshot describing a schema that never existed. The next person to run `migrate:create` then gets rename prompts for columns already dropped, and any answer emits DDL that fails on every environment.

## Rebasing a branch that carries a migration

1. **Accept main for generated files.** On conflicts in `src/migrations/index.ts`, the generated DB schema, `payload-types.ts` or the import map, take main's side. Never hand-merge them.
2. **Check before rolling back.** Run `payload migrate:status`.
   - If the branch's migration shows `Ran: No`, **skip the rollback**. There is nothing of yours to undo, and `migrate:down` would roll back main's latest batch instead.
   - `payload migrate:down` takes no name: it rolls back **every migration in the latest batch**. Run it only when the branch's migration is alone in that batch.
   - `No migrations to rollback.` is printed only when the migrations table is empty, so do not wait for it as a safety signal.
   - `Migration <name> not found locally.` means an applied migration in the latest batch has no file on this branch. Stop and report it. Stop on any other error too.
   - A migration whose `down()` refuses to run on purpose (because it cannot restore data) is not yours to force. Stop and ask; do not set an override to get past it.
3. **Delete the branch's migration files** (`.ts` and `.json`) and their entry and import in `src/migrations/index.ts`.
4. **Regenerate** types, import map and DB schema from the current config (`payload generate:types`, `payload generate:importmap`, `payload generate:db-schema`, or the repo's wrapper script).
5. **Create a fresh migration** with `payload migrate:create` and no name argument; the generated name is the convention.
6. **Keep the branch's migration last** in filename order.
7. **Stop on failure.** Report which step failed and why; do not improvise a fix.

## Before merging anything that touches `src/migrations/`

1. **`payload migrate:create` on the merge result must report "No schema changes detected."** Anything else means the branch's snapshot disagrees with the config, and whoever migrates next inherits it.
2. **The new migration's filename must sort after every existing one.** The generator stamps UTC (`new Date().toISOString()`); a repository that already holds names from a clock ahead of UTC will get a fresh name that sorts *before* main's newest, which hides the branch's own snapshot from the next `migrate:create`. Rename the `.ts` and `.json` together to a stamp that sorts last, then update the matching entry in `src/migrations/index.ts` by hand: only `migrate:create` rewrites that file, and only after it writes a new migration.
3. **`src/migrations/index.ts` lists every migration in filename order.** `payload migrate` reads the directory itself, so this file does not drive execution, but it goes stale after any rename, and repo checks commonly lint it.
4. **Round-trip `down` then `up` locally.** Generated `down()` is not always valid. A migration that creates a collection drops its tables with `CASCADE` and then drops each `_rels` table's foreign key to that collection by name; the cascade already removed them, so the rollback dies on `constraint does not exist`. Delete those drops, with a comment saying why. A broken `down()` also blocks step 2 of the rebase flow.
5. **Verify the schema by querying it** (`information_schema.columns`, constraints, enum values) on a local database, never from the `Migrated` log line, and never against a deployed environment.

## When main's snapshot is already stale

Repair it in its own PR: one migration with empty `up()`/`down()` whose committed `.json` is the config-derived snapshot, so the next migration has a truthful baseline. Do this only after introspecting a restored production database proves every difference is already applied; otherwise an empty `up()` silently swallows a real schema change. Never answer the rename prompts to get past them.

## Examples

```bash
# BAD — rolls back main's latest batch when the branch migration never ran
payload migrate:down

# GOOD — check first, roll back only your own lone migration
payload migrate:status          # branch migration: Ran: Yes, alone in the latest batch
payload migrate:down
rm src/migrations/20261201_101500_add_brand_fields.{ts,json}   # and its index.ts entry
payload generate:types && payload generate:importmap && payload generate:db-schema
payload migrate:create

# before merging, on the merge result: must print "No schema changes detected."
payload migrate:create
```
