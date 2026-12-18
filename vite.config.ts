import { defineConfig, type Plugin } from "vite";

/**
 * The Content Security Policy. It names no other site, so the page can load and send nothing
 * outside its own origin. There is no 'unsafe-inline': all script and style comes from files.
 *
 * It is added at build only. The dev server injects inline styles, which this policy forbids.
 * Widen it only when a browser test shows the page needs it, and say why here.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

function contentSecurityPolicy(): Plugin {
  return {
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler: () => [
        { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: CONTENT_SECURITY_POLICY }, injectTo: "head-prepend" },
      ],
    },
  };
}

export default defineConfig({
  // Relative paths, so the page works at any address, e.g., under /sdr-wrapped/ on GitHub Pages.
  base: "./",
  plugins: [contentSecurityPolicy()],
  build: {
    // Never turn a small file into a data: URL. The policy above would block it.
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    sourcemap: false,
  },
  preview: { port: 4173, strictPort: true },
});
