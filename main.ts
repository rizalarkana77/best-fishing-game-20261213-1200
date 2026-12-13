// Build entrypoint for "Dawnlight Angler — The Gilded Catch".
//
// The job here is deliberately small: clear the output folder, copy the
// static game and its screenshots into it, then let the vendored
// make.fun library describe that output as a dossier JSON. It runs
// directly under Node 22 (`node main.ts`) using only the standard
// library plus the vendor module shipped in this repo.

import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildDossier } from './vendor/makefun-game.ts';

// Resolve the repo from this file's own location rather than the
// caller's working directory, so the build is correct from anywhere.
const repoDir = dirname(fileURLToPath(import.meta.url));

// The runner may redirect output through the environment; /output is
// the make.fun convention when it does not.
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Create the output folder and empty it first, so no stale file from
// an earlier build can slip into this entry.
mkdirSync(outputDir, { recursive: true });
for (const entry of readdirSync(outputDir)) {
  rmSync(join(outputDir, entry), { recursive: true, force: true });
}

// The entry is exactly two folders: the playable game and its shots.
cpSync(join(repoDir, 'game'), join(outputDir, 'game'), { recursive: true });
cpSync(join(repoDir, 'screenshots'), join(outputDir, 'screenshots'), {
  recursive: true,
});

// buildDossier enforces the size/file-count limits and returns ready
// JSON bytes, which are written out untouched.
const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);

console.log(`Dawnlight Angler: build written to ${outputDir}`);
