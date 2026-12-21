export default defineAppConfig({
  ui: {
    colors: {
      primary: "emerald",
      neutral: "slate",
    },
    button: {
      defaultVariants: {
        size: "md",
      },
    },
    card: {
      slots: {
        root: "rounded-2xl",
      },
    },
    input: {
      slots: {
        root: "w-full",
      },
    },
    textarea: {
      slots: {
        root: "w-full",
      },
    },
    select: {
      slots: {
        base: "w-full",
      },
    },
  },
});
