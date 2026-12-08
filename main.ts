import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const DOSSIER_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function syncDirectory(src: string, dest: string): void {
  if (existsSync(dest)) {
    rmSync(dest, { recursive: true, force: true });
  }
  mkdirSync(dest, { recursive: true });
  if (existsSync(src)) {
    cpSync(src, dest, { recursive: true });
  }
}

function run(): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  syncDirectory(join(ROOT_DIR, 'game'), join(OUTPUT_DIR, 'game'));
  syncDirectory(join(ROOT_DIR, 'screenshots'), join(OUTPUT_DIR, 'screenshots'));

  try {
    const dossierBytes = buildDossier(OUTPUT_DIR, DOSSIER_CAPS);
    writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossierBytes);
  } catch (err) {
    if (err instanceof DossierError) {
      const capTag = err.limit ? ` [limit: ${err.limit}]` : '';
      console.error(`Solaris Pitch dossier error${capTag}: ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

run();
