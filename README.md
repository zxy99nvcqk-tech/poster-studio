# 海报·视觉设计 V1 (`poster-studio`)

Antigravity 左侧快捷工作台与插件封装，集成两大热门海报与静态视觉设计 Skill：

1. **Anthropic 官方 `canvas-design`（首选）**
   - 上游来源：`https://github.com/anthropics/skills` (`skills/canvas-design`)
   - 核心流程：先凝练 4–6 段原创设计哲学 `.md`，再结合内置 54 款艺术字体输出博物馆/杂志级 `.png` / `.pdf` 并二次精修。
   - 斜杠指令：`/canvas-design`
2. **open-design `poster-hero`（商业营销竖版备选）**
   - 上游来源：`https://github.com/nexu-io/open-design` (`skills/poster-hero`)
   - 核心流程：面向产品发布、活动宣传、朋友圈的 `1080×1920` 竖版高对比度营销海报模板，支持本机 Chrome Headless 一键导出 2x 高清 PNG / PDF。
   - 斜杠指令：`/poster-hero`

> 注：本仓库仅保存自研的 Antigravity 左侧 MCP App 面板、导出工具与构建脚本，不纳入第三方上游 Skill 源码（`.upstream_skills/` 已加入 `.gitignore`）。

## 更新与同步安装

```bash
# 1. 拉取/更新最新官方上游 Skill 到 .upstream_skills/
bash scripts/fetch_upstream_skills.sh

# 2. 构建 MCP App 面板并同步安装到 ~/.gemini/config/plugins/poster-studio
node antigravity_plugin/build_and_sync.mjs --sync
```

## 本地 Chrome Headless 导出脚本

```bash
node scripts/render_poster.mjs <input.html> <output.png|output.pdf> --width=1080 --height=1920 --scale=2
```
