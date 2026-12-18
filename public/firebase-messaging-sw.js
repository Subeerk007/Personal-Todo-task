// Unified Service Worker: PWA Installability + Firebase Background Push Notifications
importScripts("https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js");

const CACHE_NAME = "task-tracker-shell-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(["/icon-192.png", "/icon-512.png"]))
      .catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

// Network-first fetch handler for same-origin navigation/assets (keeps live Firebase & quotes fresh)
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).catch(() => caches.match(event.request))
    );
  }
});

// Read config from search params if passed, or default to standard Firebase web config
const urlParams = new URLSearchParams(self.location.search);

firebase.initializeApp({
  apiKey: urlParams.get("apiKey") || "AIzaSyClK2djeryt-qkz6xuOPMvJzdi7G_rG3nA",
  authDomain: urlParams.get("authDomain") || "to-do-task-976df.firebaseapp.com",
  projectId: urlParams.get("projectId") || "to-do-task-976df",
  storageBucket: urlParams.get("storageBucket") || "to-do-task-976df.firebasestorage.app",
  messagingSenderId: urlParams.get("messagingSenderId") || "473344876826",
  appId: urlParams.get("appId") || "1:473344876826:web:3459ce61943f1597834ca3",
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log("[firebase-messaging-sw.js] Background notification received:", payload);

  const notificationTitle = payload.notification?.title || "Task Reminder ⏰";
  const notificationOptions = {
    body: payload.notification?.body || "You have a scheduled task reminder!",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    data: payload.data || {},
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});
