import { env } from "../env";
import { getSetting } from "../db";
import type { SynthesisResult, SynthesizeOptions, TTSProvider, Voice } from "./types";

/**
 * 备选引擎。注意它没有日语前端，助词 は/へ 会读错——保留只为对比和兜底。
 * 语音是多语言通用的，所以 Voice.lang 不填。
 */

const API_BASE = "https://api.elevenlabs.io/v1";

/** language_code 仅部分模型支持，传给不支持的模型会 400 */
function supportsLanguageCode(modelId: string): boolean {
  return /^eleven_(flash|turbo)_v2_5|^eleven_v3/.test(modelId);
}

async function resolveVoiceId(explicit?: string): Promise<string> {
  if (explicit) return explicit;
  const fromSettings = getSetting("voice_id_elevenlabs");
  if (fromSettings) return fromSettings;
  if (env.elevenlabs.voiceId) return env.elevenlabs.voiceId;
  const voices = await elevenlabs.listVoices();
  if (voices.length === 0) throw new Error("ElevenLabs 账号下没有可用语音");
  return voices[0].id;
}

export const elevenlabs: TTSProvider = {
  name: "elevenlabs",

  async synthesize(text: string, opts: SynthesizeOptions = {}): Promise<SynthesisResult> {
    const voice = await resolveVoiceId(opts.voiceId);
    const modelId = env.elevenlabs.modelId;
    const body: Record<string, unknown> = { text, model_id: modelId };
    if (supportsLanguageCode(modelId)) body.language_code = opts.lang ?? "ja";

    const res = await fetch(
      `${API_BASE}/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": env.elevenlabs.apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      }
    );
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`ElevenLabs ${res.status}: ${detail.slice(0, 300)}`);
    }
    const audio = Buffer.from(await res.arrayBuffer());
    return { audio, ext: "mp3", mime: "audio/mpeg", voiceId: voice };
  },

  async listVoices(): Promise<Voice[]> {
    const res = await fetch(`${API_BASE}/voices`, {
      headers: { "xi-api-key": env.elevenlabs.apiKey },
    });
    if (!res.ok) throw new Error(`ElevenLabs voices ${res.status}`);
    const data = (await res.json()) as {
      voices: { voice_id: string; name: string; labels?: Record<string, string> }[];
    };
    return data.voices.map((v) => ({
      id: v.voice_id,
      name: v.name,
      label: v.labels ? Object.values(v.labels).filter(Boolean).join(" · ") : undefined,
    }));
  },
};
