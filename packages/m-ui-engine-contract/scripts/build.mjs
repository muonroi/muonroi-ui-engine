// Dual ESM + CJS + types build, framework-agnostic, no bundler dependency.
// 1) tsc (tsconfig.json)            -> dist/*.js (ESM) + dist/*.d.ts
// 2) tsc --module commonjs          -> dist-cjs/*.js, renamed to dist/*.cjs
//    with relative require("...js") rewritten to require("...cjs").
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const pkgDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const tscCandidates = [
  join(pkgDir, "node_modules", ".bin", "tsc"),
  join(pkgDir, "..", "..", "node_modules", ".bin", "tsc")
];
const tsc = tscCandidates.find((p) => existsSync(p)) ?? "tsc";

function runTsc(args) {
  execFileSync(tsc, args, { cwd: pkgDir, stdio: "inherit" });
}

rmSync(join(pkgDir, "dist"), { recursive: true, force: true });
rmSync(join(pkgDir, "dist-cjs"), { recursive: true, force: true });

runTsc(["-p", "tsconfig.json"]);
runTsc([
  "-p", "tsconfig.json",
  "--module", "commonjs",
  "--moduleResolution", "node10",
  "--outDir", "dist-cjs",
  "--declaration", "false",
  "--declarationMap", "false",
  "--sourceMap", "false"
]);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

for (const file of walk(join(pkgDir, "dist-cjs"))) {
  if (!file.endsWith(".js")) continue;
  const rel = relative(join(pkgDir, "dist-cjs"), file).replace(/\.js$/, ".cjs");
  const target = join(pkgDir, "dist", rel);
  mkdirSync(dirname(target), { recursive: true });
  const code = readFileSync(file, "utf8").replace(
    /require\((["'])(\.[^"']*)\.js\1\)/g,
    "require($1$2.cjs$1)"
  );
  writeFileSync(target, code);
}
rmSync(join(pkgDir, "dist-cjs"), { recursive: true, force: true });
console.log("dual build ok: dist/*.js (ESM) + dist/*.cjs (CJS) + dist/*.d.ts");
