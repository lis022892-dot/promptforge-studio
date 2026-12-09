# PromptForge Studio
[English](README.md) | **中文版** | [日本語版](README.ja.md)

**输入一句话，输出一条可以直接拿去拍的 AI 视频提示词。**

PromptForge Studio 只做一件事：把一个粗略的方向——比如「一个男孩骑着自行车载着一个女孩沿着海边走」——重构成一条生产级的 AI 视频提示词。选好赛道，选好你要用的生成模型，引擎就会写出五段式提示词，按 18 项清单逐项打分，用叙事门（Gate N）检查它的故事主干，并对照你所选模型已公开的限制逐项核查。

**在线演示：** https://lis022892-dot.github.io/promptforge-studio/

![PromptForge Studio 桌面版](docs/screenshot-desktop.png)

## 你能得到什么

- **8 条赛道**——治愈与日常、电影短片、产品与广告、口播与测评、POV 与 Vlog、讲解与教程、美食电影、儿童与家庭——在其下有 15 个可细调的题材包。
- **五段式提示词**——核心主题 → 人物与场景（先列具名光线清单、再列瑕疵清单，遵循镜头卡规范）→ 真实相机/镜头锚定 → 运镜规则 → 以具名快照串联的逐秒节拍（SNAP-00 → SNAP-03），带 50% 动作切点和安静的收尾留白。
- **18 项清单**——每条产出都会逐项打分（相机机身、镜头、焦距、瑕疵细节、节拍、运镜规则、安静结尾、音频规则、文字护栏、画幅、相机瑕疵、风格排除项、切点、具名负面词、终态链、无填充词、主体原生构图锚点、材质运动规则）。你最初输入的那句话也会被打分，差距一目了然。
- **Gate N——叙事节拍门**——每份分镜都带一条故事主干（欲望、阻碍、代价、一次转折、首尾镜像画面），以及每个镜头的节拍角色、价值翻转和因果链。五条确定性规则对主干、转折、钩子和因果关系按 0–100 打分；死镜头和未闭合的环会在你花掉一次生成之前就被标出来。续写会继承这条主干，并闭合上一段留下的 Gap（缺口）。
- **模型方言**——Seedance、Kling、Veo 和 Sora 都会对照各自已公开的输入规范逐项校验：时长窗口、画幅支持、提示词上限、独立的负面词字段、人脸锁定路由（Veo/Sora 的多镜头人脸锁定会路由到 Seedance）。只给警告，绝不悄悄改写。
- **变体**——标准版、严格第一人称 POV 版、带唇形同步对白的口播版；可选人物锁（`@C01`），并遵循参考范围规范。
- **导出**——复制、`.txt`，以及一份 PromptForge 分镜 `.json`（包含每个镜头的起始/结束状态、快照 id、切点、限制条件和叙事节拍，还有全片的叙事主干），可喂给 [PromptForge CLI](https://github.com/lis022892-dot/promptforge-ai) 做质检、叙事检查、字幕和批量处理。
- **分享卡**——一张 1200×630 的卡片，外加一段可以直接发 X 的文案。你的提示词自己会打广告。

免费，无需 API 密钥，无需账号。一切都在你的浏览器里运行；最近的润色记录只保存在本地存储里。相同的输入永远产出相同的提示词。

## 数据如何保持同步

本站的引擎数据是**由 PromptForge Python 包生成的**，从不手工拷贝：

```bash
python3 tools/build_data.py   # 读取 ~/workspace/github/promptforge-ai/src/promptforge
```

`tools/build_data.py` 会导入 `promptforge.cinematic`、`promptforge.dialects`、`promptforge.shotcard`、`promptforge.core` 和 `promptforge.narrative`，产出 `data/engine.json`（题材包、相机锚点、模型方言与能力卡、镜头卡 rig、lint 规则模式、分镜状态模板、叙事模板与 N1–N5 规则参数），以及 `data/engine-data.js`（同一份数据以脚本形式提供，这样本站从 `file://` 打开也能运行）。每次 PromptForge 发版后重新运行它，并把重新生成的文件提交进来。

`engine.js` 是 Python 版构建器/校验器的 JavaScript 移植，包含叙事节拍层。`tools/test_engine.mjs` 会以无头方式跑一遍已交付的逻辑——每种赛道 × 模型 × 画幅 × 时长 × 变体的组合都必须拿到 18/18 并以 100/100 通过 Gate N，叙事移植层还会对照 `tools/narrative_fixture.json` 里由 Python 计算出的预期结果逐条回放（叙事规则变更后，用 `tools/make_narrative_fixture.py` 重新生成该夹具）：

```bash
node tools/test_engine.mjs   # 3,978 条断言
```

## 本地运行

```bash
python3 -m http.server 8000
# 打开 http://127.0.0.1:8000 —— 或者直接打开 index.html（file:// 也能用）
```

## 更大的工具集

本站只是大门。完整的开源工具集——分镜生成、逐帧质检、WhisperX 字幕、技能安全检查、MCP 服务器——在 [PromptForge AI](https://github.com/lis022892-dot/promptforge-ai)（`pip install promptforge-video`）。

## 许可证

MIT——见 [LICENSE](LICENSE)。提示词数据与方法来自 PromptForge AI（MIT）。
