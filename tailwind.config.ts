import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

const v = (name: string) => `hsl(var(--${name}))`;
const pair = (name: string) => ({ DEFAULT: v(name), foreground: v(`${name}-foreground`) });

export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: { sans: ["Figtree Variable", "-apple-system", "system-ui", "sans-serif"] },
      colors: {
        border: v("border"), input: v("input"), ring: v("ring"), background: v("background"), foreground: v("foreground"),
        needle: v("needle"),
        "habit-ink": v("habit-ink"),
        primary: pair("primary"), secondary: pair("secondary"), destructive: pair("destructive"), muted: pair("muted"),
        accent: pair("accent"), popover: pair("popover"), card: pair("card"),
      },
      borderRadius: { lg: "var(--radius)", md: "calc(var(--radius) - 2px)", sm: "calc(var(--radius) - 4px)" },
      transitionTimingFunction: { DEFAULT: "cubic-bezier(0.22, 1, 0.36, 1)" },
      keyframes: {
        "accordion-down": { from: { height: "0" }, to: { height: "var(--radix-accordion-content-height)" } },
        "accordion-up": { from: { height: "var(--radix-accordion-content-height)" }, to: { height: "0" } },
        fresh: { "0%, 60%": { backgroundColor: v("muted") }, "100%": { backgroundColor: v("card") } },
      },
      animation: { fresh: "fresh 2.5s ease-out", "accordion-down": "accordion-down 0.2s ease-out", "accordion-up": "accordion-up 0.2s ease-out" },
    },
  },
  plugins: [animate],
} satisfies Config;
