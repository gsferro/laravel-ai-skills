// Grava art/fluxo/fluxo-interativo.html em vídeo (MP4) e GIFs, um por cenário.
//
// Pré-requisitos: Node 18+, Google Chrome instalado e ffmpeg no PATH.
// O playwright-core não é dependência do repositório; instale-o fora dele:
//   npm i --prefix /tmp/pw playwright-core@1.48.2
//   npx --prefix /tmp/pw playwright-core install ffmpeg   # o recordVideo usa o ffmpeg do Playwright
//   PW_DIR=/tmp/pw node art/fluxo/gravar.mjs            # todos os cenários
//   PW_DIR=/tmp/pw node art/fluxo/gravar.mjs completo   # só um
//
// Saída em art/fluxo/: fluxo-{cenario}.gif, fluxo-todos-os-cenarios.mp4 (os nove cenários em sequência).
// Os .webm intermediários ficam em art/fluxo/.tmp/ e podem ser apagados.

import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(resolve(process.env.PW_DIR || process.cwd()), "noop.js"));
const { chromium } = require("playwright-core");

const W = 1120, H = 720;
const GIF_W = 880, GIF_FPS = 7, GIF_SPEED = 1.8; // GIF acelerado para caber no README
const page = pathToFileURL(join(here, "fluxo-interativo.html")).href;
const tmp = join(here, ".tmp");
mkdirSync(tmp, { recursive: true });

const ff = (...args) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: "inherit" });

const browser = await chromium.launch({ channel: "chrome" });
const probe = await browser.newPage();
await probe.goto(page);
const todos = await probe.evaluate(() => window.__cenarios.map(c => c.id));
await probe.close();
const alvo = process.argv.slice(2).length ? process.argv.slice(2) : todos;

const mp4s = [];
for (const id of alvo) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, colorScheme: "light", deviceScaleFactor: 1,
    recordVideo: { dir: tmp, size: { width: W, height: H } } });
  const p = await ctx.newPage();
  const erros = [];
  p.on("pageerror", e => erros.push(String(e)));
  p.on("console", m => { if (m.type() === "error") erros.push(m.text()); });
  await p.goto(`${page}?cenario=${id}&gravar=1&tema=light`);
  await p.waitForFunction(() => window.__fim === true, null, { timeout: 15 * 60 * 1000, polling: 250 });
  await p.waitForTimeout(1200);
  const video = p.video();
  await ctx.close();
  const webm = await video.path();
  if (erros.length) throw new Error(`${id}: erros no console\n${erros.join("\n")}`);

  const mp4 = join(tmp, `${id}.mp4`);
  // corta o primeiro meio segundo (página carregando)
  ff("-ss", "0.5", "-i", webm, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "slow", "-crf", "24", "-r", "30", "-movflags", "+faststart", mp4);
  mp4s.push(mp4);

  const gif = join(here, `fluxo-${id}.gif`);
  const vf = `setpts=PTS/${GIF_SPEED},fps=${GIF_FPS},scale=${GIF_W}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`;
  ff("-i", mp4, "-vf", vf, "-loop", "0", gif);
  console.log(`ok ${id}`);
}
await browser.close();

if (alvo.length === todos.length) {
  const lista = join(tmp, "lista.txt");
  writeFileSync(lista, mp4s.map(f => `file '${f.replace(/\\/g, "/")}'`).join("\n"));
  ff("-f", "concat", "-safe", "0", "-i", lista, "-c", "copy", "-movflags", "+faststart", join(here, "fluxo-todos-os-cenarios.mp4"));
  console.log("ok fluxo-todos-os-cenarios.mp4");
}
if (existsSync(tmp) && process.env.MANTER_TMP !== "1") rmSync(tmp, { recursive: true, force: true });
