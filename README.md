# Mantaray · 蝠鲼战机

一款原创的「雷电」风格纵版街机射击游戏：**Phaser 3 (WebGL) + TypeScript + Vite**。
纯原创像素美术与 WebAudio 合成音效，无外部素材。

## 玩法

- 8 方向移动、主武器（红色散弹 Vulcan / 蓝色穿甲激光 Laser，可升至 3 级）
- 追踪导弹副武器（3 级）、清屏炸弹（最多 5 枚）
- 第 1 关完整波次 + 多阶段 Boss 战
- 分数、残机、最高分（浏览器本地保存）

## 操作

| 按键 | 功能 |
|---|---|
| 方向键 / WASD | 移动 |
| Z / J / 空格 | 射击（按住连发） |
| X / K | 炸弹 |
| P / Esc | 暂停 |
| Enter | 开始 / 返回标题 |

仅支持键盘，桌面浏览器。

## 开发

```bash
npm ci
npm run dev        # http://127.0.0.1:5173
npm run typecheck
npm test
npm run build
```

架构与协作契约见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 在线试玩

部署于 GitHub Pages：<https://alvinmrrry.github.io/mantaray/>
