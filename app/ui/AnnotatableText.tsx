"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Annotation } from "./types";

type Props = {
  text: string;
  annotations: Annotation[];
  lang?: string;
  className?: string;
  onCreate: (start: number, end: number, text: string, note: string) => Promise<void>;
  onUpdateNote: (id: string, note: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};

/** 把某个文本节点里的偏移换算成整段文本里的全局下标 */
function globalOffset(container: HTMLElement, node: Node, offset: number): number {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let acc = 0;
  let n: Node | null;
  while ((n = walker.nextNode())) {
    if (n === node) return acc + offset;
    acc += n.textContent?.length ?? 0;
  }
  return acc;
}

/** 按标注切分出「普通段 / 高亮段」；重叠的后来者直接丢弃，保证切分不会乱 */
function buildSegments(text: string, annotations: Annotation[]) {
  const sorted = [...annotations]
    .filter((a) => a.start >= 0 && a.end <= text.length && a.start < a.end)
    .sort((a, b) => a.start - b.start);

  const segs: { text: string; ann?: Annotation }[] = [];
  let cursor = 0;
  for (const a of sorted) {
    if (a.start < cursor) continue; // 和前一个重叠，跳过
    if (a.start > cursor) segs.push({ text: text.slice(cursor, a.start) });
    segs.push({ text: text.slice(a.start, a.end), ann: a });
    cursor = a.end;
  }
  if (cursor < text.length) segs.push({ text: text.slice(cursor) });
  return segs;
}

export default function AnnotatableText({
  text,
  annotations,
  lang,
  className,
  onCreate,
  onUpdateNote,
  onDelete,
}: Props) {
  const ref = useRef<HTMLParagraphElement | null>(null);
  // 刚划出来、还没保存的选区
  const [pending, setPending] = useState<{ start: number; end: number; text: string } | null>(null);
  // 点开的已有标注
  const [active, setActive] = useState<Annotation | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const checkSelection = useCallback(() => {
    const sel = window.getSelection();
    const el = ref.current;
    if (!sel || sel.isCollapsed || sel.rangeCount === 0 || !el) return;
    const range = sel.getRangeAt(0);
    // 选区必须完全落在这段文字里
    if (!el.contains(range.startContainer) || !el.contains(range.endContainer)) return;

    const start = globalOffset(el, range.startContainer, range.startOffset);
    const end = globalOffset(el, range.endContainer, range.endOffset);
    if (end <= start) return;

    setActive(null);
    setDraft("");
    setPending({ start, end, text: text.slice(start, end) });
  }, [text]);

  // 点到别处就收起浮层
  useEffect(() => {
    function onDocDown(e: MouseEvent | TouchEvent) {
      const el = ref.current?.parentElement;
      if (el && !el.contains(e.target as Node)) {
        setPending(null);
        setActive(null);
      }
    }
    document.addEventListener("mousedown", onDocDown);
    document.addEventListener("touchstart", onDocDown);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      document.removeEventListener("touchstart", onDocDown);
    };
  }, []);

  async function saveNew() {
    if (!pending) return;
    setSaving(true);
    await onCreate(pending.start, pending.end, pending.text, draft);
    setSaving(false);
    setPending(null);
    setDraft("");
    window.getSelection()?.removeAllRanges();
  }

  async function saveEdit() {
    if (!active) return;
    setSaving(true);
    await onUpdateNote(active.id, draft);
    setSaving(false);
    setActive(null);
  }

  async function removeActive() {
    if (!active) return;
    setSaving(true);
    await onDelete(active.id);
    setSaving(false);
    setActive(null);
  }

  const segments = buildSegments(text, annotations);

  return (
    <div className="relative">
      <p
        ref={ref}
        lang={lang}
        className={className}
        onMouseUp={() => setTimeout(checkSelection, 0)}
        onTouchEnd={() => setTimeout(checkSelection, 120)}
      >
        {segments.map((s, i) =>
          s.ann ? (
            <mark
              key={i}
              onClick={(e) => {
                e.stopPropagation();
                setPending(null);
                setActive(s.ann!);
                setDraft(s.ann!.note ?? "");
              }}
              className={`cursor-pointer rounded px-0.5 transition ${
                s.ann.note
                  ? "bg-amber-200/80 decoration-amber-500 hover:bg-amber-300"
                  : "bg-amber-100 hover:bg-amber-200"
              } ${active?.id === s.ann.id ? "ring-2 ring-amber-400" : ""}`}
              title={s.ann.note || "（无笔记）"}
            >
              {s.text}
            </mark>
          ) : (
            <span key={i}>{s.text}</span>
          )
        )}
      </p>

      {/* 新建标注 */}
      {pending && (
        <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
          <p className="mb-2 text-xs text-amber-800">
            标注「<span className="font-medium">{pending.text}</span>」
          </p>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") saveNew();
            }}
            rows={2}
            autoFocus
            placeholder="笔记（可留空，只做高亮）"
            className="w-full resize-y rounded border border-amber-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-amber-500"
          />
          <div className="mt-2 flex gap-2">
            <button
              onClick={saveNew}
              disabled={saving}
              className="rounded-lg bg-amber-500 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-amber-600 disabled:opacity-50"
            >
              {saving ? "保存中…" : "保存标注"}
            </button>
            <button
              onClick={() => {
                setPending(null);
                window.getSelection()?.removeAllRanges();
              }}
              className="rounded-lg px-3 py-1.5 text-sm text-stone-500 transition hover:text-stone-700"
            >
              取消
            </button>
          </div>
        </div>
      )}

      {/* 查看/编辑已有标注 */}
      {active && (
        <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
          <p className="mb-2 text-xs text-amber-800">
            「<span className="font-medium">{active.text}</span>」
          </p>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") saveEdit();
            }}
            rows={2}
            autoFocus
            placeholder="笔记"
            className="w-full resize-y rounded border border-amber-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-amber-500"
          />
          <div className="mt-2 flex items-center gap-2">
            <button
              onClick={saveEdit}
              disabled={saving}
              className="rounded-lg bg-amber-500 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-amber-600 disabled:opacity-50"
            >
              {saving ? "保存中…" : "保存"}
            </button>
            <button
              onClick={() => setActive(null)}
              className="rounded-lg px-3 py-1.5 text-sm text-stone-500 transition hover:text-stone-700"
            >
              关闭
            </button>
            <button
              onClick={removeActive}
              disabled={saving}
              className="ml-auto text-xs text-stone-400 transition hover:text-rose-500"
            >
              删除标注
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
