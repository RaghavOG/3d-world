import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        lounge: {
          900: "#07080c",
          800: "#0d0f17",
          700: "#131622",
          600: "#1b2030",
          accent: "#00f0ff",
          emerald: "#10b981",
          gold: "#f59e0b",
          coral: "#f43f5e"
        }
      },
      backdropBlur: {
        xs: '2px',
      }
    },
  },
  plugins: [],
};
export default config;
