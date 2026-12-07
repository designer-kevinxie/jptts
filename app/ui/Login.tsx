"use client";

import { useState } from "react";

export default function Login() {
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    setBusy(false);
    if (res.ok) {
      location.reload();
    } else {
      setError("口令不正确");
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-sm ring-1 ring-stone-200"
      >
        <h1 className="mb-1 text-xl font-bold">日语语音库</h1>
        <p className="mb-6 text-sm text-stone-500">输入访问口令（API_TOKEN）</p>
        <input
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="访问口令"
          autoFocus
          className="mb-3 w-full rounded-lg border border-stone-300 px-3 py-2 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
        />
        {error && <p className="mb-3 text-sm text-rose-600">{error}</p>}
        <button
          type="submit"
          disabled={busy || !token}
          className="w-full rounded-lg bg-rose-500 py-2 font-medium text-white transition hover:bg-rose-600 disabled:opacity-50"
        >
          {busy ? "登录中…" : "进入"}
        </button>
      </form>
    </main>
  );
}
