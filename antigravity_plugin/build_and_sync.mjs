import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const sharedNodeModules = path.resolve(
  repoRoot,
  "..",
  "content-factory",
  "mcp_app",
  "node_modules"
);

const nodePaths = [sharedNodeModules].filter((p) => fs.existsSync(p));
const require = createRequire(import.meta.url);
let esbuild;
for (const np of nodePaths) {
  const cand = path.join(np, "esbuild", "lib", "main.js");
  if (fs.existsSync(cand)) {
    esbuild = require(cand);
    break;
  }
}
if (!esbuild) {
  throw new Error("未找到 esbuild，请确认 ../content-factory/mcp_app/node_modules 存在。");
}

function copyRecursive(src, dst) {
  if (!fs.existsSync(src)) {
    throw new Error(`源路径不存在: ${src}`);
  }
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const ent of fs.readdirSync(src)) {
      if (ent === "__pycache__" || ent === ".DS_Store" || ent === ".git") continue;
      copyRecursive(path.join(src, ent), path.join(dst, ent));
    }
  } else {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
}

const mcpDir = path.join(__dirname, "mcp_app");
const distDir = path.join(mcpDir, "dist");
fs.mkdirSync(distDir, { recursive: true });

const css = fs.readFileSync(path.join(mcpDir, "ui", "styles.css"), "utf8");
const uiBundled = await esbuild.build({
  entryPoints: [path.join(mcpDir, "ui", "app.js")],
  bundle: true,
  minify: true,
  format: "iife",
  write: false,
  platform: "browser",
  target: ["es2022"],
  nodePaths,
});

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>海报 · 视觉设计 V1</title>
<style>${css}</style>
</head>
<body>
<div class="app-shell">
  <header class="topbar">
    <div class="brand">
      <span class="badge">海报 · 视觉设计 V1</span>
      <div id="poster-pills" class="brand"></div>
    </div>
    <button id="btn-poster-refresh" type="button">刷新状态</button>
  </header>

  <section class="skill-switch" aria-label="设计引擎选择">
    <button type="button" class="skill-card active" data-skill="canvas-design">
      <div class="skill-head">
        <span class="skill-title">🎨 canvas-design</span>
        <span class="tag-primary">Anthropic 官方 · 主推</span>
      </div>
      <div class="muted">先凝练设计哲学 .md，再结合 54 款内置字体打造博物馆级 PNG/PDF 艺术海报、活动主视觉。</div>
    </button>
    <button type="button" class="skill-card" data-skill="poster-hero">
      <div class="skill-head">
        <span class="skill-title">🖼️ poster-hero</span>
        <span class="tag-alt">open-design · 商业营销</span>
      </div>
      <div class="muted">1080×1920 竖版朋友圈营销海报（渐变 mesh + 卖点卡片 + 二维码位），适合新品发布与活动宣传。</div>
    </button>
  </section>

  <section class="composer">
    <div id="poster-presets" class="presets"></div>
    <div class="row">
      <select id="poster-ratio" aria-label="画幅选择">
        <option value="A3 竖版 PNG + PDF">A3 竖版 PNG + PDF</option>
        <option value="1080×1920 竖版 9:16">1080×1920 竖版 9:16（朋友圈）</option>
        <option value="3:4 竖版 PNG + PDF">3:4 竖版（小红书/展览）</option>
        <option value="16:9 横版主视觉">16:9 横版主视觉</option>
        <option value="1:1 方形 PNG">1:1 方形艺术卡</option>
      </select>
      <input id="poster-topic" class="grow" type="text" placeholder="输入海报主题、活动信息或产品核心卖点..." />
      <button id="btn-poster-copy" type="button">📋 复制 /canvas-design 指令</button>
      <button id="btn-poster-send" class="primary hidden" type="button">⚡ 发送给 AI 立即创作</button>
    </div>
  </section>

  <nav class="tabs">
    <button type="button" class="tab-btn active" data-tab="workspace">成品画廊与预览</button>
    <button type="button" class="tab-btn" data-tab="assets">已装技能与内置字体</button>
  </nav>

  <div id="tab-workspace" class="split">
    <aside id="poster-list" class="list-pane"></aside>
    <main id="poster-preview" class="preview-pane"></main>
  </div>

  <section id="tab-assets" class="preview-pane hidden">
    <div id="poster-assets"></div>
  </section>
</div>
<div id="toast" class="toast hidden"></div>
<script>${uiBundled.outputFiles[0].text}</script>
</body>
</html>`;

fs.writeFileSync(path.join(distDir, "app.html"), html, "utf8");
const htmlBytes = Buffer.byteLength(html, "utf8");
if (htmlBytes >= 1024 * 1024) {
  throw new Error(`app.html too large: ${htmlBytes}`);
}

const outServer = path.join(distDir, "server.cjs");
await esbuild.build({
  entryPoints: [path.join(mcpDir, "server.mjs")],
  bundle: true,
  minify: false,
  format: "cjs",
  platform: "node",
  target: ["node18"],
  outfile: outServer,
  nodePaths,
  define: {
    "import.meta.url": "import_meta_url_placeholder",
  },
  banner: {
    js: "const import_meta_url_placeholder = require('node:url').pathToFileURL(__filename).href;",
  },
});

console.log(
  `[OK] Built poster-studio: app.html (${htmlBytes} B), server.cjs (${fs.statSync(outServer).size} B)`
);

if (process.argv.includes("--sync")) {
  const upstreamDir = path.join(repoRoot, ".upstream_skills");
  const requiredSkills = ["canvas-design", "poster-hero"];
  for (const sk of requiredSkills) {
    if (!fs.existsSync(path.join(upstreamDir, sk, "SKILL.md"))) {
      throw new Error(
        `缺少上游技能 ${sk}，请先执行 bash scripts/fetch_upstream_skills.sh 拉取。`
      );
    }
  }

  const targetDir = path.join(os.homedir(), ".gemini", "config", "plugins", "poster-studio");
  if (fs.existsSync(targetDir)) {
    fs.rmSync(targetDir, { recursive: true, force: true });
  }
  copyRecursive(path.join(__dirname, "plugin"), targetDir);
  copyRecursive(distDir, path.join(targetDir, "mcp_app", "dist"));
  for (const sk of requiredSkills) {
    copyRecursive(path.join(upstreamDir, sk), path.join(targetDir, "skills", sk));
  }
  console.log(`[OK] Synced poster-studio -> ${targetDir}`);
}
