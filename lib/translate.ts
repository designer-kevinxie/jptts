import { env } from "./env";

export type Translation = {
  /** 你输入的是哪种语言 */
  lang: "ja" | "en" | "zh";
  ja: string;
  en: string;
  zh: string;
};

/**
 * 走 Google Apps Script 那条管线做翻译。
 *
 * 复用 Sheet 端已有的 mode=sentence 逻辑：自动判断输入语言、用 LLM 译成另外两种、
 * 写进 sentences 表。传 push:false 让它别回推给 tts-jp——这条路是网页表单发起的，
 * 卡片由本进程自己建，回推会造成重复。
 */
export async function translateViaSheet(text: string): Promise<Translation> {
  if (!env.sheet.url) {
    throw new Error("未配置 SHEET_ENDPOINT_URL，无法自动翻译");
  }

  // LLM 有时候慢，但也不能无限等
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45_000);

  let res: Response;
  try {
    res = await fetch(env.sheet.url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: env.sheet.token,
        word: text,
        mode: "sentence",
        push: false,
      }),
      redirect: "follow", // Apps Script 的 /exec 会 302 到 googleusercontent
      signal: ctrl.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("翻译超时（45 秒），请重试");
    }
    throw new Error(`连接翻译服务失败：${err instanceof Error ? err.message : String(err)}`);
  }
  clearTimeout(timer);

  const body = await res.text();
  if (!res.ok) {
    throw new Error(`翻译服务 ${res.status}：${body.slice(0, 200)}`);
  }

  // Apps Script 出错时会返回 HTML 错误页而不是 JSON
  let data: { ok?: boolean; lang?: string; ja?: string; en?: string; zh?: string; message?: string };
  try {
    data = JSON.parse(body);
  } catch {
    throw new Error(`翻译服务返回了非 JSON（多半是 Apps Script 报错）：${body.slice(0, 150)}`);
  }

  if (!data.ok) {
    throw new Error(data.message || "翻译失败");
  }
  if (!data.ja?.trim()) {
    throw new Error("翻译结果里没有日文，无法建卡");
  }

  return {
    lang: (data.lang as Translation["lang"]) || "ja",
    ja: data.ja.trim(),
    en: (data.en || "").trim(),
    zh: (data.zh || "").trim(),
  };
}
