import { build } from "esbuild";
import { cpSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const requireBanner = {
  js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
};

await build({
  entryPoints: ["src/main.ts"],
  outfile: "dist/server.js",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  banner: requireBanner,
});

// The local Bazaar mock (bazaar-dev), bundled so the plugin needs no npm install.
// It serves its dashboard from ./frontend next to itself, so copy that along.
const mockDir = dirname(createRequire(import.meta.url).resolve("@bzr/bazaar-mock/package.json"));
await build({
  entryPoints: [join(mockDir, "dist/mock.js")],
  outfile: "dist/mock.js",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  banner: requireBanner,
});
rmSync("dist/frontend", { recursive: true, force: true });
cpSync(join(mockDir, "dist/frontend"), "dist/frontend", {
  recursive: true,
  filter: (src) => !src.endsWith(".tsbuildinfo"),
});
cpSync(join(mockDir, "LICENSE"), "dist/mock.LICENSE");
