export type UiThemeId = "bento" | "linear" | "expressive";

export interface UiThemeMeta {
  id: UiThemeId;
  name: string;
  shortName: string;
  route: string;
  icon: string;
  tagline: string;
  swatch: string;
}

export const UI_THEMES: UiThemeMeta[] = [
  {
    id: "bento",
    name: "Native Bento",
    shortName: "Bento",
    route: "/bento",
    icon: "i-lucide-layout-grid",
    tagline: "Airy App Store storefront & stats strip",
    swatch: "#10b981",
  },
  {
    id: "linear",
    name: "Linear Precision",
    shortName: "Linear",
    route: "/linear",
    icon: "i-lucide-terminal",
    tagline: "Hairline developer hub & 2-col timeline",
    swatch: "#e4e4e7",
  },
  {
    id: "expressive",
    name: "Expressive Aurora",
    shortName: "Expressive",
    route: "/expressive",
    icon: "i-lucide-sparkles",
    tagline: "Ambient hero, sidebar & floating mobile dock",
    swatch: "#8b5cf6",
  },
];

export function isValidUiTheme(val: unknown): val is UiThemeId {
  return val === "bento" || val === "linear" || val === "expressive";
}

export function useUiTheme() {
  const config = useRuntimeConfig();
  const envDefault = isValidUiTheme(config.public?.defaultUiTheme)
    ? (config.public.defaultUiTheme as UiThemeId)
    : "bento";

  const themeCookie = useCookie<UiThemeId>("sse_ui_theme", {
    default: () => envDefault,
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    path: "/",
  });

  const uiTheme = computed<UiThemeId>({
    get: () => (isValidUiTheme(themeCookie.value) ? themeCookie.value : envDefault),
    set: (val) => {
      if (isValidUiTheme(val)) {
        themeCookie.value = val;
      }
    },
  });

  const currentThemeMeta = computed<UiThemeMeta>(
    () => UI_THEMES.find((t) => t.id === uiTheme.value) || UI_THEMES[0]!
  );

  const isBento = computed(() => uiTheme.value === "bento");
  const isLinear = computed(() => uiTheme.value === "linear");
  const isExpressive = computed(() => uiTheme.value === "expressive");

  function setUiTheme(next: UiThemeId) {
    if (isValidUiTheme(next)) {
      themeCookie.value = next;
    }
  }

  return {
    uiTheme,
    currentThemeMeta,
    themes: UI_THEMES,
    isBento,
    isLinear,
    isExpressive,
    setUiTheme,
  };
}
