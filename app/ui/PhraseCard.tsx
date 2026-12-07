"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AnnotatableText from "./AnnotatableText";
import { parseTags, type Phrase } from "./types";

type Props = {
  phrase: Phrase;
  onUpdate: (p: Phrase) => void;
  onDelete: (id: string) => void;
  onTagClick: (tag: string) => void;
  /** 库里已有的全部标签，编辑时列出来直接点选 */
  allTags: string[];
};

function pickRecorderMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return "";
}

export default function PhraseCard({
  phrase,
  onUpdate,
  onDelete,
  onTagClick,
  allTags,
}: Props) {
  const [playing, setPlaying] = useState<string | null>(null); // 正在播的音频路径
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  // A/B 对比：范读结束后接着播最新录音
  const compareRef = useRef(false);

  // 编辑态
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draftZh, setDraftZh] = useState("");
  const [draftEn, setDraftEn] = useState("");
  const [draftTags, setDraftTags] = useState<string[]>([]);
  const [newTag, setNewTag] = useState("");

  const stopAudio = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    setPlaying(null);
  }, []);

  const play = useCallback(
    (relPath: string, thenLatestRecording = false) => {
      stopAudio();
      compareRef.current = thenLatestRecording;
      const audio = new Audio(`/api/audio/${relPath}`);
      audioRef.current = audio;
      setPlaying(relPath);
      audio.onended = () => {
        setPlaying(null);
        if (compareRef.current) {
          compareRef.current = false;
          const latest = phrase.recordings[phrase.recordings.length - 1];
          if (latest) play(latest.path);
        }
      };
      audio.onerror = () => {
        setPlaying(null);
        setError("音频加载失败");
      };
      audio.play().catch(() => setPlaying(null));
    },
    [phrase.recordings, stopAudio]
  );

  useEffect(() => () => stopAudio(), [stopAudio]);

  // 注意别写成 playing === path：两者都是 null 时会误判成"正在播放"
  const isPlaying = (p: string | null) => p !== null && playing === p;

  /** 合成指定语言的音频；英文是第一次点播放时才生成的 */
  async function synthesize(lang: "ja" | "en", thenPlay: boolean) {
    setBusy(lang);
    setError("");
    const res = await fetch(`/api/phrases/${phrase.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lang }),
    });
    setBusy("");
    if (!res.ok) {
      setError(`合成失败 (${res.status})`);
      return;
    }
    const { phrase: p } = await res.json();
    onUpdate({ ...phrase, ...p });
    const err = lang === "en" ? p.tts_en_error : p.tts_error;
    const path = lang === "en" ? p.tts_en_path : p.tts_path;
    if (err) {
      setError(`合成失败：${err}`);
      return;
    }
    if (thenPlay && path) play(path);
  }

  /** 播放按钮：没有音频就先合成再播 */
  function togglePlay(lang: "ja" | "en") {
    const path = lang === "en" ? phrase.tts_en_path : phrase.tts_path;
    if (isPlaying(path)) {
      stopAudio();
      return;
    }
    if (path) play(path);
    else synthesize(lang, true);
  }

  async function startRecording() {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickRecorderMime();
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        await upload(blob);
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setError("无法访问麦克风（需要 HTTPS 和麦克风权限）");
    }
  }

  function stopRecording() {
    recorderRef.current?.stop();
    recorderRef.current = null;
    setRecording(false);
  }

  async function upload(blob: Blob) {
    setUploading(true);
    const form = new FormData();
    form.append("audio", blob, "recording");
    const res = await fetch(`/api/phrases/${phrase.id}/recordings`, {
      method: "POST",
      body: form,
    });
    setUploading(false);
    if (!res.ok) {
      setError("录音上传失败");
      return;
    }
    const { recording: rec } = await res.json();
    onUpdate({ ...phrase, recordings: [...phrase.recordings, rec] });
  }

  async function deleteRecording(id: string) {
    await fetch(`/api/recordings/${id}`, { method: "DELETE" });
    onUpdate({ ...phrase, recordings: phrase.recordings.filter((r) => r.id !== id) });
  }

  async function createAnnotation(start: number, end: number, sel: string, note: string) {
    const res = await fetch(`/api/phrases/${phrase.id}/annotations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ start, end, text: sel, note }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || "标注失败");
      return;
    }
    const { annotation } = await res.json();
    onUpdate({ ...phrase, annotations: [...phrase.annotations, annotation] });
  }

  async function updateAnnotationNote(id: string, note: string) {
    const res = await fetch(`/api/annotations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note }),
    });
    if (!res.ok) {
      setError("笔记保存失败");
      return;
    }
    const { annotation } = await res.json();
    onUpdate({
      ...phrase,
      annotations: phrase.annotations.map((a) => (a.id === id ? annotation : a)),
    });
  }

  async function deleteAnnotation(id: string) {
    await fetch(`/api/annotations/${id}`, { method: "DELETE" });
    onUpdate({ ...phrase, annotations: phrase.annotations.filter((a) => a.id !== id) });
  }

  function beginEdit() {
    setDraftZh(phrase.translation ?? "");
    setDraftEn(phrase.text_en ?? "");
    setDraftTags(parseTags(phrase));
    setNewTag("");
    setEditing(true);
  }

  function toggleTag(t: string) {
    setDraftTags((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));
  }

  function addNewTag() {
    const t = newTag.trim();
    if (t && !draftTags.includes(t)) setDraftTags((cur) => [...cur, t]);
    setNewTag("");
  }

  async function saveEdit() {
    setSaving(true);
    setError("");
    const res = await fetch(`/api/phrases/${phrase.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tags: draftTags, translation: draftZh, textEn: draftEn }),
    });
    setSaving(false);
    if (!res.ok) {
      setError("保存失败");
      return;
    }
    const { phrase: p } = await res.json();
    onUpdate({ ...phrase, ...p });
    setEditing(false);
  }

  async function remove() {
    if (!confirm("删除这个句子及其所有音频？")) return;
    await fetch(`/api/phrases/${phrase.id}`, { method: "DELETE" });
    onDelete(phrase.id);
  }

  const tags = parseTags(phrase);
  const date = new Date(phrase.created_at).toLocaleDateString("zh-CN", {
    month: "short",
    day: "numeric",
  });
  // 建议里排除已选的，避免重复展示
  const suggestions = allTags.filter((t) => !draftTags.includes(t));

  return (
    <article className="mb-4 break-inside-avoid rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200 transition hover:shadow-md">
      <AnnotatableText
        text={phrase.text_ja}
        annotations={phrase.annotations.filter((a) => a.field === "ja")}
        lang="ja"
        className="text-lg font-medium leading-relaxed tracking-wide"
        onCreate={createAnnotation}
        onUpdateNote={updateAnnotationNote}
        onDelete={deleteAnnotation}
      />
      {phrase.reading && (
        <p lang="ja" className="mt-1 text-sm text-stone-400">
          {phrase.reading}
        </p>
      )}

      {editing ? (
        /* ---------- 编辑态 ---------- */
        <div className="mt-3 space-y-3 rounded-xl bg-stone-50 p-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-stone-500">中文意思</label>
            <textarea
              value={draftZh}
              onChange={(e) => setDraftZh(e.target.value)}
              rows={2}
              className="w-full resize-y rounded border border-stone-300 px-2 py-1.5 text-sm outline-none focus:border-rose-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-stone-500">
              英文版
              {phrase.tts_en_path && (
                <span className="ml-1 font-normal text-amber-600">（改动后英文语音会重新合成）</span>
              )}
            </label>
            <textarea
              value={draftEn}
              onChange={(e) => setDraftEn(e.target.value)}
              rows={2}
              lang="en"
              className="w-full resize-y rounded border border-stone-300 px-2 py-1.5 text-sm outline-none focus:border-sky-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-stone-500">标签</label>
            {/* 已选：点一下移除 */}
            <div className="mb-2 flex flex-wrap gap-1.5">
              {draftTags.length === 0 && (
                <span className="text-xs text-stone-400">未选择</span>
              )}
              {draftTags.map((t) => (
                <button
                  key={t}
                  onClick={() => toggleTag(t)}
                  className="rounded-full bg-rose-500 px-2.5 py-0.5 text-xs text-white transition hover:bg-rose-600"
                  title="点击移除"
                >
                  {t} ✕
                </button>
              ))}
            </div>
            {/* 已有标签：点一下加上 */}
            {suggestions.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {suggestions.map((t) => (
                  <button
                    key={t}
                    onClick={() => toggleTag(t)}
                    className="rounded-full bg-white px-2.5 py-0.5 text-xs text-stone-500 ring-1 ring-stone-300 transition hover:ring-rose-400"
                    title="点击添加"
                  >
                    + {t}
                  </button>
                ))}
              </div>
            )}
            <div className="flex gap-1.5">
              <input
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addNewTag();
                  }
                }}
                placeholder="新标签，回车添加"
                className="min-w-0 flex-1 rounded border border-stone-300 px-2 py-1 text-xs outline-none focus:border-rose-400"
              />
              <button
                onClick={addNewTag}
                disabled={!newTag.trim()}
                className="shrink-0 rounded border border-stone-300 px-2 py-1 text-xs text-stone-600 transition hover:border-stone-400 disabled:opacity-40"
              >
                添加
              </button>
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              onClick={saveEdit}
              disabled={saving}
              className="rounded-lg bg-stone-800 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-stone-700 disabled:opacity-50"
            >
              {saving ? "保存中…" : "保存"}
            </button>
            <button
              onClick={() => setEditing(false)}
              className="rounded-lg px-4 py-1.5 text-sm text-stone-500 transition hover:text-stone-700"
            >
              取消
            </button>
          </div>
        </div>
      ) : (
        /* ---------- 展示态 ---------- */
        <>
          {phrase.translation && (
            <p className="mt-2 text-sm text-stone-500">{phrase.translation}</p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {phrase.tts_path || !phrase.tts_error ? (
              <button
                onClick={() => togglePlay("ja")}
                disabled={busy === "ja"}
                className="flex items-center gap-1.5 rounded-full bg-rose-500 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-rose-600 disabled:opacity-50"
              >
                {busy === "ja" ? "合成中…" : isPlaying(phrase.tts_path) ? "◼ 停止" : "▶ 范读"}
              </button>
            ) : (
              <button
                onClick={() => synthesize("ja", true)}
                disabled={busy === "ja"}
                className="rounded-full bg-amber-500 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-amber-600 disabled:opacity-50"
              >
                {busy === "ja" ? "合成中…" : "⟳ 重试合成"}
              </button>
            )}

            <button
              onClick={recording ? stopRecording : startRecording}
              disabled={uploading}
              className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition ${
                recording
                  ? "animate-pulse bg-red-600 text-white"
                  : "bg-stone-100 text-stone-700 hover:bg-stone-200"
              } disabled:opacity-50`}
            >
              {uploading ? "上传中…" : recording ? "◼ 停止录音" : "🎤 跟读"}
            </button>

            {phrase.tts_path && phrase.recordings.length > 0 && (
              <button
                onClick={() => play(phrase.tts_path!, true)}
                className="rounded-full bg-stone-100 px-4 py-1.5 text-sm font-medium text-stone-700 transition hover:bg-stone-200"
                title="先播范读，再播你最新的录音"
              >
                A/B 对比
              </button>
            )}
          </div>

          {phrase.recordings.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {phrase.recordings.map((r, i) => (
                <li key={r.id} className="flex items-center gap-2 text-sm text-stone-500">
                  <button
                    onClick={() => (isPlaying(r.path) ? stopAudio() : play(r.path))}
                    className="rounded-full bg-stone-100 px-2.5 py-0.5 transition hover:bg-stone-200"
                  >
                    {isPlaying(r.path) ? "◼" : "▶"} 我的录音 {i + 1}
                  </button>
                  <span className="text-xs text-stone-300">
                    {new Date(r.created_at).toLocaleString("zh-CN", {
                      month: "numeric",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <button
                    onClick={() => deleteRecording(r.id)}
                    className="ml-auto text-xs text-stone-300 transition hover:text-rose-500"
                  >
                    删除
                  </button>
                </li>
              ))}
            </ul>
          )}

          {phrase.text_en && (
            <div className="mt-4 rounded-xl bg-stone-50 p-3">
              <div className="flex items-start gap-2">
                <span className="mt-0.5 shrink-0 rounded bg-stone-200 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-stone-500">
                  EN
                </span>
                <p lang="en" className="flex-1 text-sm leading-relaxed text-stone-600">
                  {phrase.text_en}
                </p>
              </div>
              <button
                onClick={() => togglePlay("en")}
                disabled={busy === "en"}
                className="mt-2 rounded-full bg-sky-600 px-3 py-1 text-xs font-medium text-white transition hover:bg-sky-700 disabled:opacity-50"
              >
                {busy === "en"
                  ? "合成中…"
                  : isPlaying(phrase.tts_en_path)
                    ? "◼ 停止"
                    : phrase.tts_en_path
                      ? "▶ 英文范读"
                      : "▶ 英文范读（首次需合成）"}
              </button>
              {phrase.tts_en_error && (
                <p className="mt-1.5 text-xs text-amber-600">
                  英文合成失败：{phrase.tts_en_error}
                </p>
              )}
            </div>
          )}
        </>
      )}

      {error && <p className="mt-2 text-xs text-rose-600">{error}</p>}
      {phrase.tts_error && !phrase.tts_path && (
        <p className="mt-2 text-xs text-amber-600">上次合成失败：{phrase.tts_error}</p>
      )}

      {/* 底部：标签 + 日期 + 编辑/删除 */}
      {!editing && (
        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-stone-100 pt-3">
          {tags.map((t) => (
            <button
              key={t}
              onClick={() => onTagClick(t)}
              className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-500 transition hover:bg-rose-50 hover:text-rose-600"
            >
              {t}
            </button>
          ))}
          <span className="ml-auto text-xs text-stone-300">{date}</span>
          <button
            onClick={beginEdit}
            className="text-xs text-stone-300 transition hover:text-stone-600"
            title="编辑译文、英文和标签"
          >
            ✎
          </button>
          <button
            onClick={remove}
            className="text-xs text-stone-300 transition hover:text-rose-500"
            title="删除句子"
          >
            🗑
          </button>
        </div>
      )}
    </article>
  );
}
