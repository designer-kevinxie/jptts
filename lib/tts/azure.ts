import { env } from "../env";
import { getSetting } from "../db";
import type { Lang, SynthesisResult, SynthesizeOptions, TTSProvider, Voice } from "./types";

/**
 * Azure Speech (神经语音)。
 *
 * 选它的理由：ja-JP 语音带完整的日语前端（形态素解析 + 声调词典），
 * 助词 は/へ、汉字音读、アクセント 都按语言规则处理，而不是让模型猜字符。
 */

/** 每种语言拉取哪些 locale 的语音 */
const LOCALES: Record<Lang, string[]> = {
  ja: ["ja-JP"],
  en: ["en-US", "en-GB"],
};

const PRIMARY_LOCALE: Record<Lang, string> = { ja: "ja-JP", en: "en-US" };

const FALLBACK_VOICE: Record<Lang, string> = {
  ja: "ja-JP-NanamiNeural",
  en: "en-US-JennyNeural",
};

/** 每种语言各存一个默认语音 */
export function voiceSettingKey(lang: Lang): string {
  return `voice_id_${lang}`;
}

function host(): string {
  return `https://${env.azure.region}.tts.speech.microsoft.com`;
}

function escapeXml(s: string): string {
  return s.replace(
    /[<>&'"]/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!
  );
}

function resolveVoiceId(lang: Lang, explicit?: string): string {
  if (explicit) return explicit;
  const saved = getSetting(voiceSettingKey(lang));
  // 只接受该语言的语音，避免把日语语音配到英文句子上
  if (saved && LOCALES[lang].some((loc) => saved.startsWith(loc + "-"))) return saved;
  if (lang === "ja" && env.azure.voice) return env.azure.voice;
  return FALLBACK_VOICE[lang];
}

/**
 * 组装 SSML。text 已做 XML 转义。
 * 以后要给个别词指定读音，在这里插 <phoneme> 或 <sub> 即可。
 */
function buildSsml(text: string, voice: string, locale: string, rate: string): string {
  return [
    `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${locale}">`,
    `<voice name="${voice}">`,
    `<prosody rate="${rate}">${escapeXml(text)}</prosody>`,
    "</voice>",
    "</speak>",
  ].join("");
}

export const azure: TTSProvider = {
  name: "azure",

  async synthesize(text: string, opts: SynthesizeOptions = {}): Promise<SynthesisResult> {
    const lang: Lang = opts.lang ?? "ja";
    const voice = resolveVoiceId(lang, opts.voiceId);
    // 语音自带 locale，xml:lang 用语音 id 的前缀，避免两者打架
    const locale = voice.split("-").slice(0, 2).join("-") || PRIMARY_LOCALE[lang];
    // 跟读练习常需要放慢，rate 存在 settings 里，默认原速
    const rate = getSetting("speech_rate") || "0%";

    const res = await fetch(`${host()}/cognitiveservices/v1`, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": env.azure.key,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-96kbitrate-mono-mp3",
        "User-Agent": "tts-jp",
      },
      body: buildSsml(text, voice, locale, rate),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Azure TTS ${res.status}: ${detail.slice(0, 300)}`);
    }
    const audio = Buffer.from(await res.arrayBuffer());
    return { audio, ext: "mp3", mime: "audio/mpeg", voiceId: voice };
  },

  async listVoices(): Promise<Voice[]> {
    const res = await fetch(`${host()}/cognitiveservices/voices/list`, {
      headers: { "Ocp-Apim-Subscription-Key": env.azure.key },
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Azure voices ${res.status}: ${detail.slice(0, 200)}`);
    }
    const data = (await res.json()) as {
      ShortName: string;
      LocalName?: string;
      Gender: string;
      Locale: string;
      StyleList?: string[];
    }[];

    const wanted = new Map<string, Lang>();
    for (const [lang, locales] of Object.entries(LOCALES) as [Lang, string[]][]) {
      for (const loc of locales) wanted.set(loc, lang);
    }

    return data
      .filter((v) => wanted.has(v.Locale))
      .map((v) => {
        const gender = v.Gender === "Female" ? "女声" : "男声";
        const styles = v.StyleList?.length ? ` · 风格: ${v.StyleList.join("/")}` : "";
        const region = v.Locale === "en-GB" ? " · 英式" : "";
        return {
          id: v.ShortName,
          lang: wanted.get(v.Locale)!,
          name: `${v.LocalName || v.ShortName} (${v.ShortName.replace(`${v.Locale}-`, "").replace("Neural", "")})`,
          label: `${gender}${region}${styles}`,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  },
};
