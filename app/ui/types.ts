export type Lang = "ja" | "en";

export type Recording = {
  id: string;
  phrase_id: string;
  path: string;
  mime: string;
  created_at: number;
};

export type Annotation = {
  id: string;
  phrase_id: string;
  field: string;
  start: number;
  end: number;
  text: string;
  note: string | null;
  created_at: number;
};

export type Phrase = {
  id: string;
  text_ja: string;
  reading: string | null;
  translation: string | null;
  tags: string; // JSON string array
  tts_path: string | null;
  tts_provider: string | null;
  tts_voice: string | null;
  tts_error: string | null;
  text_en: string | null;
  tts_en_path: string | null;
  tts_en_voice: string | null;
  tts_en_error: string | null;
  sheet_id: string | null;
  created_at: number;
  recordings: Recording[];
  annotations: Annotation[];
};

export function parseTags(p: Phrase): string[] {
  try {
    const arr = JSON.parse(p.tags);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}
