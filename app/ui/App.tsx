"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import PhraseCard from "./PhraseCard";
import GrammarIndex from "./GrammarIndex";
import PracticeMode from "./PracticeMode";
import TagManager from "./TagManager";
import VoicePicker from "./VoicePicker";
import { parseTags, type Phrase } from "./types";

export default function App() {
  const [phrases, setPhrases] = useState<Phrase[]>([]);
  const [loading, setLoading] = useState(true);
  const [showVoices, setShowVoices] = useState(false);
  const [practicing, setPracticing] = useState(false);
  const [showGrammar, setShowGrammar] = useState(false);
  const [showTags, setShowTags] = useState(false);
  /** 只看含某个语法点标注的句子 */
  const [annFilter, setAnnFilter] = useState<string | null>(null);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  // 输入表单
  const [text, setText] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/phrases");
    if (res.ok) {
      const data = await res.json();
      setPhrases(data.phrases);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || submitting) return;
    setSubmitting(true);
    setFormError("");
    const res = await fetch("/api/phrases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // translate: true → 服务端先送去 Apps Script 翻成三语，再建卡
      body: JSON.stringify({ text, tags: tagsInput, translate: true }),
    });
    setSubmitting(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setFormError(data.error || `保存失败 (${res.status})`);
      return;
    }
    const { phrase } = await res.json();
    setPhrases((prev) => [phrase, ...prev]);
    setText("");
    if (phrase.tts_error) {
      setFormError(`句子已保存，但语音合成失败：${phrase.tts_error}`);
    }
  }

  const updatePhrase = useCallback((p: Phrase) => {
    setPhrases((prev) => prev.map((x) => (x.id === p.id ? { ...x, ...p } : x)));
  }, []);

  const removePhrase = useCallback((id: string) => {
    setPhrases((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const p of phrases) for (const t of parseTags(p)) set.add(t);
    return [...set].sort();
  }, [phrases]);

  // 新建表单里的标签：输入框仍是逗号分隔文本，点选胶囊只是往里增删
  const formTagList = useMemo(
    () =>
      tagsInput
        .split(/[,、，]/)
        .map((t) => t.trim())
        .filter(Boolean),
    [tagsInput]
  );

  function toggleFormTag(t: string) {
    const next = formTagList.includes(t)
      ? formTagList.filter((x) => x !== t)
      : [...formTagList, t];
    setTagsInput(next.join(", "));
  }

  const visible = useMemo(() => {
    return phrases.filter((p) => {
      if (activeTag && !parseTags(p).includes(activeTag)) return false;
      if (annFilter && !p.annotations.some((a) => a.text === annFilter)) return false;
      if (query) {
        const q = query.toLowerCase();
        return (
          p.text_ja.toLowerCase().includes(q) ||
          (p.text_en ?? "").toLowerCase().includes(q) ||
          (p.translation ?? "").toLowerCase().includes(q) ||
          (p.reading ?? "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [phrases, activeTag, query, annFilter]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold tracking-tight sm:text-2xl">
            日语语音库
            {/* 副标题在窄屏挤不下，直接收起 */}
            <span className="ml-2 hidden align-middle text-sm font-normal text-stone-400 sm:inline">
              TTS 范读 · 跟读录音
            </span>
          </h1>
        </div>
        <button
          onClick={() => setShowVoices(true)}
          className="shrink-0 whitespace-nowrap rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-600 transition hover:border-stone-400"
        >
          🎙 语音设置
        </button>
      </header>

      {/* 输入区 */}
      <form
        onSubmit={submit}
        className="mb-8 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200"
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submit(e);
          }}
          placeholder="中文 / 英文 / 日文都可以，自动翻译成三语。例：能请您再说明一次吗？"
          rows={3}
          className="w-full resize-y rounded-lg border border-stone-300 px-3 py-2 text-base outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100 sm:text-lg"
        />
        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <input
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="标签，逗号分隔：面试,自我介绍"
            className="flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
          />
          <button
            type="submit"
            disabled={submitting || !text.trim()}
            className="shrink-0 rounded-lg bg-rose-500 px-6 py-2 font-medium text-white transition hover:bg-rose-600 disabled:opacity-50"
          >
            {submitting ? "翻译合成中…" : "保存并合成"}
          </button>
        </div>

        {/* 已有标签直接点选，省得手打（也防止打错造成重复标签） */}
        {allTags.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-stone-400">点选：</span>
            {allTags.map((t) => {
              const on = formTagList.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleFormTag(t)}
                  className={`rounded-full px-2.5 py-0.5 text-xs transition ${
                    on
                      ? "bg-rose-500 text-white hover:bg-rose-600"
                      : "bg-white text-stone-500 ring-1 ring-stone-300 hover:ring-rose-400"
                  }`}
                >
                  {on ? `${t} ✕` : `+ ${t}`}
                </button>
              );
            })}
          </div>
        )}

        {formError && <p className="mt-2 text-sm text-rose-600">{formError}</p>}
      </form>

      {/* 筛选区 */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <button
          onClick={() => setPracticing(true)}
          disabled={visible.length === 0}
          className="rounded-full bg-stone-800 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-stone-700 disabled:opacity-40"
          title="连续播放当前筛选出的句子"
        >
          ▶ 练习 {visible.length}
        </button>
        <button
          onClick={() => setShowGrammar(true)}
          className="rounded-full border border-stone-300 bg-white px-4 py-1.5 text-sm text-stone-600 transition hover:border-stone-400"
          title="按语法点浏览（来自划词标注）"
        >
          📑 语法点
        </button>
        <button
          onClick={() => setShowTags(true)}
          className="rounded-full border border-stone-300 bg-white px-4 py-1.5 text-sm text-stone-600 transition hover:border-stone-400"
          title="重命名或删除标签"
        >
          🏷 标签
        </button>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索…"
          className="rounded-full border border-stone-300 bg-white px-4 py-1.5 text-sm outline-none focus:border-rose-400"
        />
        <button
          onClick={() => setActiveTag(null)}
          className={`rounded-full px-3 py-1.5 text-sm transition ${
            activeTag === null
              ? "bg-stone-800 text-white"
              : "bg-white text-stone-600 ring-1 ring-stone-200 hover:ring-stone-300"
          }`}
        >
          全部 {phrases.length}
        </button>
        {allTags.map((t) => (
          <button
            key={t}
            onClick={() => setActiveTag(activeTag === t ? null : t)}
            className={`rounded-full px-3 py-1.5 text-sm transition ${
              activeTag === t
                ? "bg-rose-500 text-white"
                : "bg-white text-stone-600 ring-1 ring-stone-200 hover:ring-stone-300"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {annFilter && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs text-amber-800">
            语法点：<span lang="ja" className="font-medium">{annFilter}</span>
            <button
              onClick={() => setAnnFilter(null)}
              className="ml-1 transition hover:text-amber-950"
            >
              ✕
            </button>
          </span>
        </div>
      )}

      {/* 瀑布流 */}
      {loading ? (
        <p className="py-20 text-center text-stone-400">加载中…</p>
      ) : visible.length === 0 ? (
        <p className="py-20 text-center text-stone-400">
          {phrases.length === 0 ? "还没有句子，从上面添加第一句吧 ✍️" : "没有匹配的句子"}
        </p>
      ) : (
        <div className="columns-1 gap-4 sm:columns-2 lg:columns-3">
          {visible.map((p) => (
            <PhraseCard
              key={p.id}
              phrase={p}
              onUpdate={updatePhrase}
              onDelete={removePhrase}
              onTagClick={setActiveTag}
              allTags={allTags}
            />
          ))}
        </div>
      )}

      {showTags && (
        <TagManager
          phrases={phrases}
          onChanged={(list) => {
            setPhrases(list as Phrase[]);
            // 改完名之后原来选中的标签可能已不存在，清掉免得筛出空列表
            setActiveTag(null);
          }}
          onClose={() => setShowTags(false)}
        />
      )}

      {showGrammar && (
        <GrammarIndex
          phrases={phrases}
          onPick={(t) => {
            setAnnFilter(t);
            setActiveTag(null);
            setQuery("");
          }}
          onClose={() => setShowGrammar(false)}
        />
      )}

      {practicing && (
        <PracticeMode phrases={visible} onClose={() => setPracticing(false)} />
      )}

      {showVoices && (
        <VoicePicker
          onClose={() => setShowVoices(false)}
          onResynthesized={(list) => setPhrases(list as Phrase[])}
        />
      )}
    </main>
  );
}
