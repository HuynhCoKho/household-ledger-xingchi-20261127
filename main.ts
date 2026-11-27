import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-frontend.ts";

const source = fileURLToPath(new URL(".", import.meta.url));
const output = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? "/output");
if (output === resolve(source)) {
  throw new Error("Set MAKEFUN_OUTPUT_DIR to a distinct output directory.");
}

mkdirSync(output, { recursive: true });
for (const directory of ["app", "screenshots"]) {
  cpSync(resolve(source, directory), resolve(output, directory), { recursive: true });
}
const dossier = buildDossier(output, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  app_max_files: 993,
  app_max_bytes: 16777216,
});
writeFileSync(resolve(output, "dossier.json"), dossier);
