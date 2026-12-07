# 日语语音库（tts-jp）

日语生活/工作句子语音库：输入日文句子 → Azure 神经语音合成地道日语范读 → 卡片瀑布流展示，
支持跟读录音、A/B 对比、标签筛选，句子可从网页或 iOS 捷径录入。

## 功能

- ✍️ 网页 / iOS 捷径两个入口保存句子（`POST /api/phrases`，Bearer token 鉴权）
- 🔊 TTS 自动合成并缓存落盘（Provider 可插拔：Azure / ElevenLabs / mock）
- 🃏 卡片瀑布流：日文、中文意思、标签、播放；搜索 + 标签筛选
- 🇬🇧 同一张卡可带英文版，英文音频按需生成（不预先消耗额度）
- 🎤 浏览器跟读录音（MediaRecorder），与范读 A/B 对比播放
- 🗄 SQLite 单文件 + 音频文件落盘，零外部依赖，备份即拷目录

## 本地开发

要求 **Node ≥ 22**（`better-sqlite3` v13 依赖 Node-API v10；Node 20 上会段错误）。

```bash
npm install
npm run dev
```

`.env.local` 默认用 mock TTS（不消耗额度），口令 `dev-token`。
接真实 ElevenLabs：把 `TTS_PROVIDER=mock` 删掉并填 `ELEVENLABS_API_KEY`。

## 环境变量

见 [.env.example](.env.example)。

## 部署 / iOS 捷径

- 部署到 VPS：[docs/deploy.md](docs/deploy.md)
- iOS 捷径配置：[docs/ios-shortcut.md](docs/ios-shortcut.md)

## 目录结构

```
lib/
  env.ts          配置
  db.ts           SQLite 初始化 + settings
  phrases.ts      句子/录音的业务逻辑（合成、落盘、删除级联）
  tts/            TTS Provider 抽象（elevenlabs.ts / mock.ts）
app/
  api/            REST 接口（phrases / recordings / voices / audio / login）
  ui/             前端组件（App / PhraseCard / VoicePicker / Login）
deploy/           deploy.sh + systemd + nginx 配置
data/             (运行时生成) app.db + audio/tts + audio/rec
```
