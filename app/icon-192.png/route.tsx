import { appIcon } from "@/lib/icon";

// manifest 引用的固定路径图标（Android / 桌面 Chrome）
export function GET() {
  return appIcon(192);
}
