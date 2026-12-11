// Emberfall Expedition — the program that hands the game in (Node 22, stdlib only).
//
// The game is plain static files under game/ (game/index.html opens in desktop
// Chrome and plays offline, no build step, no network request). This program
// copies game/ and screenshots/ from beside this file to the output directory
// (MAKEFUN_OUTPUT_DIR, or /output in the grader) and writes /output/dossier.json
// with buildDossier from the vendored make.fun library.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//   node serve.ts   # then open http://localhost:8080 to play it

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// The scorer's own caps: only text_max_bytes shapes the bytes; the rest refuse
// an entry the scorer would refuse (more than 4 screenshots or one over 256 KiB;
// more than 993 files in game/ or 48 MiB of game files, or a path under game/
// over 1000 bytes).
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function copyTree() {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
}

// A small independent scan of the copied tree, so a refusal prints every reason
// at once instead of only the first one buildDossier stops at.
function scanRefusals(dir: string): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  let entries = 0;
  let bytes = 0;
  let indexBytes = -1;
  const walk = (path: string, rel: string) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (Buffer.byteLength(childRel) > (CAPS.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
        found.push(`dossier cap: game/${childRel} is a path of ${n(Buffer.byteLength(childRel))} bytes (max ${n(CAPS.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)})`);
      }
      entries += 1;
      const child = join(path, entry.name);
      if (entry.isDirectory()) walk(child, childRel);
      else if (entry.isFile()) {
        const size = lstatSync(child).size;
        bytes += size;
        if (childRel === 'index.html') indexBytes = size;
      } else {
        found.push(`dossier: game/${childRel} is a link or special file (game/ holds plain files and directories only)`);
      }
    }
  };
  if (!existsSync(gameDir)) found.push('dossier: game/ is missing (it is a directory of static files, its index.html at its root)');
  else walk(gameDir, '');
  if (entries > (CAPS.game_max_files ?? Infinity)) {
    found.push(`dossier cap: game/ has ${n(entries)} files and directories (max ${n(CAPS.game_max_files ?? 0)})`);
  }
  if (bytes > (CAPS.game_max_bytes ?? Infinity)) {
    found.push(`dossier cap: game/'s files come to ${n(bytes)} bytes (max ${n(CAPS.game_max_bytes ?? 0)})`);
  }
  if (indexBytes === -1) found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  else if (indexBytes > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: game/index.html is ${n(indexBytes)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(CAPS.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(CAPS.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing (it holds your PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) {
      found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)}): ${shots.join(', ')}`);
    }
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const shotPath = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      if (lstatSync(shotPath).size > maxShotBytes) {
        found.push(`dossier cap: screenshots/${name} is ${n(lstatSync(shotPath).size)} bytes (max ${n(maxShotBytes)})`);
      }
      const head = Buffer.alloc(8);
      const fd = openSync(shotPath, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
      }
    }
  }
  return found;
}

copyTree();
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, CAPS));
  console.log(`dossier.json written to ${join(out, 'dossier.json')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const found = scanRefusals(out);
  console.error(`main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} ${found.length === 1 ? 'reason' : 'reasons'}):`);
  for (const line of found) console.error(`  ${line}`);
  console.error(`(buildDossier stopped at the first it met: ${err.message})`);
  process.exitCode = 1;
}
