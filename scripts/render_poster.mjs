#!/usr/bin/env node
/**
 * 使用本机 Google Chrome headless 将 HTML 海报精准导出为高清 PNG 或 PDF。
 * 用法：
 *   node scripts/render_poster.mjs <input.html> <output.png|output.pdf> [--width=1080] [--height=1920] [--scale=2]
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const CHROME_CANDIDATES = [
  process.env.POSTER_CHROME_BIN,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
].filter(Boolean);

export function findChromeBin() {
  for (const bin of CHROME_CANDIDATES) {
    if (fs.existsSync(bin)) return bin;
  }
  return "";
}

export async function renderPosterHtml({
  inputPath,
  outputPath,
  width = 1080,
  height = 1920,
  scale = 2,
}) {
  const chromeBin = findChromeBin();
  if (!chromeBin) {
    throw new Error("未找到本机 Google Chrome / Chromium，可执行环境无法进行 headless 导出。");
  }
  const absIn = path.resolve(inputPath);
  if (!fs.existsSync(absIn)) {
    throw new Error(`输入 HTML 不存在: ${absIn}`);
  }
  const absOut = path.resolve(outputPath);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });

  const ext = path.extname(absOut).toLowerCase();
  const fileUrl = pathToFileURL(absIn).href;

  if (ext === ".pdf") {
    const args = [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--no-pdf-header-footer",
      `--print-to-pdf=${absOut}`,
      fileUrl,
    ];
    await execFileAsync(chromeBin, args, { timeout: 45000 });
    return { ok: true, format: "pdf", outputPath: absOut, chromeBin };
  }

  const args = [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--hide-scrollbars",
    `--window-size=${width},${height}`,
    `--force-device-scale-factor=${scale}`,
    "--virtual-time-budget=3000",
    `--screenshot=${absOut}`,
    fileUrl,
  ];
  await execFileAsync(chromeBin, args, { timeout: 45000 });
  return {
    ok: true,
    format: "png",
    outputPath: absOut,
    width,
    height,
    scale,
    chromeBin,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const argv = process.argv.slice(2);
  const positional = argv.filter((a) => !a.startsWith("--"));
  const flags = Object.fromEntries(
    argv
      .filter((a) => a.startsWith("--"))
      .map((a) => {
        const [k, v] = a.slice(2).split("=");
        return [k, v ?? "true"];
      })
  );

  if (positional.length < 2) {
    console.error(
      "用法: node scripts/render_poster.mjs <input.html> <output.png|output.pdf> [--width=1080] [--height=1920] [--scale=2]"
    );
    process.exit(1);
  }

  renderPosterHtml({
    inputPath: positional[0],
    outputPath: positional[1],
    width: Number(flags.width || 1080),
    height: Number(flags.height || 1920),
    scale: Number(flags.scale || 2),
  })
    .then((res) => console.log(JSON.stringify(res, null, 2)))
    .catch((err) => {
      console.error(err?.message || String(err));
      process.exit(1);
    });
}
