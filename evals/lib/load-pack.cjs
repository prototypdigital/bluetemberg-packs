// promptfoo var loader: returns the full llm/ content of the pack named by
// the `pack_dir` var, concatenated the way an installed pack would sit in a
// project (every rule, agent and skill file, frontmatter included).
const { readdirSync, readFileSync, statSync } = require("node:fs");
const { join, relative, resolve } = require("node:path");

const REPO_ROOT = resolve(__dirname, "..", "..");

function listMarkdown(dir) {
  return readdirSync(dir)
    .sort()
    .flatMap((name) => {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) return listMarkdown(full);
      return name.endsWith(".md") ? [full] : [];
    });
}

module.exports = function loadPack(_varName, _prompt, otherVars) {
  const packDir = otherVars && otherVars.pack_dir;
  if (!packDir) return { error: "load-pack: set the pack_dir var" };

  const llmDir = join(REPO_ROOT, packDir, "llm");
  const sections = listMarkdown(llmDir).map(
    (file) =>
      `<file path="${relative(llmDir, file)}">\n${readFileSync(file, "utf8").trim()}\n</file>`,
  );
  return { output: sections.join("\n\n") };
};
