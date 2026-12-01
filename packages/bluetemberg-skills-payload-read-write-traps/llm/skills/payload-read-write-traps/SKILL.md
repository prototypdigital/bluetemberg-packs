---
name: payload-read-write-traps
description: Preflight for any live Payload CMS read or write, and before reporting a count or gap drawn from one. Every trap here returns HTTP 200 with plausible but wrong data and no error.
---

# Payload read/write traps

Payload's default-shaped read is often the wrong read, and it fails silently. Each trap below returns **200 with no error**, so the failure surfaces as a confident false report ("12 locales are untranslated", "nothing references this form") rather than a stack trace.

> A count is only evidence if a differently shaped read agrees with it. `0` and `0/0` most often mean **the check never ran**, not that there is nothing to find.

## When to use

- Before a REST, MCP or local-API read whose result will become a claim.
- Before any write to a collection that is both versioned (drafts) and localized.
- Before a bulk loop over (document, locale) pairs.
- When two reads of the same data disagree, or a count comes back suspiciously round: `0`, or exactly `totalDocs`.
- When a publish is rejected, a link or button is missing from a render, or a redirect does nothing.

## When NOT to use

- Application reads that already resolve the locale from the route segment: correct by construction.
- Non-Payload work: UI, build config, tests with no live call.
- Deciding *what* content should change. This is about trusting what you read.

## Reads

1. **Always pass an explicit locale** (`?locale=<code>` over REST, `locale` in the local API). Omitting it leaves localized fields `undefined` *and* can make an unlocalized relationship read `null`: a plausible wrong value that a "fill the nulls" script will happily overwrite.
2. **A read with no locale resolves to the default locale.** Any access control or tool that scopes documents by the active locale or tenant then hides every other locale's or tenant's documents. That is not a stale database. Pass `locale=all` or a concrete locale.
3. **No `draft=true` reads the published version.** For a document never published in that locale, every localized field comes back `null`, and with `localization.fallback: false` there is no fallback either. That is indistinguishable from "never translated". The admin shows the **draft**: if an editor says the copy is there, they are right.
4. **Nested `select` must be bracketed.** `select[content][model]=true` works; the dotted `select[content.model]=true` returns 200 and omits the field from *every* document. Top-level selects are unaffected.
5. **Globals invent defaults.** `afterRead` substitutes `defaultValue` wherever the stored value is `undefined`, so a concrete-locale read of an untranslated global returns the defaults, not blanks, including through `payload.findGlobal`. Diff on `locale=all`; clear a field with `null`, never `""`.
6. **An unfiltered `find` with a `limit` returns whatever slice the database hands back first.** A reverse lookup built as "read up to `limit: 100` documents, then filter in JS" silently misses every match once the collection outgrows the limit. A `beforeDelete` guard written this way will find zero references to a document that many others point at, and let the delete through. **Filter server-side with `where` on the field**, including a localized field: `where` matches any locale holding the value and returns the matching documents with their full per-locale map. (`limit` and `totalDocs` count documents, not locale rows, at `locale: 'all'`.)

## Writes

1. **A published (non-draft) PATCH merges onto the latest *version*, not the published row.** Localized fields are re-seated per locale and stay safe; **unlocalized fields are taken from the latest draft** and go live in every locale. Write drafts, or verify the base version first.
2. **A `beforeChange` hook runs on every write, not only when its own field changes.** A two-field SEO patch can rewrite slugs through a slug-sync hook. Predict hook side effects at plan time and guard the hook on the field it owns; an `afterChange` check can only report the damage.
3. **Never write two locales of the same document in parallel.** Each draft update reads the latest version, merges one locale and writes a new full version, so concurrent writes silently lose the earlier one. Group writes by document id, run each document's locales **sequentially**, parallelize only **across** documents, then read every written field back.
4. **A partial write to a global does not drop omitted fields.** So read-merge-write-the-whole-document is actively harmful: it echoes the invented defaults described under Reads back as real stored values. Patch only what changed.

## Publish and render

1. **`Value must be unique` on publish usually points at a different document.** The unique index (for example on `(slug, _locale)`) lives on the published table; drafts are unconstrained, so a perfect draft in every locale can still fail. A trashed document is a soft delete and keeps owning the slug. Only a hard delete or a slug change frees it.
2. **An unresolved link reference removes the whole link.** In link components shaped like the Payload website template's `CMSLink`, a reference to a document with no slug in that locale, or one that is draft-only, resolves to no href and renders nothing: no broken `/undefined`, just a missing button. The inverse also holds: a resolving reference renders, so "is it a custom URL" is the wrong test for "does this slot render today".
3. **A redirect to a document does nothing until that document is published in that locale.** Check the status code your redirect handler actually sends (often 307) before arguing about link equity.

## Before reporting a result

- [ ] Every read named its locale (and `draft=true` when drafts matter).
- [ ] Any count or "none found" was confirmed by a second, differently shaped read (`where` filter vs list, REST vs local API, `locale=all` vs a concrete locale).
- [ ] Writes to one document's locales ran sequentially, and every written field was read back.
- [ ] Hooks on the written collection were checked for side effects on fields you did not touch.

## Provenance

Generalised from a Prototyp client repository's incident-driven checklist (Payload 3 with the Postgres adapter, multi-locale, drafts on). Each trap came from a real incident; project-specific collection names and ticket references were removed.
