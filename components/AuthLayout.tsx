import type { ReactNode } from "react";
import type { Settings } from "@/lib/types";
import Brand from "./Brand";
import { publicSettings } from "@/lib/config";

export default function AuthLayout({
  settings,
  children,
}: {
  settings: Settings;
  children: ReactNode;
}) {
  const background = settings.theme.loginBg;
  return (
    <div
      className="login-page"
      style={background ? { backgroundImage: `url("${background}")` } : undefined}
    >
      <div className="login-inner">
        <div className="login-brand">
          <Brand settings={publicSettings(settings)} variant="logo" />
          <h1>{settings.site.name}</h1>
          {settings.site.description && <p>{settings.site.description}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}
