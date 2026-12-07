"use client";

import { useMemo, useState } from "react";
import type { Phrase } from "./types";

type Props = {
  phrases: Phrase[];
  /** 选中某个语法点后，主列表筛到含该标注的句子 */
  onPick: (text: string) => void;
  onClose: () => void;
};

type Entry = { text: string; count: number; notes: string[] };

export default function GrammarIndex({ phrases, onPick, onClose }: Props) {
  const [q, setQ] = useState("");

  // 直接从已加载的标注聚合，不需要额外接口
  const entries = useMemo<Entry[]>(() => {
    const map = new Map<string, Entry>();
    for (const p of phrases) {
      for (const a of p.annotations) {
        const e = map.get(a.text) ?? { text: a.text, count: 0, notes: [] };
        e.count++;
        if (a.note && !e.notes.includes(a.note)) e.notes.push(a.note);
        map.set(a.text, e);
      }
    }
    return [...map.values()].sort(
      // 例句多的排前面（说明你反复遇到，更该复习），同数量按字典序
      (a, b) => b.count - a.count || a.text.localeCompare(b.text, "ja")
    );
  }, [phrases]);

  const shown = q ? entries.filter((e) => e.text.includes(q) || e.notes.some((n) => n.includes(q))) : entries;
  const multi = entries.filter((e) => e.count > 1).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-lg font-bold">语法点索引</h2>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-600">
            ✕
          </button>
        </div>
        <p className="mb-4 text-sm text-stone-500">
          从你的划词标注聚合而来，共 {entries.length} 个
          {multi > 0 && <>，其中 {multi} 个有多个例句</>}。点一下看它的全部例句。
        </p>

        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="搜索语法点或笔记…"
          className="mb-3 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-rose-400"
        />

        <ul className="-mx-1 flex-1 space-y-1.5 overflow-y-auto px-1">
          {shown.map((e) => (
            <li key={e.text}>
              <button
                onClick={() => {
                  onPick(e.text);
                  onClose();
                }}
                className="w-full rounded-lg border border-stone-200 px-3 py-2.5 text-left transition hover:border-rose-400 hover:bg-rose-50"
              >
                <span className="flex items-baseline gap-2">
                  <span lang="ja" className="font-medium">
                    {e.text}
                  </span>
                  {e.count > 1 && (
                    <span className="rounded-full bg-amber-100 px-1.5 text-xs text-amber-700">
                      {e.count} 个例句
                    </span>
                  )}
                </span>
                {e.notes.length > 0 && (
                  <p className="mt-0.5 line-clamp-2 text-xs text-stone-500">
                    {e.notes.join(" / ")}
                  </p>
                )}
              </button>
            </li>
          ))}
          {shown.length === 0 && (
            <li className="py-8 text-center text-sm text-stone-400">
              {entries.length === 0
                ? "还没有标注。在卡片上划选语法点即可添加。"
                : "没有匹配的语法点"}
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
