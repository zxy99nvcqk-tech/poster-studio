import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";

const PRESETS = {
  "canvas-design": [
    {
      label: "🎨 发布会主视觉",
      ratio: "A3 竖版 PNG + PDF",
      topic: "2026 秋季 AI 设计峰会主视觉海报：极简瑞士网格与建筑光影",
    },
    {
      label: "🏛️ 艺术展/沙龙",
      ratio: "3:4 竖版 PNG + PDF",
      topic: "城市声音博物馆独立特展海报：留白呼吸感与精炼排版",
    },
    {
      label: "☕ 品牌概念卡",
      ratio: "1:1 方形 PNG",
      topic: "精品手冲咖啡品牌「雾山」季度概念海报：温润纸纹与克制文字",
    },
  ],
  "poster-hero": [
    {
      label: "🚀 产品发布 9:16",
      ratio: "1080×1920 竖版 9:16",
      topic: "新产品 1.0 正式发布朋友圈海报：列出 4 个核心亮点 + 底部扫码 CTA",
    },
    {
      label: "📣 直播/活动预告",
      ratio: "1080×1920 竖版 9:16",
      topic: "周五晚 8 点实战直播预告海报：主讲主题、3 大收获与预约二维码占位",
    },
    {
      label: "🔥 限时招新/课程",
      ratio: "1080×1920 竖版 9:16",
      topic: "AI 工作流实操训练营招生海报：强视觉对比渐变背景 + 4 条课程卖点",
    },
  ],
};

const state = {
  selectedSkill: "canvas-design",
  activeTab: "workspace",
  status: null,
  groups: [],
  selectedFile: "",
  preview: null,
  canMessage: false,
  exporting: false,
};

const app = new App({ name: "poster-studio", version: "1.0.0" }, {});

function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.add("hidden"), 2800);
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function unwrapToolJson(result) {
  if (!result) return null;
  if (result.structuredContent) return result.structuredContent;
  const textBlock = (result.content || []).find((c) => c.type === "text" && c.text);
  if (textBlock) {
    try {
      return JSON.parse(textBlock.text);
    } catch {
      return { text: textBlock.text };
    }
  }
  return null;
}

function applyHostTheme(ctx) {
  if (!ctx) return;
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles && ctx.styles.variables) {
    applyHostStyleVariables(ctx.styles.variables);
  }
}

async function copyText(text, label = "已复制调用指令") {
  try {
    await navigator.clipboard.writeText(text);
    showToast(label);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    showToast(label);
  }
}

function buildPromptText() {
  const topic = (document.getElementById("poster-topic")?.value || "").trim();
  const ratio = document.getElementById("poster-ratio")?.value || "1080×1920 竖版 9:16";
  const outputRoot = state.status?.default_output_root || "~/Projects/cloud-ok/_内容生产/04_海报设计";

  if (state.selectedSkill === "poster-hero") {
    const brief = topic || "新产品上线发布：4 条核心卖点 + 底部扫码 CTA";
    return (
      `/poster-hero 请使用「营销海报」模板制作一张 ${ratio} 商业/朋友圈海报。\n` +
      `主题与要点：${brief}\n` +
      `输出要求：生成完整 HTML 海报并保存到 ${outputRoot}，同时调用本机 Google Chrome headless 导出高清 1080×1920 PNG。`
    );
  }

  const brief = topic || "秋季 AI 设计峰会主视觉海报，强构图、极简克制文字";
  return (
    `/canvas-design 请为以下主题创作一张博物馆/杂志级视觉海报（画幅：${ratio}）：${brief}。\n` +
    `输出要求：严格执行两步法（先写设计哲学 .md，再调用 ./canvas-fonts 里的专业字体创作并二次精修），最终将 .md 与高清 .png/.pdf 保存到 ${outputRoot}。`
  );
}

function renderHeader() {
  const pillsEl = document.getElementById("poster-pills");
  if (!pillsEl) return;
  const s = state.status;
  if (!s) {
    pillsEl.innerHTML = '<span class="pill">检测中...</span>';
    return;
  }
  const cd = s.skills?.canvas_design || {};
  const ph = s.skills?.poster_hero || {};
  const pills = [
    {
      text: cd.installed ? `canvas-design: 就绪 (${cd.font_count || 0} 字体)` : "canvas-design: 未装",
      ok: Boolean(cd.installed),
    },
    {
      text: ph.installed ? "poster-hero: 就绪 (9:16 竖版)" : "poster-hero: 未装",
      ok: Boolean(ph.installed),
    },
    {
      text: s.chrome_ready ? "本地 Chrome 导出: 就绪" : "本地 Chrome: 未检测",
      ok: Boolean(s.chrome_ready),
    },
  ];
  pillsEl.innerHTML = pills
    .map((p) => `<span class="pill ${p.ok ? "ok" : "warn"}">${escapeHtml(p.text)}</span>`)
    .join("");
}

function renderSkillSwitch() {
  document.querySelectorAll(".skill-card").forEach((el) => {
    el.classList.toggle("active", el.dataset.skill === state.selectedSkill);
  });

  const presetsEl = document.getElementById("poster-presets");
  if (presetsEl) {
    const items = PRESETS[state.selectedSkill] || [];
    presetsEl.innerHTML = items
      .map(
        (p, idx) =>
          `<button type="button" class="chip" data-preset="${idx}">${escapeHtml(p.label)}</button>`
      )
      .join("");
    presetsEl.querySelectorAll("button[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = items[Number(btn.dataset.preset)];
        if (!item) return;
        const input = document.getElementById("poster-topic");
        const ratio = document.getElementById("poster-ratio");
        if (input) input.value = item.topic;
        if (ratio) {
          for (const opt of ratio.options) {
            if (opt.value === item.ratio) {
              ratio.value = item.ratio;
              break;
            }
          }
        }
        showToast(`已填入「${item.label}」模板`);
      });
    });
  }

  const copyBtn = document.getElementById("btn-poster-copy");
  if (copyBtn) {
    copyBtn.textContent = `📋 复制 /${state.selectedSkill} 指令`;
  }
  const sendBtn = document.getElementById("btn-poster-send");
  if (sendBtn) {
    sendBtn.classList.toggle("hidden", !state.canMessage);
  }
}

async function openFile(fullPath) {
  state.selectedFile = fullPath;
  state.preview = { loading: true };
  renderBody();
  const res = await app.callServerTool({
    name: "app_poster_read_file",
    arguments: { full_path: fullPath },
  });
  state.preview = unwrapToolJson(res) || { ok: false, error: "读取失败" };
  renderBody();
}

async function exportSelectedHtml(format) {
  if (!state.selectedFile || state.exporting) return;
  state.exporting = true;
  showToast(`正在调用本机 Chrome 导出高清 ${format.toUpperCase()}...`);
  renderBody();
  try {
    const res = await app.callServerTool({
      name: "app_poster_export_html",
      arguments: {
        full_path: state.selectedFile,
        format,
        width: 1080,
        height: 1920,
      },
    });
    const data = unwrapToolJson(res);
    if (data?.ok) {
      showToast(`已导出：${data.output_path}`);
      await refreshAll();
      if (format === "png" && data.output_path) {
        await openFile(data.output_path);
      }
    } else {
      showToast(`导出失败：${data?.error || "未知错误"}`);
    }
  } finally {
    state.exporting = false;
    renderBody();
  }
}

function renderWorkspaceTab() {
  const listEl = document.getElementById("poster-list");
  const prevEl = document.getElementById("poster-preview");
  if (!listEl || !prevEl) return;

  if (!state.groups.length) {
    listEl.innerHTML = '<div class="muted">暂无本地海报文件，可在上方选择引擎发起创作。</div>';
  } else {
    listEl.innerHTML = state.groups
      .map((g) => {
        const items = (g.files || [])
          .map((f) => {
            const sel = state.selectedFile === f.full_path ? "selected" : "";
            const kb = f.size >= 1024 ? `${(f.size / 1024).toFixed(0)}KB` : `${f.size}B`;
            return `<button type="button" class="item-btn ${sel}" data-path="${escapeHtml(f.full_path)}">
              <span>${escapeHtml(f.name)}</span>
              <span class="muted">${escapeHtml(kb)}</span>
            </button>`;
          })
          .join("");
        return `<div class="card">
          <strong>${escapeHtml(g.title)}</strong>
          <div class="muted" style="margin-bottom:6px;">${escapeHtml(g.root_label)}</div>
          ${items}
        </div>`;
      })
      .join("");

    listEl.querySelectorAll("button[data-path]").forEach((btn) => {
      btn.addEventListener("click", () => openFile(btn.dataset.path));
    });
  }

  if (!state.selectedFile) {
    const outDir = state.status?.default_output_root || "~/Projects/cloud-ok/_内容生产/04_海报设计";
    prevEl.innerHTML = `
      <div class="card">
        <strong>🎨 双引擎分工指南（优先用官方 canvas-design）</strong>
        <div class="muted" style="margin-top:6px;">
          • <b>canvas-design（Anthropic 官方 · 主推）</b>：先凝练 4-6 段设计哲学 <code>.md</code>，再结合内置 54 款艺术字体输出博物馆/杂志级 <b>PNG / PDF</b>，并自动二轮精修。适合商业主视觉、活动海报、艺术封面。
        </div>
        <div class="muted" style="margin-top:6px;">
          • <b>poster-hero（open-design · 商业营销备选）</b>：专为 <b>1080×1920 竖版朋友圈海报</b> 打造，含高对比 mesh 渐变、噪点纹理、卖点卡片与二维码位，支持用本机 Chrome 一键导出高清 PNG。
        </div>
      </div>
      <div class="card">
        <strong>📁 默认海报产出目录</strong>
        <div class="muted" style="margin-top:4px;"><code>${escapeHtml(outDir)}</code></div>
        <div class="muted" style="margin-top:6px;">点击左侧任意文件即可预览图片、查看设计哲学或 HTML 源码；选中 <code>.html</code> 海报可直接一键导出高清 PNG/PDF。</div>
      </div>
    `;
    return;
  }

  if (state.preview?.loading) {
    prevEl.innerHTML = `<div class="muted">正在读取 ${escapeHtml(state.selectedFile)} ...</div>`;
    return;
  }

  const p = state.preview || {};
  if (!p.ok) {
    prevEl.innerHTML = `<div class="card"><strong>读取失败</strong><div class="muted">${escapeHtml(p.error || "未知错误")}</div></div>`;
    return;
  }

  const isHtml = p.kind === "html";
  const exportBar = isHtml
    ? `<div class="row" style="margin-bottom:8px;">
        <button id="btn-export-png" class="primary" type="button" ${state.exporting ? "disabled" : ""}>
          ${state.exporting ? "导出中..." : "🖼️ 本机 Chrome 导出 1080×1920 PNG"}
        </button>
        <button id="btn-export-pdf" type="button" ${state.exporting ? "disabled" : ""}>📄 导出 PDF</button>
      </div>`
    : "";

  if (p.kind === "image" && p.data_url) {
    prevEl.innerHTML = `
      <div class="muted" style="margin-bottom:6px;">${escapeHtml(p.full_path)}</div>
      <img class="preview-img" src="${p.data_url}" alt="poster preview" />
    `;
    return;
  }

  prevEl.innerHTML = `
    <div class="muted" style="margin-bottom:6px;">${escapeHtml(p.full_path)}</div>
    ${exportBar}
    <pre class="doc-view">${escapeHtml(p.content || "")}</pre>
  `;

  document.getElementById("btn-export-png")?.addEventListener("click", () => exportSelectedHtml("png"));
  document.getElementById("btn-export-pdf")?.addEventListener("click", () => exportSelectedHtml("pdf"));
}

function renderAssetsTab() {
  const box = document.getElementById("poster-assets");
  if (!box) return;
  const s = state.status || {};
  const cd = s.skills?.canvas_design || {};
  const ph = s.skills?.poster_hero || {};
  const fonts = cd.fonts_sample || [];

  box.innerHTML = `
    <div class="card">
      <strong>1. Anthropic 官方 canvas-design（主推）</strong>
      <div class="muted" style="margin-top:4px;">斜杠调用：<code>/canvas-design</code></div>
      <div class="muted">安装路径：<code>${escapeHtml(cd.dir || "未检测到")}</code></div>
      <div class="muted">上游来源：${escapeHtml(cd.source || "")}</div>
      <div class="muted" style="margin-top:8px;">内置设计字体（共 ${cd.font_count || 0} 款，展示前 ${fonts.length} 款）：</div>
      <div class="font-grid">
        ${fonts.map((f) => `<span class="pill">${escapeHtml(f)}</span>`).join("")}
      </div>
    </div>
    <div class="card">
      <strong>2. open-design poster-hero（营销竖版备选）</strong>
      <div class="muted" style="margin-top:4px;">斜杠调用：<code>/poster-hero</code></div>
      <div class="muted">安装路径：<code>${escapeHtml(ph.dir || "未检测到")}</code></div>
      <div class="muted">上游来源：${escapeHtml(ph.source || "")}</div>
      <div class="muted">官方示例：${ph.has_example_html ? "已内置 example.html（可在「成品与预览」中查看并一键导出 PNG）" : "未找到"}</div>
    </div>
    <div class="card">
      <strong>3. 本机零成本渲染引擎</strong>
      <div class="muted" style="margin-top:4px;">Google Chrome Headless：${s.chrome_ready ? escapeHtml(s.chrome_bin) : "未找到"}</div>
      <div class="muted">支持直接将 HTML/SVG 海报高精度导出为 2x Retina PNG 或无页眉页脚 PDF。</div>
    </div>
  `;
}

function renderBody() {
  const wsEl = document.getElementById("tab-workspace");
  const asEl = document.getElementById("tab-assets");
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === state.activeTab);
  });
  wsEl?.classList.toggle("hidden", state.activeTab !== "workspace");
  asEl?.classList.toggle("hidden", state.activeTab !== "assets");

  if (state.activeTab === "workspace") {
    renderWorkspaceTab();
  } else {
    renderAssetsTab();
  }
}

async function refreshAll() {
  const res = await app.callServerTool({ name: "app_poster_status", arguments: {} });
  const data = unwrapToolJson(res);
  if (data) {
    if (data.status) state.status = data.status;
    if (Array.isArray(data.groups)) state.groups = data.groups;
    renderHeader();
    renderSkillSwitch();
    renderBody();
  }
}

function setupHandlers() {
  document.getElementById("btn-poster-refresh")?.addEventListener("click", async () => {
    await refreshAll();
    showToast("已刷新技能与海报列表");
  });

  document.querySelectorAll(".skill-card").forEach((card) => {
    card.addEventListener("click", () => {
      state.selectedSkill = card.dataset.skill || "canvas-design";
      renderSkillSwitch();
    });
  });

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeTab = btn.dataset.tab || "workspace";
      renderBody();
    });
  });

  document.getElementById("btn-poster-copy")?.addEventListener("click", async () => {
    await copyText(buildPromptText(), `已复制 /${state.selectedSkill} 指令`);
  });

  document.getElementById("btn-poster-send")?.addEventListener("click", async () => {
    const text = buildPromptText();
    await app.sendMessage({ role: "user", content: [{ type: "text", text }] });
    showToast(`已发送 /${state.selectedSkill} 指令到对话`);
  });
}

app.ontoolresult = async (result) => {
  const data = unwrapToolJson(result);
  if (!data) return;
  if (data.selected_skill) state.selectedSkill = data.selected_skill;
  if (data.status) state.status = data.status;
  if (Array.isArray(data.groups)) state.groups = data.groups;
  renderHeader();
  renderSkillSwitch();
  renderBody();
};

app.onhostcontextchanged = (ctx) => applyHostTheme(ctx);
app.ontoolcancelled = () => showToast("操作已取消");

async function init() {
  setupHandlers();
  renderSkillSwitch();
  await app.connect();
  applyHostTheme(app.getHostContext());
  const caps = app.getHostCapabilities() || {};
  state.canMessage = Boolean(caps.message);
  renderSkillSwitch();
  if (!state.status) {
    await refreshAll();
  }
}

init().catch((err) => {
  const prevEl = document.getElementById("poster-preview");
  if (prevEl) {
    prevEl.innerHTML = `<div class="muted">初始化失败：${escapeHtml(err?.message || String(err))}</div>`;
  }
});
