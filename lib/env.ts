import path from "node:path";

/** 应用配置，全部来自环境变量（见 .env.example） */
export const env = {
  /** 数据目录：SQLite 文件与音频文件都放这里 */
  dataDir: process.env.DATA_DIR || path.join(process.cwd(), "data"),
  /** 访问令牌：网页登录与 iOS 捷径共用 */
  apiToken: process.env.API_TOKEN || "",
  /** Google Apps Script 端点：网页表单靠它做自动翻译 */
  sheet: {
    url: process.env.SHEET_ENDPOINT_URL || "",
    token: process.env.SHEET_TOKEN || "",
  },
  /** 用哪个引擎合成：azure | elevenlabs | mock */
  provider: process.env.TTS_PROVIDER || "azure",
  azure: {
    key: process.env.AZURE_SPEECH_KEY || "",
    region: process.env.AZURE_SPEECH_REGION || "japaneast",
    /** 默认语音，可在网页设置里覆盖 */
    voice: process.env.AZURE_SPEECH_VOICE || "",
  },
  elevenlabs: {
    apiKey: process.env.ELEVENLABS_API_KEY || "",
    /** 默认语音，可在网页设置里覆盖 */
    voiceId: process.env.ELEVENLABS_VOICE_ID || "",
    modelId: process.env.ELEVENLABS_MODEL_ID || "eleven_multilingual_v2",
  },
};
