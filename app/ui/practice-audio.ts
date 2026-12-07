/**
 * 练习模式的音频原语。
 *
 * 全部用同一个 <audio> 元素驱动，包括"静音间隔"——间隔不用 setTimeout，
 * 而是播一段等长的静音 WAV。因为 iOS 锁屏后会节流 JS 定时器，
 * 但只要音频元素还在出声，整个会话就不会被挂起。
 */

/** 生成一段 N 秒的静音 WAV，返回 blob URL（用完记得 revoke） */
export function silentWavUrl(seconds: number): string {
  const sampleRate = 8000; // 静音不需要高采样率，省内存
  const numSamples = Math.max(1, Math.floor(seconds * sampleRate));
  const dataSize = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);
  // PCM 静音就是全 0，不用再写
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

/** 取音频时长（只加载元数据，不下载整个文件） */
export function loadDuration(url: string): Promise<number> {
  return new Promise((resolve) => {
    const a = new Audio();
    a.preload = "metadata";
    const done = (d: number) => resolve(Number.isFinite(d) && d > 0 ? d : 3);
    a.onloadedmetadata = () => done(a.duration);
    a.onerror = () => done(3); // 拿不到就按 3 秒估
    a.src = url;
  });
}
