"use client";

import { useEffect, useState } from "react";
import { InstallPhoneIcon } from "./Icons";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

/**
 * Registers the unified PWA service worker and surfaces an "Install App"
 * button on Android/Chrome (native prompt) and iOS Safari (Add to Home Screen hint).
 */
export function PwaInstallButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [showIosTip, setShowIosTip] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Register unified Service Worker on mount so PWA installability works even
    // before notification permission is granted.
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/firebase-messaging-sw.js").catch(() => undefined);
    }

    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    if (standalone) {
      setIsInstalled(true);
      return;
    }

    const ua = window.navigator.userAgent.toLowerCase();
    const iosDevice = /iphone|ipad|ipod/.test(ua);
    setIsIos(iosDevice);

    function handleBeforeInstallPrompt(e: Event) {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    }

    function handleAppInstalled() {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowIosTip(false);
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (isInstalled || (!deferredPrompt && !isIos)) return null;

  async function handleInstallClick() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
      }
      return;
    }
    if (isIos) {
      setShowIosTip((v) => !v);
    }
  }

  return (
    <div className="relative">
      <button
        id="install-pwa-btn"
        type="button"
        onClick={handleInstallClick}
        className="flex items-center gap-1.5 rounded-2xl border border-[#FF6B4A]/40 bg-[#FF6B4A]/15 hover:bg-[#FF6B4A]/25 px-3 py-2 min-h-[40px] text-xs font-bold text-[#FF8C6B] transition-all active:scale-95"
        title="Install this app on your phone or desktop"
      >
        <InstallPhoneIcon className="w-4 h-4 shrink-0" />
        <span>Install App</span>
      </button>

      {showIosTip && (
        <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-slate-900/95 backdrop-blur-xl border border-white/15 p-3 shadow-2xl z-40 text-xs text-slate-200 animate-scaleIn">
          <p className="font-bold text-white mb-1">Install on iPhone / iPad</p>
          <p className="text-slate-300 leading-relaxed">
            Safari mein neeche <strong>Share</strong> button tap karo aur{" "}
            <strong>Add to Home Screen</strong> select karo.
          </p>
          <button
            type="button"
            onClick={() => setShowIosTip(false)}
            className="mt-2 text-[11px] font-bold text-[#FF8C6B]"
          >
            Got it
          </button>
        </div>
      )}
    </div>
  );
}
