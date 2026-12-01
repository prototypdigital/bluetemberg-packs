# Pack evals

Does a pack change what a current model writes? Each evaluated pack has a
[promptfoo](https://promptfoo.dev) config at `packages/<pack>/eval/promptfooconfig.yaml`
that runs the same fixture task twice per repetition:

- **with-pack**: the system prompt carries the pack's whole `llm/` content, every
  rule, agent or skill file with frontmatter, the way an installed pack sits in a
  project ([`prompts/with-pack.json`](prompts/with-pack.json), loaded by
  [`lib/load-pack.cjs`](lib/load-pack.cjs))
- **without-pack**: the same system prompt minus the pack
  ([`prompts/without-pack.json`](prompts/without-pack.json))

Each test is scored only by deterministic `javascript` assertions (regex and
string checks on the reply or its fenced code). No model grades anything. A
run passes when every assertion in its test passes. **Lift** is the with-pack
pass rate minus the without-pack pass rate, in percentage points.

## Method

| | |
| --- | --- |
| Model | `claude-sonnet-5-5` ([`provider.yaml`](provider.yaml)); API-default effort (`high`) and adaptive thinking, `max_tokens` 8000. promptfoo omits `temperature`, which this model rejects |
| promptfoo | 0.126.0, pinned in [`run.mjs`](run.mjs) and run through `npx` (not a dependency) |
| N | `EVAL_REPEAT`, default 10 repetitions per arm per test |
| Fixtures | one task per pack (two for `rules-devops` and `rules-security`): 45 tests, 90 calls per repetition |
| Assertions | 2 to 4 per test, each named by `metric`, each checked against a hand-written compliant and non-compliant reply before it was committed |
| Packs | 43 of 73: every pack classified generic or borderline below. The 30 org- or version-specific packs are kept without an eval |

What this does **not** measure:

- **Single reply, no tools.** Agent loops, running commands (`git log`, `terraform plan`, `npm audit`), multi-turn refinement and token drift over a long session are out of reach. Those configs test the output format and decision rules instead.
- **Regex sees words, not quality.** A few assertions match vocabulary (`rules-agent-memory`, `agents-code-reviewer` praise, `agents-docs-maintainer` follow-ups) and are the weakest signals here.
- **A 0 % / 0 % result is not "no lift".** It can mean the model skipped the asked-for format in both arms. Look at the per-metric breakdown in `evals/results/<pack>.json` before cutting a pack on that basis.
- **One model, one date.** Re-run when the default model changes.

## Running it

```bash
# free: echo provider, checks every config loads and both arms render
EVAL_DRY_RUN=1 node evals/run.mjs

# paid: needs ANTHROPIC_API_KEY (or an `ant auth login` profile)
node evals/run.mjs                      # all 43 packs, N=10
EVAL_REPEAT=5 node evals/run.mjs        # a cheaper first pass
node evals/run.mjs rules-typescript skills-patterns   # a subset (pack-name suffix)
```

`run.mjs` writes `evals/results/<pack>.json` (gitignored: full model output) and
the summary table in [`RESULTS.md`](RESULTS.md).

## Cost

Measured from the dry run: ~133k input tokens and 90 calls per repetition across
all 43 packs. Output is an assumption (code plus adaptive thinking at `high`
effort): 2,500 tokens per call, range 1,500–5,000. At $2 / $10 per million
input / output tokens for `claude-sonnet-5-5`:

| N | Calls | Input | Output (est.) | Estimated cost |
| -: | ----: | ----: | ------------: | -------------: |
| 1 | 90 | 0.13M | 0.23M | ~$2.50 ($1.60–$4.80) |
| 5 | 900 | 0.67M | 1.1M | ~$13 ($8–$24) |
| 10 | 1,800 | 1.3M | 2.3M | ~$25 ($16–$48) |

promptfoo reports the real cost per pack in `RESULTS.md` after a run.

## Classification (2026-12-01)

Machine-readable in [`classification.json`](classification.json).

### Evaluated: clearly generic (24)

| Pack | Why | Tests |
| ---- | --- | ----: |
| `bluetemberg-rules-typescript` | Small functions, early returns, no any, no console.log. | 1 |
| `bluetemberg-rules-testing` | Standard test hygiene. | 1 |
| `bluetemberg-rules-accessibility` | WCAG basics. | 1 |
| `bluetemberg-rules-devops` | Docker/Terraform/K8s/Helm/shell best practice. | 2 |
| `bluetemberg-agents-a11y-specialist` | Generic specialist persona. | 1 |
| `bluetemberg-agents-ansible-specialist` | Generic specialist persona. | 1 |
| `bluetemberg-agents-backend-specialist` | Generic specialist persona. | 1 |
| `bluetemberg-agents-code-reviewer` | Generic specialist persona. | 1 |
| `bluetemberg-agents-devops-specialist` | Generic specialist persona. | 1 |
| `bluetemberg-agents-docs-maintainer` | Generic specialist persona. | 1 |
| `bluetemberg-agents-frontend-specialist` | Generic specialist persona. | 1 |
| `bluetemberg-agents-infrastructure-specialist` | Generic specialist persona. | 1 |
| `bluetemberg-agents-kubernetes-specialist` | Generic specialist persona. | 1 |
| `bluetemberg-agents-security-specialist` | Generic specialist persona. | 1 |
| `bluetemberg-agents-sre-specialist` | Generic specialist persona. | 1 |
| `bluetemberg-agents-test-specialist` | Generic specialist persona. | 1 |
| `bluetemberg-skills-api-design` | REST naming, pagination, error contracts. | 1 |
| `bluetemberg-skills-ci-cd-best-practices` | SHA pinning, caching, OIDC. | 1 |
| `bluetemberg-skills-code-review` | Severity-tiered review. | 1 |
| `bluetemberg-skills-infrastructure-drift-check` | terraform plan before merge. | 1 |
| `bluetemberg-skills-patterns` | Reuse existing patterns. | 1 |
| `bluetemberg-skills-react-patterns` | Composition, co-location, hook extraction. | 1 |
| `bluetemberg-skills-security-audit` | OWASP triage. | 1 |
| `bluetemberg-skills-stack-change-review` | Infra diff risk review. | 1 |

### Evaluated: borderline (19)

| Pack | Why | Tests |
| ---- | --- | ----: |
| `bluetemberg-rules-git` | Branch-naming and PR policy is org-specific; pre-commit-checks and git-move are generic. | 1 |
| `bluetemberg-rules-docs` | docs-parity is policy; mermaid-over-ASCII is a preference a model may not follow by default. | 1 |
| `bluetemberg-rules-security` | Mix of generic advice and specific facts (Drizzle sql.raw, NestJS whitelist, never-read-env policy). | 2 |
| `bluetemberg-rules-pr-links` | Formatting policy (full URLs) a model may not follow by default. | 1 |
| `bluetemberg-rules-evidence` | Reporting discipline; partly generic, partly process. | 1 |
| `bluetemberg-rules-agent-memory` | Design checklist for agent memory; may or may not change output. | 1 |
| `bluetemberg-rules-context-engineering` | Prompt-structure advice current models largely follow already. | 1 |
| `bluetemberg-rules-design-craft` | Anti-stock UI process; changes output only if the model would otherwise default. | 1 |
| `bluetemberg-skills-design-system` | shadcn/Radix reuse convention; common but not universal. | 1 |
| `bluetemberg-skills-visual-direction` | Process (3 options, banned-moves list) rather than facts. | 1 |
| `bluetemberg-skills-design-critique` | Critique lenses + impact-ranked output format. | 1 |
| `bluetemberg-skills-figma-to-code` | Section-by-section build process. | 1 |
| `bluetemberg-agents-design-engineer` | Design-engineer agent built on the design-craft rules. | 1 |
| `bluetemberg-skills-sub-agent-design` | Typed contracts for multi-agent systems. | 1 |
| `bluetemberg-agents-agentic-specialist` | Agentic-systems specialist. | 1 |
| `bluetemberg-skills-workspace-hygiene` | Pre-commit scope audit checklist. | 1 |
| `bluetemberg-skills-docs-upkeep` | Same-task docs updates. | 1 |
| `bluetemberg-skills-migration-safety` | Zero-downtime migration checklist (expand/contract, lock analysis). | 1 |
| `bluetemberg-skills-rollback-plan` | Rollback-plan gate for risky merges. | 1 |

### Not evaluated: org- or version-specific (30)

| Pack | Why |
| ---- | --- |
| `bluetemberg-guardrails-git` | Enforcement hook (blocks non-conventional worktree branch names); behaviour, not advice. |
| `bluetemberg-rules-nextjs` | Next 15/16 facts: params is a Promise, NEXT_PUBLIC_* build-time inlining, force-static ISR convention. |
| `bluetemberg-skills-nextjs-caching` | Next.js cache API specifics and the house ISR cache-handler setup. |
| `bluetemberg-rules-payload` | Payload 3 house conventions (field builders, composable access, revalidation hooks). |
| `bluetemberg-skills-payload-blocks` | House block registry convention. |
| `bluetemberg-skills-payload-cache-revalidation` | House cacheTags source-of-truth convention. |
| `bluetemberg-skills-payload-migrations` | Payload migration workflow with the paired snapshot rule. |
| `bluetemberg-agents-payload-specialist` | Payload CMS specialist tied to the house conventions above. |
| `bluetemberg-rules-skeletor-authoring` | @prototyp/skeletor internals; no public training data. |
| `bluetemberg-rules-skeletor-consumer` | @prototyp/skeletor consumer API; no public training data. |
| `bluetemberg-skills-skeletor-authoring` | Skeletor scaffolds. |
| `bluetemberg-agents-skeletor-specialist` | Skeletor specialist. |
| `bluetemberg-skills-pr-review-loop` | Local hook wiring for comment-only PR review; process, not advice. |
| `bluetemberg-agents-pr-reviewer` | Headless reviewer the pr-review-loop hook invokes. |
| `bluetemberg-skills-session-retrospective` | Deterministic jq transcript analysis; tooling. |
| `bluetemberg-agents-session-auditor` | Transcript auditor the retrospective uses. |
| `bluetemberg-rules-i18n` | next-intl + Payload localisation house conventions. |
| `bluetemberg-rules-tailwind` | House Tailwind v4 tokens, fl-* fluid utilities, cssVariables.js breakpoints. |
| `bluetemberg-skills-orval-openapi` | House build:api pipeline and fetch mutator. |
| `bluetemberg-skills-k6-load-testing` | House k6 layout (shared config/requests libs, baseline thresholds). |
| `bluetemberg-skills-integration-safety` | House helpers (getRequiredEnv, best-effort analytics wrappers). |
| `bluetemberg-skills-web-performance` | Ships a Lighthouse A/B runner script; tooling. |
| `bluetemberg-skills-create-agent` | Bluetemberg authoring format; the model cannot infer it. |
| `bluetemberg-skills-create-pack` | Bluetemberg pack layout and catalog registration. |
| `bluetemberg-skills-create-rule` | Bluetemberg rule format. |
| `bluetemberg-skills-create-skill` | Bluetemberg skill format. |
| `bluetemberg-skills-config-echo` | Verifies Bluetemberg-synced config is loaded; tool-specific. |
| `bluetemberg-rules-llm-api-product` | Dated facts (model IDs, pricing, usage-object fields); must be kept current, not cut. |
| `bluetemberg-rules-commit-attribution` | Org policy that reverses a default (agents add attribution trailers unless told not to). |
| `bluetemberg-skills-talk-deck` | House Slidev scaffold and figure pipeline. |
