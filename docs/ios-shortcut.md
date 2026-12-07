# iOS 捷径：随手保存日语句子

在 iPhone 上建一个捷径，任何时候（分享菜单/主屏幕/Siri）都能把句子发到句子库并自动合成语音。

## 步骤

1. 打开「快捷指令」App → 新建捷径
2. 添加动作 **「要求输入」**
   - 提示语：`日文句子`
   - 输入类型：文本
3. 添加动作 **「获取 URL 内容」**，配置：
   - URL：`https://jp.kevinx.cc/api/phrases`
   - 方法：`POST`
   - 头部（Headers）：
     | 键 | 值 |
     |---|---|
     | `Authorization` | `Bearer 你的API_TOKEN` |
     | `Content-Type` | `application/json` |
   - 请求体：`JSON`
     | 键 | 类型 | 值 |
     |---|---|---|
     | `text` | 文本 | （选择变量：提供的输入） |
     | `tags` | 文本 | `捷径`（或留空，回网页再补标签） |
4. （可选）添加 **「显示通知」**：内容选「URL 内容」，保存成功会看到返回的 JSON
5. 捷径命名，如 `存日语`，可加到主屏幕或配 Siri 短语

## 进阶

- **分享菜单收句子**：捷径设置里打开「在共享表单中显示」，接收类型选「文本」，
  把「要求输入」换成「快捷指令输入」，就能在任何 App 里选中日文 → 分享 → 存日语。
- **同时填中文意思**：再加一个「要求输入」（提示语：中文意思），请求体加键 `translation`。

## 请求格式（备查）

```bash
curl -X POST https://jp.kevinx.cc/api/phrases \
  -H "Authorization: Bearer 你的API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"text":"よろしくお願いいたします。","translation":"请多关照","tags":"寒暄"}'
```

字段：`text`（必填）、`translation`、`reading`、`tags`（数组或逗号分隔字符串）、`voiceId`。
