#!/usr/bin/env node
// Runs every pack eval (packages/*/eval/promptfooconfig.yaml) and writes
// evals/results/<pack>.json plus the summary table in evals/RESULTS.md.
//
//   node evals/run.mjs                 # all packs, N from EVAL_REPEAT (default 10)
//   node evals/run.mjs rules-typescript skills-patterns   # a subset (name suffix match)
//   EVAL_DRY_RUN=1 node evals/run.mjs  # echo provider: checks configs load, costs nothing
//
// Needs ANTHROPIC_API_KEY (or an `ant auth login` profile) for a real run.
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const PROMPTFOO = "promptfoo@0.126.0";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const RESULTS_DIR = join(ROOT, "evals", "results");
const REPEAT = Number(process.env.EVAL_REPEAT || 10);
const DRY_RUN = process.env.EVAL_DRY_RUN === "1";

function packsWithEvals(filters) {
  return readdirSync(join(ROOT, "packages"))
    .filter((pack) =>
      existsSync(join(ROOT, "packages", pack, "eval", "promptfooconfig.yaml")),
    )
    .filter(
      (pack) => filters.length === 0 || filters.some((f) => pack.endsWith(f)),
    )
    .sort();
}

function runPack(pack) {
  const config = join("packages", pack, "eval", "promptfooconfig.yaml");
  const out = join(RESULTS_DIR, `${pack}${DRY_RUN ? ".dry" : ""}.json`);
  const args = [
    "-y",
    PROMPTFOO,
    "eval",
    "-c",
    config,
    "-o",
    out,
    "--repeat",
    String(DRY_RUN ? 1 : REPEAT),
    "--no-cache",
    "--no-progress-bar",
    "--max-concurrency",
    "4",
  ];
  if (DRY_RUN) args.push("--providers", "echo");
  try {
    execFileSync("npx", args, {
      cwd: ROOT,
      stdio: "inherit",
      env: { ...process.env, PROMPTFOO_DISABLE_TELEMETRY: "1" },
    });
  } catch {
    // promptfoo exits non-zero when any assertion fails; the JSON is still written.
  }
  return out;
}

function summarise(pack, file) {
  const data = JSON.parse(readFileSync(file, "utf8"));
  const rows = data.results?.results ?? [];
  const arms = {};
  let cost = 0;
  for (const row of rows) {
    const label = row.prompt?.label ?? "unknown";
    arms[label] ??= { pass: 0, total: 0, errors: 0 };
    arms[label].total += 1;
    if (row.success) arms[label].pass += 1;
    if (row.error && !row.gradingResult) arms[label].errors += 1;
    cost += row.cost ?? 0;
  }
  const rate = (arm) => (arm && arm.total ? arm.pass / arm.total : NaN);
  const withRate = rate(arms["with-pack"]);
  const withoutRate = rate(arms["without-pack"]);
  return {
    pack,
    withRate,
    withoutRate,
    lift: withRate - withoutRate,
    n: arms["with-pack"]?.total ?? 0,
    errors:
      (arms["with-pack"]?.errors ?? 0) + (arms["without-pack"]?.errors ?? 0),
    cost,
  };
}

const pct = (x) => (Number.isNaN(x) ? "n/a" : `${Math.round(x * 100)}%`);

function writeTable(summaries) {
  const lines = [
    "| Pack | Runs per arm | Pass with | Pass without | Lift | Errors | Cost (USD) |",
    "| ---- | -----------: | --------: | -----------: | ---: | -----: | ---------: |",
    ...summaries.map(
      (s) =>
        `| \`${s.pack}\` | ${s.n} | ${pct(s.withRate)} | ${pct(s.withoutRate)} | ${Number.isNaN(s.lift) ? "n/a" : `${s.lift >= 0 ? "+" : ""}${Math.round(s.lift * 100)} pp`} | ${s.errors} | ${s.cost.toFixed(2)} |`,
    ),
  ];
  const file = join(ROOT, "evals", "RESULTS.md");
  const current = readFileSync(file, "utf8");
  const start = "<!-- results:start -->";
  const end = "<!-- results:end -->";
  const next = current.replace(
    new RegExp(`${start}[\\s\\S]*${end}`),
    `${start}\n${lines.join("\n")}\n${end}`,
  );
  writeFileSync(file, next);
}

mkdirSync(RESULTS_DIR, { recursive: true });
const packs = packsWithEvals(process.argv.slice(2));
const summaries = packs.map((pack) => summarise(pack, runPack(pack)));
if (!DRY_RUN) writeTable(summaries);
console.table(
  summaries.map((s) => ({
    pack: s.pack,
    with: pct(s.withRate),
    without: pct(s.withoutRate),
    lift: pct(s.lift),
    cost: s.cost.toFixed(2),
  })),
);
