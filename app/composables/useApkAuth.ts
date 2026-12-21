import type { ApkUser, CpuArch, LauncherAppItem, PlatformId } from "../../shared/types/apk";
import { detectClientOs } from "../../shared/utils/platforms";

export function useApkAuth() {
  const user = useState<ApkUser | null>("apk-user", () => null);
  const loading = useState<boolean>("apk-auth-loading", () => true);
  const accountsUrl = useState<string>(
    "apk-accounts-url",
    () => "https://sse-account.vercel.app"
  );
  const launcherApps = useState<LauncherAppItem[]>("apk-launcher-apps", () => []);
  const directoryUrl = useState<string>(
    "apk-directory-url",
    () => "https://sse-account.vercel.app/apps"
  );
  const detectedOs = useState<PlatformId>("apk-detected-os", () => "android");
  const detectedArch = useState<CpuArch>("apk-detected-arch", () => "universal");
  const osReady = useState<boolean>("apk-os-ready", () => false);
  const initialized = useState<boolean>("apk-auth-initialized", () => false);

  async function refresh() {
    loading.value = true;
    try {
      const data = await $fetch<{
        user?: ApkUser | null;
        accountsUrl?: string;
      }>("/api/me");
      user.value = data?.user || null;
      if (data?.accountsUrl) accountsUrl.value = data.accountsUrl;
    } catch {
      user.value = null;
    } finally {
      loading.value = false;
    }
  }

  async function loadLauncherApps() {
    try {
      const data = await $fetch<{
        apps?: LauncherAppItem[];
        directoryUrl?: string;
      }>("/api/launcher-apps");
      if (Array.isArray(data?.apps)) launcherApps.value = data.apps;
      if (data?.directoryUrl) directoryUrl.value = data.directoryUrl;
    } catch {
      /* ignore */
    }
  }

  async function signOut() {
    try {
      await $fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    user.value = null;
    if (import.meta.client) {
      window.location.href = "/";
    }
  }

  function initClient() {
    if (!import.meta.client || initialized.value) return;
    initialized.value = true;
    const os = detectClientOs();
    detectedOs.value = os.platform;
    detectedArch.value = os.arch;
    osReady.value = true;
    void refresh();
    void loadLauncherApps();
  }

  return {
    user,
    loading,
    accountsUrl,
    launcherApps,
    directoryUrl,
    detectedOs,
    detectedArch,
    osReady,
    refresh,
    signOut,
    initClient,
  };
}
