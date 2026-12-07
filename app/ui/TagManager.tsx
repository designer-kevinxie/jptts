"use client";

import { useMemo, useState } from "react";
import { parseTags, type Phrase } from "./types";

type Props = {
  phrases: Phrase[];
  /** 改完把最新列表回灌给主界面 */
  onChanged: (phrases: unknown[]) => void;
  onClose: () => void;
};

export default function TagManager({ phrases, onChanged, onClose }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  // 直接从已加载的句子统计，不用额外请求
  const tags = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of phrases) for (const t of parseTags(p)) map.set(t, (map.get(t) ?? 0) + 1);
    return [...map.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh"));
  }, [phrases]);

  async function apply(from: string, to: string) {
    setBusy(true);
    setError("");
    setMsg("");
    const res = await fetch("/api/tags", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from, to }),
    });
    setBusy(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || "操作失败");
      return;
    }
    const data = await res.json();
    onChanged(data.phrases);
    setEditing(null);
    setMsg(
      to ? `已把「${from}」改成「${to}」，影响 ${data.affected} 句` : `已删除「${from}」，影响 ${data.affected} 句`
    );
  }

  /** 删标签连同句子。不可恢复，所以要求手动输入标签名确认 */
  async function purge(name: string, count: number) {
    const typed = prompt(
      `将永久删除带「${name}」标签的全部 ${count} 个句子（含音频、录音、标注），无法恢复。\n\n确认请输入标签名：`
    );
    if (typed === null) return;
    if (typed.trim() !== name) {
      setError("输入的标签名不一致，已取消");
      return;
    }
    setBusy(true);
    setError("");
    setMsg("");
    const res = await fetch("/api/tags", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    setBusy(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || "删除失败");
      return;
    }
    const data = await res.json();
    onChanged(data.phrases);
    setEditing(null);
    setMsg(`已删除「${name}」及其 ${data.deleted} 个句子`);
  }

  function startRename(name: string) {
    setEditing(name);
    setDraft(name);
    setMsg("");
    setError("");
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-md flex-col rounded-2xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-lg font-bold">管理标签</h2>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-600">
            ✕
          </button>
        </div>
        <p className="mb-4 text-sm text-stone-500">
          重命名会改动所有带该标签的句子，改成已存在的标签则合并。「删标签+句子」会连句子一起永久删除。
        </p>

        {msg && <p className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{msg}</p>}
        {error && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-600">{error}</p>}

        <ul className="-mx-1 flex-1 space-y-2 overflow-y-auto px-1">
          {tags.map((t) => (
            <li key={t.name} className="rounded-lg border border-stone-200 px-3 py-2.5">
              {editing === t.name ? (
                <>
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && draft.trim() && draft.trim() !== t.name) {
                        apply(t.name, draft);
                      }
                      if (e.key === "Escape") setEditing(null);
                    }}
                    autoFocus
                    className="w-full rounded border border-stone-300 px-2 py-1 text-sm outline-none focus:border-rose-400"
                  />
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      onClick={() => apply(t.name, draft)}
                      disabled={busy || !draft.trim() || draft.trim() === t.name}
                      className="rounded bg-stone-800 px-3 py-1 text-xs font-medium text-white transition hover:bg-stone-700 disabled:opacity-40"
                    >
                      {busy ? "处理中…" : "保存"}
                    </button>
                    <button
                      onClick={() => setEditing(null)}
                      className="px-2 py-1 text-xs text-stone-500 transition hover:text-stone-700"
                    >
                      取消
                    </button>
                    <button
                      onClick={() => {
                        if (confirm(`从全部 ${t.count} 个句子上移除标签「${t.name}」？句子本身不会被删除。`)) {
                          apply(t.name, "");
                        }
                      }}
                      disabled={busy}
                      className="ml-auto text-xs text-stone-400 transition hover:text-rose-500"
                    >
                      仅移除标签
                    </button>
                    <button
                      onClick={() => purge(t.name, t.count)}
                      disabled={busy}
                      className="text-xs text-rose-500 transition hover:text-rose-700"
                    >
                      删标签+句子
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="font-medium">{t.name}</span>
                  <span className="text-xs text-stone-400">{t.count} 句</span>
                  <button
                    onClick={() => startRename(t.name)}
                    className="ml-auto text-xs text-stone-400 transition hover:text-stone-700"
                  >
                    ✎ 编辑
                  </button>
                </div>
              )}
            </li>
          ))}
          {tags.length === 0 && (
            <li className="py-8 text-center text-sm text-stone-400">还没有标签</li>
          )}
        </ul>
      </div>
    </div>
  );
}
