import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "日语语音库",
  description: "日语生活/工作句子语音库：TTS 范读 + 跟读录音",
  manifest: "/manifest.webmanifest",
  // iOS：全屏独立窗口 + 主屏幕上的名字
  appleWebApp: {
    capable: true,
    title: "日语语音库",
    statusBarStyle: "default",
  },
  other: {
    // Next 只输出标准化的 mobile-web-app-capable；iOS 16.4 之前的版本要靠这个旧标签才会全屏
    "apple-mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // 刘海屏下让背景铺满安全区
  viewportFit: "cover",
  themeColor: "#f43f5e",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="min-h-full bg-stone-100 text-stone-800">{children}</body>
    </html>
  );
}
