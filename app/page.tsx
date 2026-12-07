import { isAuthedPage } from "@/lib/auth";
import App from "./ui/App";
import Login from "./ui/Login";

export const dynamic = "force-dynamic";

export default async function Page() {
  const authed = await isAuthedPage();
  return authed ? <App /> : <Login />;
}
