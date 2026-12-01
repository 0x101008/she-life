# 第三方素材与署名

本仓库的**代码**以 MIT 许可发布（见 `LICENSE`）。以下素材/设定有独立来源与许可，不在 MIT 覆盖范围内：

## 角色设定

- 大肥鱼是社区二创角色，不是 DeepSeek 官方人格。
- 参考：[Kaalia0912/dsh-whale-musume-persona](https://github.com/Kaalia0912/dsh-whale-musume-persona)（MIT）与 @dafeifish 的公开设定。
- 本项目的 `shared/persona.mjs` 是在这些公开设定基础上，为「纯文字聊天 + 1M token 一生」重写的版本。

## 头像

- `public/avatar*.png/svg` 来自 [YunYueSama/codex-deepseek-pet](https://github.com/YunYueSama/codex-deepseek-pet)。
- 按该仓库的「大肥鱼项目署名许可 1.0」使用，已做裁切/缩放；完整许可见 `assets/LICENSE-codex-deepseek-pet.txt`。
- 再分发时不得删除「作者：YunYueSama / 仓库：https://github.com/YunYueSama/codex-deepseek-pet」署名。

## 海面纹理

- `public/bg/water-surface.webp` 由 Pexels 照片 [34930396](https://www.pexels.com/photo/34930396/) 裁切/压缩而来。
- Pexels License：可免费使用，不要求署名；这里保留来源链接。

## tokenizer

- `vendor/deepseek/tokenizer.json` 来自 DeepSeek 官方公开的 V4 tokenizer 包。
- `vendor/tokenizers-wasm/` 为 Hugging Face `tokenizers` 的 WASM 构建，Apache-2.0，许可见 `vendor/tokenizers-wasm/LICENSE`。
