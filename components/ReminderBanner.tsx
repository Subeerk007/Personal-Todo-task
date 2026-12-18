"use client";

import { useState } from "react";
import { ReminderPayload, ReminderSettings } from "@/lib/reminders";

type ReminderBannerProps = {
  payload: ReminderPayload;
  settings: ReminderSettings;
  permission: NotificationPermission | "unsupported";
  onRequestPermission: () => void;
  onUpdateSettings: (next: Partial<ReminderSettings>) => void;
  onSendTestNotification: () => void;
};

/**
 * In-app reminder banner for pending tasks needing an update today,
 * with inline controls for the daily browser notification schedule.
 */
export function ReminderBanner({
  payload,
  settings,
  permission,
  onRequestPermission,
  onUpdateSettings,
  onSendTestNotification,
}: ReminderBannerProps) {
  const [showSettings, setShowSettings] = useState(false);

  const hasPending = payload.totalPending > 0;

  return (
    <div
      className={`glass-panel rounded-2xl p-4 border transition-all animate-fadeUp ${
        payload.highPriorityCount > 0
          ? "border-rose-500/40 bg-gradient-to-r from-rose-950/40 via-slate-900/70 to-amber-950/30"
          : hasPending
            ? "border-amber-500/40 bg-gradient-to-r from-amber-950/35 via-slate-900/70 to-slate-900/70"
            : "border-emerald-500/30 bg-gradient-to-r from-emerald-950/30 via-slate-900/70 to-slate-900/70"
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className="text-xl shrink-0 mt-0.5">
            {hasPending ? (payload.highPriorityCount > 0 ? "🚨" : "🔔") : "✅"}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white leading-snug">{payload.title}</p>
            <p className="text-xs text-slate-300 mt-0.5 truncate">{payload.body}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {permission === "default" && (
            <button
              type="button"
              onClick={onRequestPermission}
              className="rounded-xl bg-[#FF6B4A] hover:bg-[#FF522B] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition-all active:scale-95"
            >
              Allow Daily Alerts
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className="rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-all"
          >
            ⏰ {settings.reminderTime} {settings.enabled ? "On" : "Off"}
          </button>
        </div>
      </div>

      {/* Collapsible Daily Reminder Schedule Controls */}
      {showSettings && (
        <div className="mt-3 pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-300">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => onUpdateSettings({ enabled: e.target.checked })}
                className="accent-[#FF6B4A] w-4 h-4 rounded"
              />
              <span className="font-semibold text-white">Daily browser reminder</span>
            </label>

            <label className="inline-flex items-center gap-2">
              <span className="text-slate-400">at</span>
              <input
                type="time"
                value={settings.reminderTime}
                onChange={(e) => onUpdateSettings({ reminderTime: e.target.value })}
                className="rounded-lg border border-white/15 bg-black/40 px-2.5 py-1 text-xs font-semibold text-white outline-none focus:border-[#FF6B4A]"
              />
            </label>

            <span className="text-[11px] text-slate-400">
              Permission:{" "}
              <strong
                className={
                  permission === "granted"
                    ? "text-emerald-400"
                    : permission === "denied"
                      ? "text-rose-400"
                      : "text-amber-300"
                }
              >
                {permission}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {permission === "default" && (
              <button
                type="button"
                onClick={onRequestPermission}
                className="rounded-lg bg-white/10 hover:bg-white/15 px-2.5 py-1 text-xs font-semibold text-white"
              >
                Ask Permission
              </button>
            )}
            <button
              type="button"
              onClick={onSendTestNotification}
              className="rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-2.5 py-1 text-xs font-semibold text-white transition-colors"
            >
              Test Alert Now
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
