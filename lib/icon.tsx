import { ImageResponse } from "next/og";

/**
 * 应用图标。用 next/og 动态生成，避免往仓库里放二进制文件。
 *
 * 只用拉丁字母 "JP"：ImageResponse 背后的 Satori 需要显式内嵌字体才能渲染 CJK，
 * 而内嵌一份日文字体要好几 MB，不值得。
 */
export function appIcon(size: number) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f43f5e",
          color: "#ffffff",
          fontSize: size * 0.42,
          fontWeight: 700,
          letterSpacing: -size * 0.02,
        }}
      >
        JP
      </div>
    ),
    { width: size, height: size }
  );
}
