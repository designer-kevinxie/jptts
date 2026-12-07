"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { loadDuration, silentWavUrl } from "./practice-audio";
import type { Phrase } from "./types";

type Mode = "shadow" | "produce";

type Props = {
  /** 当前筛选出来的句子，按这个顺序练 */
  phrases: Phrase[];
  onClose: () => void;
};

const MODES: { key: Mode; label: string; hint: string }[] = [
  { key: "shadow", label: "听读", hint: "范读 → 间隔（你跟读）" },
  { key: "produce", label: "中译日", hint: "看中文 → 间隔（你说）→ 范读对答案" },
];

export default function PracticeMode({ phrases, onClose }: Props) {
  // 只练有日语音频的
  const pool = phrases.filter((p) => p.tts_path);

  const [started, setStarted] = useState(false);
  const [mode, setMode] = useState<Mode>("shadow");
  const [shuffle, setShuffle] = useState(false);
  const [gapRatio, setGapRatio] = useState(1);
  const [pos, setPos] = useState(0);
  const [phase, setPhase] = useState<"prompt" | "playing" | "gap">("playing");
  const [paused, setPaused] = useState(false);
  const [done, setDone] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const orderRef = useRef<number[]>([]);
  const posRef = useRef(0);
  const runningRef = useRef(false);
  // 每次播放建立一个"当前等待"，暂停/跳过时能立刻打断
  const resolveRef = useRef<((v: "ended" | "aborted") => void) | null>(null);

  const settle = (v: "ended" | "aborted") => {
    const r = resolveRef.current;
    resolveRef.current = null;
    r?.(v);
  };

  /** 播一个 URL，播完或被打断时 resolve */
  const playUrl = useCallback((url: string) => {
    return new Promise<"ended" | "aborted">((resolve) => {
      resolveRef.current = resolve;
      const a = audioRef.current;
      if (!a) return settle("aborted");
      a.src = url;
      a.onended = () => settle("ended");
      a.onerror = () => settle("ended"); // 单句坏了就跳过，别卡住整个会话
      a.play().catch(() => settle("aborted"));
    });
  }, []);

  /** 静音间隔：播真静音而不是 setTimeout，锁屏才不会被系统掐断 */
  const playSilence = useCallback(
    async (seconds: number) => {
      if (seconds <= 0.05) return "ended" as const;
      const url = silentWavUrl(seconds);
      try {
        return await playUrl(url);
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    [playUrl]
  );

  const setMediaSession = useCallback((p: Phrase, index: number, total: number) => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: p.text_ja,
      artist: p.translation || "",
      album: `日语语音库 ${index + 1}/${total}`,
    });
  }, []);

  /** 主循环 */
  const run = useCallback(async () => {
    while (runningRef.current && posRef.current < orderRef.current.length) {
      const p = pool[orderRef.current[posRef.current]];
      setPos(posRef.current);
      if (!p?.tts_path) {
        posRef.current++;
        continue;
      }
      setMediaSession(p, posRef.current, orderRef.current.length);

      const url = `/api/audio/${p.tts_path}`;
      const dur = await loadDuration(url);
      if (!runningRef.current) return;

      // 中译日：先给你时间自己说，再放答案
      if (mode === "produce") {
        setPhase("prompt");
        if ((await playSilence(Math.max(2.5, dur * 1.3))) === "aborted") return;
        if (!runningRef.current) return;
      }

      setPhase("playing");
      if ((await playUrl(url)) === "aborted") return;
      if (!runningRef.current) return;

      if (gapRatio > 0) {
        setPhase("gap");
        if ((await playSilence(dur * gapRatio)) === "aborted") return;
        if (!runningRef.current) return;
      }

      posRef.current++;
    }
    if (runningRef.current) {
      runningRef.current = false;
      setDone(true);
    }
  }, [pool, mode, gapRatio, playUrl, playSilence, setMediaSession]);

  function start() {
    const idx = pool.map((_, i) => i);
    if (shuffle) {
      for (let i = idx.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [idx[i], idx[j]] = [idx[j], idx[i]];
      }
    }
    orderRef.current = idx;
    posRef.current = 0;
    runningRef.current = true;
    setDone(false);
    setPaused(false);
    setStarted(true);
    // 用户手势里必须先 play 一次，否则 iOS 后续的自动播放会被拦
    audioRef.current?.play().catch(() => {});
    run();
  }

  function togglePause() {
    const a = audioRef.current;
    if (!a) return;
    if (paused) {
      a.play().catch(() => {});
      setPaused(false);
    } else {
      a.pause();
      setPaused(true);
    }
  }

  const jump = useCallback(
    (delta: number) => {
      const next = posRef.current + delta;
      if (next < 0 || next >= orderRef.current.length) return;
      posRef.current = next;
      settle("aborted");
      // 打断后重启循环
      setTimeout(() => {
        if (runningRef.current) run();
      }, 0);
    },
    [run]
  );

  const stop = useCallback(() => {
    runningRef.current = false;
    settle("aborted");
    audioRef.current?.pause();
    if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
      navigator.mediaSession.metadata = null;
    }
  }, []);

  // 锁屏 / 耳机线控
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    ms.setActionHandler("play", () => togglePause());
    ms.setActionHandler("pause", () => togglePause());
    ms.setActionHandler("nexttrack", () => jump(1));
    ms.setActionHandler("previoustrack", () => jump(-1));
    return () => {
      ms.setActionHandler("play", null);
      ms.setActionHandler("pause", null);
      ms.setActionHandler("nexttrack", null);
      ms.setActionHandler("previoustrack", null);
    };
  });

  useEffect(() => () => stop(), [stop]);

  function close() {
    stop();
    onClose();
  }

  const current = started ? pool[orderRef.current[pos]] : undefined;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-stone-900 text-white">
      <audio ref={audioRef} playsInline />

      <div className="flex items-center justify-between px-5 py-4">
        <span className="text-sm text-stone-400">
          {started ? `${pos + 1} / ${orderRef.current.length}` : `共 ${pool.length} 句`}
        </span>
        <button onClick={close} className="text-stone-400 transition hover:text-white">
          ✕ 退出
        </button>
      </div>

      {!started ? (
        /* ---------- 开始前的设置 ---------- */
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-6 pb-16">
          <div>
            <p className="mb-2 text-xs text-stone-400">模式</p>
            <div className="space-y-2">
              {MODES.map((m) => (
                <button
                  key={m.key}
                  onClick={() => setMode(m.key)}
                  className={`w-full rounded-xl px-4 py-3 text-left transition ${
                    mode === m.key ? "bg-rose-500" : "bg-stone-800 hover:bg-stone-700"
                  }`}
                >
                  <span className="font-medium">{m.label}</span>
                  <p className="mt-0.5 text-xs opacity-70">{m.hint}</p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs text-stone-400">跟读间隔</p>
            <div className="flex gap-2">
              {[
                { v: 0, l: "无" },
                { v: 1, l: "等长" },
                { v: 1.5, l: "1.5 倍" },
              ].map((g) => (
                <button
                  key={g.v}
                  onClick={() => setGapRatio(g.v)}
                  className={`flex-1 rounded-lg py-2 text-sm transition ${
                    gapRatio === g.v ? "bg-rose-500" : "bg-stone-800 hover:bg-stone-700"
                  }`}
                >
                  {g.l}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={shuffle}
              onChange={(e) => setShuffle(e.target.checked)}
              className="h-4 w-4 accent-rose-500"
            />
            随机顺序
          </label>

          <button
            onClick={start}
            disabled={pool.length === 0}
            className="rounded-xl bg-rose-500 py-4 text-lg font-medium transition hover:bg-rose-600 disabled:opacity-40"
          >
            {pool.length === 0 ? "没有可练的句子" : "▶ 开始练习"}
          </button>
          <p className="text-center text-xs text-stone-500">
            练的是当前筛选出的句子。可锁屏，耳机线控能暂停和切换。
          </p>
        </div>
      ) : done ? (
        /* ---------- 练完 ---------- */
        <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 pb-16">
          <p className="text-2xl font-bold">练完了 🎉</p>
          <p className="text-stone-400">{orderRef.current.length} 句</p>
          <div className="flex gap-3">
            <button onClick={start} className="rounded-xl bg-rose-500 px-6 py-3 font-medium">
              再来一轮
            </button>
            <button onClick={close} className="rounded-xl bg-stone-800 px-6 py-3">
              退出
            </button>
          </div>
        </div>
      ) : (
        /* ---------- 播放中 ---------- */
        <>
          <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-6 pb-4">
            {/* 中译日模式下，答案播出来之前只给中文 */}
            {mode === "produce" && phase === "prompt" ? (
              <>
                <p className="text-2xl leading-relaxed">{current?.translation || "（无中文）"}</p>
                <p className="mt-6 text-sm text-rose-400">用日语说出来…</p>
              </>
            ) : (
              <>
                <p lang="ja" className="text-2xl font-medium leading-relaxed tracking-wide">
                  {current?.text_ja}
                </p>
                {current?.translation && (
                  <p className="mt-4 text-base text-stone-400">{current.translation}</p>
                )}
                {phase === "gap" && (
                  <p className="mt-6 text-sm text-rose-400">跟读…</p>
                )}
              </>
            )}
          </div>

          <div className="flex items-center justify-center gap-6 px-6 pb-14">
            <button
              onClick={() => jump(-1)}
              className="rounded-full bg-stone-800 px-5 py-3 transition hover:bg-stone-700"
            >
              ⏮
            </button>
            <button
              onClick={togglePause}
              className="rounded-full bg-rose-500 px-8 py-4 text-lg transition hover:bg-rose-600"
            >
              {paused ? "▶" : "⏸"}
            </button>
            <button
              onClick={() => jump(1)}
              className="rounded-full bg-stone-800 px-5 py-3 transition hover:bg-stone-700"
            >
              ⏭
            </button>
          </div>
        </>
      )}
    </div>
  );
}
