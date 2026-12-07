import { appIcon } from "@/lib/icon";

// iOS「添加到主屏幕」用的图标；Next 会自动注入 <link rel="apple-touch-icon">
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return appIcon(180);
}
