export type Lang = "ja" | "en";

export type Voice = {
  id: string;
  name: string;
  /** 该语音属于哪种语言；不填表示多语言通用（如 ElevenLabs） */
  lang?: Lang;
  /** 附加说明，如性别/风格 */
  label?: string;
};

export type SynthesisResult = {
  audio: Buffer;
  ext: string;
  mime: string;
  voiceId: string;
};

export type SynthesizeOptions = {
  voiceId?: string;
  /** 默认日语 */
  lang?: Lang;
};

export interface TTSProvider {
  readonly name: string;
  synthesize(text: string, opts?: SynthesizeOptions): Promise<SynthesisResult>;
  listVoices(): Promise<Voice[]>;
}
