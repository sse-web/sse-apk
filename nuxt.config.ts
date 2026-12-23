export default defineNuxtConfig({
  modules: ["@nuxt/ui"],
  css: ["~/assets/css/main.css"],
  compatibilityDate: "2026-07-01",
  devtools: { enabled: false },

  runtimeConfig: {
    public: {
      defaultUiTheme: process.env.NUXT_PUBLIC_DEFAULT_UI_THEME || "bento",
    },
  },

  colorMode: {
    preference: "system",
    fallback: "dark",
    classSuffix: "",
  },

  app: {
    head: {
      title: "SSE Store — Official Multi-Platform App Distribution",
      meta: [
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        {
          name: "description",
          content:
            "Download verified Android APKs, Windows EXEs, macOS DMGs, Linux packages, and iOS builds across the SSE World ecosystem.",
        },
      ],
    },
  },

  routeRules: {
    "/api/**": {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  },
});
