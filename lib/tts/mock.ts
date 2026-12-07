import type { SynthesisResult, SynthesizeOptions, TTSProvider, Voice } from "./types";

/**
 * 本地开发用 mock provider（TTS_PROVIDER=mock）：
 * 生成 1 秒正弦波 WAV，不消耗任何 API 额度。英日用不同频率，方便分辨。
 */
function sineWav(seconds = 1, freq = 440, sampleRate = 22050): Buffer {
  const numSamples = Math.floor(seconds * sampleRate);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const v = Math.round(Math.sin((2 * Math.PI * freq * i) / sampleRate) * 8000);
    buf.writeInt16LE(v, 44 + i * 2);
  }
  return buf;
}

export const mock: TTSProvider = {
  name: "mock",
  async synthesize(_text: string, opts: SynthesizeOptions = {}): Promise<SynthesisResult> {
    const lang = opts.lang ?? "ja";
    return {
      audio: sineWav(1, lang === "en" ? 660 : 440),
      ext: "wav",
      mime: "audio/wav",
      voiceId: opts.voiceId || `mock-${lang}`,
    };
  },
  async listVoices(): Promise<Voice[]> {
    return [
      { id: "mock-ja", name: "Mock 日语音", lang: "ja", label: "开发用测试音" },
      { id: "mock-ja-2", name: "Mock 日语音 2", lang: "ja", label: "开发用测试音" },
      { id: "mock-en", name: "Mock 英语音", lang: "en", label: "开发用测试音" },
    ];
  },
};
