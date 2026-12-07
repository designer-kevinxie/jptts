import { env } from "../env";
import { azure } from "./azure";
import { elevenlabs } from "./elevenlabs";
import { mock } from "./mock";
import type { TTSProvider } from "./types";

/** 以后要加别的引擎，在这里注册即可 */
const providers: Record<string, TTSProvider> = {
  azure,
  elevenlabs,
  mock,
};

export function getProvider(name?: string): TTSProvider {
  const key = name || env.provider;
  const p = providers[key];
  if (!p) throw new Error(`未知 TTS provider: ${key}（可选：${Object.keys(providers).join(" / ")}）`);
  return p;
}
