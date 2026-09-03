// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// Capacitor (native Android/iOS) builds need a fully static, client-rendered
// app shell that loads from the device filesystem. The app is client-only
// (localStorage persistence, no server functions), so an SPA build is safe and
// makes the whole thing work offline inside the WebView.
const NATIVE_BUILD = process.env["CAPACITOR_BUILD"] === "true";

export default defineConfig(
  NATIVE_BUILD
    ? {
        // Static SPA shell: produces dist/index.html with inlined/pre-rendered
        // markup that hydrates client-side. No server bundle.
        tanstackStart: { spa: { enabled: true } },
        // Skip the nitro/server build for the native bundle.
        nitro: false,
      }
    : {
        // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
        // nitro/vite builds from this
        tanstackStart: { server: { entry: "server" } },
      },
);
