import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./demo.css";
import "./offline-vault.css";

export const metadata: Metadata = {
  title: "Mudasir Riaz Library | Military College Sui",
  description: "A modern library management workspace for Military College Sui, Balochistan. Knowledge, Discipline and Excellence.",
  icons: { icon: "/images/mcs-crest.png", apple: "/images/app-icon-192.png" },
  manifest: "/manifest.webmanifest",
};
export const viewport: Viewport = { themeColor: "#0b2349" };

// The HTML page installs a small, local service worker after its first online
// visit. The worker stores only public visuals and the offline help page.
const registerOfflinePage = `
if ('serviceWorker' in navigator) {
  function warmPublicAssets() {
    var worker = navigator.serviceWorker.controller;
    if (!worker) return;
    var urls = performance.getEntriesByType('resource').map(function (entry) {
      try {
        var url = new URL(entry.name);
        return url.origin === location.origin && (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/images/')) ? url.pathname + url.search : null;
      } catch (_) { return null; }
    }).filter(Boolean);
    worker.postMessage({ type: 'WARM_PUBLIC_ASSETS', urls: urls });
  }
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(function () {
      navigator.serviceWorker.ready.then(function () { warmPublicAssets(); setTimeout(warmPublicAssets, 1200); });
    }).catch(function () {});
  });
  navigator.serviceWorker.addEventListener('controllerchange', function () { setTimeout(warmPublicAssets, 300); });
}
`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}<script dangerouslySetInnerHTML={{ __html: registerOfflinePage }} /></body></html>;
}
