// Emberfall Vale — the hand-in program (Node 22, standard library only).
// The game is plain static files under game/ plus 3 or 4 screenshots
// under screenshots/. This program copies both into the output directory
// and writes /output/dossier.json with the kit's vendored library, which
// is what the gate reads. Run it locally first:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// and check that it exits 0 and the dossier matches on a second run.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for a game entry: the dossier text budget, the
// screenshot count and size, and the game/ tree limits. buildDossier
// enforces them; the report below names every breach it can see.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function countTree(root: string): { entries: number; bytes: number; problems: string[] } {
  let entries = 0;
  let bytes = 0;
  const problems: string[] = [];
  const walk = (dir: string, rel: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const childRel = rel === '' ? entry.name : `${rel}/${entry.name}`;
      entries += 1;
      if (Buffer.byteLength(childRel) > 1000) {
        problems.push(`game/${childRel}: path is over 1000 bytes`);
      }
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full, childRel);
      else if (entry.isFile()) bytes += lstatSync(full).size;
      else problems.push(`game/${childRel}: not a plain file or directory`);
    }
  };
  walk(root, '');
  return { entries, bytes, problems };
}

function describeRefusal(err: Error): string {
  const lines: string[] = [`main.ts: dossier refused: ${err.message}`];
  const gameDir = join(outDir, 'game');
  if (existsSync(gameDir)) {
    const tree = countTree(gameDir);
    if (tree.entries > 993) lines.push(`  game/ has ${tree.entries} entries (max 993)`);
    if (tree.bytes > 50331648) lines.push(`  game/ totals ${tree.bytes} bytes (max 50331648)`);
    lines.push(...tree.problems.slice(0, 5).map((p) => `  ${p}`));
    if (!existsSync(join(gameDir, 'index.html'))) lines.push('  game/index.html is missing');
  } else {
    lines.push('  game/ is missing from the output');
  }
  const shotsDir = join(outDir, 'screenshots');
  if (existsSync(shotsDir)) {
    const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
    if (shots.length > 4) lines.push(`  screenshots/ has ${shots.length} files (max 4)`);
    for (const name of shots) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > 262144) lines.push(`  screenshots/${name} is ${size} bytes (max 262144)`);
      const head = readFileSync(join(shotsDir, name)).subarray(0, 3);
      const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e;
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) lines.push(`  screenshots/${name} is neither PNG nor JPEG`);
    }
  } else {
    lines.push('  screenshots/ is missing from the output');
  }
  return lines.join('\n');
}

mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  // The grader runs this program twice and demands identical bytes, so
  // prove it here: build the dossier a second time and compare. The
  // library reads only the files on disk, so a mismatch would mean a
  // file changed under us between the two builds.
  const dossierAgain = buildDossier(outDir, caps);
  if (!Buffer.from(dossierAgain).equals(Buffer.from(dossier))) {
    console.error('main.ts: dossier is not deterministic: two builds differ');
    process.exitCode = 1;
  } else {
    console.log(`main.ts: wrote ${join(outDir, 'dossier.json')} (${dossier.length} bytes, deterministic)`);
  }
} catch (err) {
  if (err instanceof DossierError) {
    console.error(describeRefusal(err));
    process.exitCode = 1;
  } else {
    throw err;
  }
}
