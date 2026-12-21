import path from "node:path"
import { defineConfig } from "vitest/config"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { VitePWA } from "vite-plugin-pwa"

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/icon.svg"],
      manifest: {
        name: "Quran Hifz AI",
        short_name: "Quran Hifz",
        description: "Read, listen to, memorize and revise the Holy Quran.",
        theme_color: "#123D32",
        background_color: "#F7F4EA",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
          { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
        ],
      },
      workbox: {
        navigateFallback: "/index.html",
        globPatterns: ["**/*.{js,css,html,svg,woff2,otf}"],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes("/api/v4/"),
            handler: "NetworkFirst",
            options: { cacheName: "quran-api", networkTimeoutSeconds: 6, expiration: { maxEntries: 400 } },
          },
        ],
      },
    }),
  ],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
})
