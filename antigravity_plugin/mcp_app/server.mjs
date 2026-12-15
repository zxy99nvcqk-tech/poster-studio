import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath, pathToFileURL } from "node:url";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";

const execFileAsync = promisify(execFile);

const RUNTIME_DIR =
  typeof __dirname !== "undefined"
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));

const PLUGIN_ROOT = path.resolve(RUNTIME_DIR, "..", "..");
const DEFAULT_HTML_PATH =
  process.env.POSTER_STUDIO_APP_HTML || path.join(RUNTIME_DIR, "app.html");

const APP_URI = "ui://poster-studio/app.html";

const DEFAULT_OUTPUT_ROOT = path.join(
  os.homedir(),
  "Projects",
  "cloud-ok",
  "_内容生产",
  "04_海报设计"
);

const SCAN_ROOTS = [
  DEFAULT_OUTPUT_ROOT,
  path.join(os.homedir(), "Projects", "cloud-ok", "_内容生产", "海报设计"),
  path.join(os.homedir(), "Projects", "cloud-ok", "_工具制作", "poster-studio", "outputs"),
];

const CHROME_CANDIDATES = [
  process.env.POSTER_CHROME_BIN,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
].filter(Boolean);

function findChromeBin() {
  for (const bin of CHROME_CANDIDATES) {
    if (fs.existsSync(bin)) return bin;
  }
  return "";
}

function resolveSkillDir(skillName) {
  const candidates = [
    path.join(PLUGIN_ROOT, "skills", skillName),
    path.join(os.homedir(), ".gemini", "config", "plugins", "poster-studio", "skills", skillName),
    path.join(
      os.homedir(),
      "Projects",
      "cloud-ok",
      "_工具制作",
      "poster-studio",
      ".upstream_skills",
      skillName
    ),
  ];
  for (const cand of candidates) {
    if (fs.existsSync(path.join(cand, "SKILL.md"))) {
      return path.resolve(cand);
    }
  }
  return "";
}

function asJsonToolResult(obj) {
  return {
    content: [{ type: "text", text: JSON.stringify(obj, null, 2) }],
    structuredContent: obj,
  };
}

function listCanvasFonts(canvasDir) {
  if (!canvasDir) return [];
  const fontsDir = path.join(canvasDir, "canvas-fonts");
  if (!fs.existsSync(fontsDir)) return [];
  try {
    return fs
      .readdirSync(fontsDir)
      .filter((f) => /\.(ttf|otf|woff2?)$/i.test(f))
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

function collectStatus() {
  const canvasDir = resolveSkillDir("canvas-design");
  const posterHeroDir = resolveSkillDir("poster-hero");
  const fonts = listCanvasFonts(canvasDir);
  const chromeBin = findChromeBin();

  return {
    plugin_root: PLUGIN_ROOT,
    default_output_root: DEFAULT_OUTPUT_ROOT,
    chrome_ready: Boolean(chromeBin),
    chrome_bin: chromeBin || null,
    skills: {
      canvas_design: {
        installed: Boolean(canvasDir),
        dir: canvasDir || null,
        font_count: fonts.length,
        fonts_sample: fonts.slice(0, 60),
        source: "https://github.com/anthropics/skills (skills/canvas-design)",
        recommended: true,
      },
      poster_hero: {
        installed: Boolean(posterHeroDir),
        dir: posterHeroDir || null,
        has_example_html: Boolean(
          posterHeroDir && fs.existsSync(path.join(posterHeroDir, "example.html"))
        ),
        source: "https://github.com/nexu-io/open-design (skills/poster-hero)",
        recommended: false,
      },
    },
  };
}

function listArtifacts() {
  const groups = [];
  const exts = /\.(png|jpe?g|webp|pdf|html|md|svg)$/i;

  for (const root of SCAN_ROOTS) {
    if (!fs.existsSync(root)) continue;
    let items = [];
    try {
      items = fs.readdirSync(root, { withFileTypes: true });
    } catch {
      continue;
    }

    const rootFiles = [];
    for (const ent of items) {
      if (ent.name.startsWith(".")) continue;
      const fullPath = path.join(root, ent.name);
      if (ent.isFile() && exts.test(ent.name)) {
        const stat = fs.statSync(fullPath);
        rootFiles.push({
          name: ent.name,
          full_path: fullPath,
          ext: path.extname(ent.name).toLowerCase(),
          size: stat.size,
          mtime_ms: stat.mtimeMs,
        });
      } else if (ent.isDirectory()) {
        let subFiles = [];
        try {
          subFiles = fs
            .readdirSync(fullPath, { withFileTypes: true })
            .filter((f) => f.isFile() && !f.name.startsWith(".") && exts.test(f.name))
            .map((f) => {
              const fp = path.join(fullPath, f.name);
              const st = fs.statSync(fp);
              return {
                name: f.name,
                full_path: fp,
                ext: path.extname(f.name).toLowerCase(),
                size: st.size,
                mtime_ms: st.mtimeMs,
              };
            })
            .sort((a, b) => b.mtime_ms - a.mtime_ms);
        } catch {
          subFiles = [];
        }
        if (subFiles.length) {
          groups.push({
            id: `${path.basename(root)}/${ent.name}`,
            title: ent.name,
            root_label: path.basename(root),
            dir_path: fullPath,
            files: subFiles,
          });
        }
      }
    }

    if (rootFiles.length) {
      rootFiles.sort((a, b) => b.mtime_ms - a.mtime_ms);
      groups.push({
        id: path.basename(root),
        title: `${path.basename(root)}（根目录）`,
        root_label: path.basename(root),
        dir_path: root,
        files: rootFiles,
      });
    }
  }

  const posterHeroDir = resolveSkillDir("poster-hero");
  if (posterHeroDir) {
    const exampleFiles = ["example.html", "example.md", "SKILL.md"]
      .map((name) => path.join(posterHeroDir, name))
      .filter((fp) => fs.existsSync(fp))
      .map((fp) => {
        const st = fs.statSync(fp);
        return {
          name: path.basename(fp),
          full_path: fp,
          ext: path.extname(fp).toLowerCase(),
          size: st.size,
          mtime_ms: st.mtimeMs,
        };
      });
    if (exampleFiles.length) {
      groups.push({
        id: "builtin/poster-hero-example",
        title: "内置官方范例 · poster-hero",
        root_label: "内置技能参考",
        dir_path: posterHeroDir,
        files: exampleFiles,
      });
    }
  }

  const canvasDir = resolveSkillDir("canvas-design");
  if (canvasDir && fs.existsSync(path.join(canvasDir, "SKILL.md"))) {
    const fp = path.join(canvasDir, "SKILL.md");
    const st = fs.statSync(fp);
    groups.push({
      id: "builtin/canvas-design-spec",
      title: "内置官方规范 · canvas-design",
      root_label: "内置技能参考",
      dir_path: canvasDir,
      files: [
        {
          name: "SKILL.md",
          full_path: fp,
          ext: ".md",
          size: st.size,
          mtime_ms: st.mtimeMs,
        },
      ],
    });
  }

  return groups;
}

function isAllowedPath(targetPath) {
  const resolved = path.resolve(String(targetPath || ""));
  const allowedRoots = [
    ...SCAN_ROOTS,
    resolveSkillDir("canvas-design"),
    resolveSkillDir("poster-hero"),
  ].filter(Boolean);

  for (const root of allowedRoots) {
    const r = path.resolve(root);
    if (resolved === r || resolved.startsWith(r + path.sep)) return true;
  }
  return false;
}

function readPreviewFile(fullPath) {
  if (!isAllowedPath(fullPath)) {
    return { ok: false, error: "非法路径：超出允许预览的海报或技能目录" };
  }
  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
    return { ok: false, error: `文件不存在: ${fullPath}` };
  }
  const ext = path.extname(fullPath).toLowerCase();
  const stat = fs.statSync(fullPath);

  if (/\.(png|jpe?g|webp|svg)$/i.test(ext)) {
    if (stat.size > 5 * 1024 * 1024) {
      return {
        ok: true,
        kind: "meta",
        full_path: fullPath,
        size: stat.size,
        content: `图片体积 ${(stat.size / 1024 / 1024).toFixed(2)} MB，超过 5MB 内联预览上限，请直接在本地打开：\n${fullPath}`,
      };
    }
    const mimeMap = {
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".webp": "image/webp",
      ".svg": "image/svg+xml",
    };
    const b64 = fs.readFileSync(fullPath).toString("base64");
    return {
      ok: true,
      kind: "image",
      full_path: fullPath,
      size: stat.size,
      data_url: `data:${mimeMap[ext] || "image/png"};base64,${b64}`,
    };
  }

  if (ext === ".pdf") {
    return {
      ok: true,
      kind: "meta",
      full_path: fullPath,
      size: stat.size,
      content: `PDF 文件已生成（${(stat.size / 1024).toFixed(1)} KB）。\n路径：${fullPath}\n提示：可使用访达或预览 App 查看矢量印刷级细节。`,
    };
  }

  const raw = fs.readFileSync(fullPath, "utf8");
  const maxChars = 40000;
  return {
    ok: true,
    kind: ext === ".html" ? "html" : "text",
    full_path: fullPath,
    size: stat.size,
    content:
      raw.length > maxChars
        ? `${raw.slice(0, maxChars)}\n\n...（已截断，共 ${raw.length} 字符）`
        : raw,
  };
}

async function exportHtmlViaChrome({ full_path, format = "png", width = 1080, height = 1920 }) {
  if (!isAllowedPath(full_path)) {
    return { ok: false, error: "非法路径：超出允许导出的海报目录" };
  }
  if (!fs.existsSync(full_path) || path.extname(full_path).toLowerCase() !== ".html") {
    return { ok: false, error: "仅支持对存在的 .html 海报文件进行导出" };
  }
  const chromeBin = findChromeBin();
  if (!chromeBin) {
    return { ok: false, error: "本机未找到 Google Chrome，无法执行 headless 导出" };
  }

  fs.mkdirSync(DEFAULT_OUTPUT_ROOT, { recursive: true });
  const base = path.basename(full_path, ".html");
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const outExt = format === "pdf" ? ".pdf" : ".png";
  const targetDir = full_path.startsWith(path.resolve(DEFAULT_OUTPUT_ROOT))
    ? path.dirname(full_path)
    : DEFAULT_OUTPUT_ROOT;
  const outPath = path.join(targetDir, `${base}_${stamp}${outExt}`);
  const fileUrl = pathToFileURL(full_path).href;

  try {
    const args =
      format === "pdf"
        ? [
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--no-pdf-header-footer",
            `--print-to-pdf=${outPath}`,
            fileUrl,
          ]
        : [
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--hide-scrollbars",
            `--window-size=${width},${height}`,
            "--force-device-scale-factor=2",
            "--virtual-time-budget=3000",
            `--screenshot=${outPath}`,
            fileUrl,
          ];
    await execFileAsync(chromeBin, args, { timeout: 45000 });
    const stat = fs.statSync(outPath);
    return {
      ok: true,
      output_path: outPath,
      format,
      size: stat.size,
      width,
      height,
    };
  } catch (err) {
    return {
      ok: false,
      error: err?.stderr || err?.message || String(err),
    };
  }
}

const server = new McpServer({
  name: "poster-studio",
  version: "1.0.0",
});

registerAppResource(
  server,
  "海报·视觉设计V1 工作台 UI",
  APP_URI,
  {
    mimeType: RESOURCE_MIME_TYPE,
    description: "Control panel for poster-studio (canvas-design + poster-hero)",
    _meta: { ui: { prefersBorder: false } },
  },
  async () => ({
    contents: [
      {
        uri: APP_URI,
        mimeType: RESOURCE_MIME_TYPE,
        text: fs.existsSync(DEFAULT_HTML_PATH)
          ? fs.readFileSync(DEFAULT_HTML_PATH, "utf8")
          : "<!doctype html><html><body><p>app.html not built</p></body></html>",
      },
    ],
  })
);

registerAppTool(
  server,
  "open_poster_studio",
  {
    title: "海报·视觉设计V1",
    description:
      "打开「海报·视觉设计V1」面板：一键调用 Anthropic 官方 canvas-design（设计哲学→博物馆级 PNG/PDF 海报）与 open-design poster-hero（1080×1920 竖版营销海报），浏览内置设计字体、本地海报成品并支持本地 Chrome 导出。",
    inputSchema: {
      skill: z
        .enum(["canvas-design", "poster-hero"])
        .optional()
        .describe("Optional default skill mode to focus"),
    },
    _meta: {
      ui: { resourceUri: APP_URI },
      "com.google.antigravity/ui": {
        entrypoints: [
          { type: "aux_pane", title: "海报·视觉设计V1" },
          { type: "global", title: "海报·视觉设计V1" },
        ],
      },
    },
  },
  async ({ skill } = {}) => {
    const status = collectStatus();
    const groups = listArtifacts();
    const msg =
      `已打开「海报·视觉设计V1」面板：` +
      `canvas-design=${status.skills.canvas_design.installed ? `就绪（内置 ${status.skills.canvas_design.font_count} 款字体）` : "未安装"}，` +
      `poster-hero=${status.skills.poster_hero.installed ? "就绪（1080×1920 竖版模板）" : "未安装"}，` +
      `本机 Chrome 导出=${status.chrome_ready ? "可用" : "未检测到"}。`;
    return {
      content: [{ type: "text", text: msg }],
      structuredContent: {
        selected_skill: skill || "canvas-design",
        status,
        groups,
      },
    };
  }
);

registerAppTool(
  server,
  "app_poster_status",
  {
    title: "Get Poster Studio Status",
    description: "Return installed poster skills status, bundled font list, and scanned poster artifacts.",
    inputSchema: {},
    _meta: { ui: { visibility: ["app"] } },
  },
  async () =>
    asJsonToolResult({
      status: collectStatus(),
      groups: listArtifacts(),
    })
);

registerAppTool(
  server,
  "app_poster_read_file",
  {
    title: "Preview Poster File",
    description: "Read-only preview of poster image, markdown philosophy, or HTML source.",
    inputSchema: { full_path: z.string() },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ full_path }) => asJsonToolResult(readPreviewFile(full_path))
);

registerAppTool(
  server,
  "app_poster_export_html",
  {
    title: "Export HTML Poster via Chrome",
    description: "Render a local HTML poster into high-resolution PNG or PDF via local headless Google Chrome.",
    inputSchema: {
      full_path: z.string(),
      format: z.enum(["png", "pdf"]).optional(),
      width: z.number().int().min(320).max(4096).optional(),
      height: z.number().int().min(320).max(4096).optional(),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ full_path, format, width, height }) =>
    asJsonToolResult(
      await exportHtmlViaChrome({
        full_path,
        format: format || "png",
        width: width || 1080,
        height: height || 1920,
      })
    )
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
