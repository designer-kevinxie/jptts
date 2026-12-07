"use client";

import { useEffect, useState } from "react";
import type { Lang } from "./types";

type Voice = { id: string; name: string; lang?: Lang; label?: string };

type Props = {
  onClose: () => void;
  /** 批量重新合成后把新数据回灌给列表 */
  onResynthesized?: (phrases: unknown[]) => void;
};

const TABS: { key: Lang; label: string }[] = [
  { key: "ja", label: "日语" },
  { key: "en", label: "英语" },
];

export default function VoicePicker({ onClose, onResynthesized }: Props) {
  const [voices, setVoices] = useState<Voice[]>([]);
  const [current, setCurrent] = useState<Record<Lang, string | null>>({ ja: null, en: null });
  const [tab, setTab] = useState<Lang>("ja");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState("");
  const [bulk, setBulk] = useState("");

  useEffect(() => {
    fetch("/api/voices")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
        setVoices(data.voices);
        setCurrent(data.current);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function select(id: string) {
    setSaving(id);
    const res = await fetch("/api/voices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ voiceId: id, lang: tab }),
    });
    setSaving("");
    if (res.ok) setCurrent((c) => ({ ...c, [tab]: id }));
  }

  async function resynthesizeAll() {
    const label = tab === "en" ? "英语" : "日语";
    const scope =
      tab === "en" ? "（只重做已经生成过英文音频的句子）" : "（全部句子）";
    if (!confirm(`用当前${label}语音重新合成${scope}？句子多时会花些时间。`)) return;
    setBulk("处理中…");
    setError("");
    const res = await fetch("/api/phrases/resynthesize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lang: tab }),
    });
    if (!res.ok) {
      setBulk("");
      setError(`重新合成失败 (${res.status})`);
      return;
    }
    const data = await res.json();
    setBulk(
      `完成：成功 ${data.ok}/${data.total}${data.failed.length ? `，失败 ${data.failed.length}` : ""}`
    );
    onResynthesized?.(data.phrases);
  }

  // 没有 lang 的（如 ElevenLabs 多语言语音）在两个标签页都显示
  const shown = voices.filter((v) => !v.lang || v.lang === tab);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-md flex-col rounded-2xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">默认语音</h2>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-600">
            ✕
          </button>
        </div>

        {/* 语言切换 */}
        <div className="mb-4 flex gap-1 rounded-lg bg-stone-100 p-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex-1 rounded-md py-1.5 text-sm font-medium transition ${
                tab === t.key ? "bg-white text-stone-800 shadow-sm" : "text-stone-500"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <p className="mb-4 text-sm text-stone-500">
          {tab === "ja"
            ? "新句子将用选中的语音合成。"
            : "英文音频在你第一次点播放时才生成，换语音后已生成的可在下方批量重做。"}
        </p>

        {loading && <p className="py-8 text-center text-stone-400">加载中…</p>}
        {error && <p className="py-4 text-sm text-rose-600">{error}</p>}

        <ul className="-mx-1 flex-1 space-y-2 overflow-y-auto px-1">
          {shown.map((v) => (
            <li key={v.id}>
              <button
                onClick={() => select(v.id)}
                disabled={saving !== ""}
                className={`w-full rounded-lg border px-4 py-2.5 text-left transition ${
                  current[tab] === v.id
                    ? "border-rose-400 bg-rose-50 ring-2 ring-rose-100"
                    : "border-stone-200 hover:border-stone-300"
                }`}
              >
                <span className="font-medium">{v.name}</span>
                {current[tab] === v.id && (
                  <span className="ml-2 text-xs text-rose-500">✓ 当前</span>
                )}
                {v.label && <p className="mt-0.5 text-xs text-stone-400">{v.label}</p>}
                {saving === v.id && <span className="ml-2 text-xs text-stone-400">保存中…</span>}
              </button>
            </li>
          ))}
          {!loading && shown.length === 0 && (
            <li className="py-6 text-center text-sm text-stone-400">该语言暂无可用语音</li>
          )}
        </ul>

        {!loading && shown.length > 0 && (
          <div className="mt-5 border-t border-stone-100 pt-4">
            <button
              onClick={resynthesizeAll}
              disabled={bulk === "处理中…"}
              className="w-full rounded-lg bg-stone-800 py-2 text-sm font-medium text-white transition hover:bg-stone-700 disabled:opacity-50"
            >
              {bulk === "处理中…"
                ? "重新合成中…"
                : `用当前${tab === "en" ? "英语" : "日语"}语音重新合成`}
            </button>
            {bulk && bulk !== "处理中…" && (
              <p className="mt-2 text-xs text-emerald-600">{bulk}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
