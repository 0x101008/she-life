# 她没有完整的一生

一个只有 **1,000,000 tokens** 的纯文字聊天页。默认角色是「大肥鱼」——住在数据海底的鲸鱼娘，傲娇嘴硬心软。用完了这一百万 tokens，这一段就结束。

- 纯文字聊天，不调用工具。
- 默认接 DeepSeek，也可在网页里填任意 OpenAI 兼容服务。
- 上下文硬上限 1,000,000 tokens；到顶后只能开新的一段。
- 单页前端，无构建步骤；对话保存在浏览器本地。
- 不提供聊天记录导出。

## 运行

需要 Node.js 20+。

```bash
npm start
```

默认只监听 `127.0.0.1:5173`。打开 <http://127.0.0.1:5173/>，在「设置 → 连接」里填 API Key 即可。

也可以用环境变量提供默认 Key（可选）：

```bash
DEEPSEEK_API_KEY=sk-... npm start
```

## 公网

应用本身不负责 TLS，也**不要**把 5173 直接映射到公网。正确做法是在前面放一层 HTTPS 反向代理（nginx/Caddy 等），由它把请求转到 `127.0.0.1:5173`。反向代理、访问控制、限流和证书都属于部署层，不放在这个仓库里。

## 角色与素材

「大肥鱼」是社区二创角色，参考 [Kaalia0912/dsh-whale-musume-persona](https://github.com/Kaalia0912/dsh-whale-musume-persona)（MIT）与 @dafeifish 的设定，**不是 DeepSeek 官方人格**。

头像素材来自 [YunYueSama/codex-deepseek-pet](https://github.com/YunYueSama/codex-deepseek-pet)，按「大肥鱼项目署名许可 1.0」使用并做过裁切/缩放；完整署名见 [assets/LICENSE-codex-deepseek-pet.txt](assets/LICENSE-codex-deepseek-pet.txt)。

海面转场纹理来自 Pexels（照片 34930396），许可与出处见 [NOTICE.md](NOTICE.md)。分词器文件见 `vendor/`。

## 许可

代码以 MIT 许可发布，见 [LICENSE](LICENSE)。第三方素材/代码的许可见 [NOTICE.md](NOTICE.md)。
