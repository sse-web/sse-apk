"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { detectClientArch, detectClientPlatform } from "@/lib/platforms";
import type { ApkUser, CpuArch, LauncherAppItem, PlatformId } from "@/lib/types";

interface AuthContextValue {
  user: ApkUser | null;
  loading: boolean;
  accountsUrl: string;
  detectedOs: PlatformId;
  detectedArch: CpuArch;
  osReady: boolean;
  launcherApps: LauncherAppItem[];
  refreshAuth: () => Promise<void>;
  refreshLauncher: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  accountsUrl: "https://sse-account.vercel.app",
  detectedOs: "windows",
  detectedArch: "universal",
  osReady: false,
  launcherApps: [],
  refreshAuth: async () => {},
  refreshLauncher: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<ApkUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [accountsUrl, setAccountsUrl] = useState(
    "https://sse-account.vercel.app"
  );
  const [detectedOs, setDetectedOs] = useState<PlatformId>("windows");
  const [detectedArch, setDetectedArch] = useState<CpuArch>("universal");
  const [osReady, setOsReady] = useState(false);
  const [launcherApps, setLauncherApps] = useState<LauncherAppItem[]>([]);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/me", {
        cache: "no-store",
        credentials: "include",
      });
      if (res.ok) {
        const d = await res.json();
        setUser(d.authenticated ? (d.user as ApkUser) : null);
        if (d.accountsUrl) setAccountsUrl(String(d.accountsUrl));
      }
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshLauncher = useCallback(async () => {
    try {
      const res = await fetch("/api/launcher-apps", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        if (Array.isArray(d?.apps)) {
          setLauncherApps(d.apps as LauncherAppItem[]);
        }
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    setDetectedOs(detectClientPlatform());
    setDetectedArch(detectClientArch());
    setOsReady(true);
    void refreshAuth();
    void refreshLauncher();
  }, [refreshAuth, refreshLauncher]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        accountsUrl,
        detectedOs,
        detectedArch,
        osReady,
        launcherApps,
        refreshAuth,
        refreshLauncher,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useApkAuth() {
  return useContext(AuthContext);
}
