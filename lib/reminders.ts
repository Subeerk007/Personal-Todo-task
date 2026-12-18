/**
 * Modular Reminder Engine
 *
 * Keeps reminder selection, formatting, scheduling, and delivery decoupled from UI
 * components so additional channels (e.g. Telegram bot, server push, email) can
 * be plugged in via `ReminderChannel` without touching task views.
 */

import { DEFAULT_REMINDER_TIME, REMINDER_SETTINGS_KEY } from "./taskConfig";
import {
  getDaysSinceLastUpdate,
  getTaskDisplayName,
  hasUpdateToday,
  sortTasksForToday,
  Task,
  toKey,
} from "./taskUtils";

export type ReminderSettings = {
  /** Whether daily browser reminders are enabled */
  enabled: boolean;
  /** Daily reminder time in 24h "HH:mm" format (default "10:00") */
  reminderTime: string;
  /** Local date key (YYYY-MM-DD) when the daily reminder was last sent */
  lastSentDate: string | null;
  /** Tracks whether we have already prompted the user once for permission */
  permissionAsked: boolean;
};

export type ReminderTaskSummary = {
  id: string;
  title: string;
  priority: Task["priority"];
  status: Task["status"];
  daysSinceUpdate: number;
};

export type ReminderPayload = {
  title: string;
  body: string;
  totalPending: number;
  highPriorityCount: number;
  tasks: ReminderTaskSummary[];
};

export type ReminderChannel = (payload: ReminderPayload) => Promise<boolean>;

export function getDefaultReminderSettings(): ReminderSettings {
  return {
    enabled: true,
    reminderTime: DEFAULT_REMINDER_TIME,
    lastSentDate: null,
    permissionAsked: false,
  };
}

export function loadReminderSettings(): ReminderSettings {
  if (typeof window === "undefined") return getDefaultReminderSettings();
  try {
    const raw = window.localStorage.getItem(REMINDER_SETTINGS_KEY);
    if (!raw) return getDefaultReminderSettings();
    const parsed = JSON.parse(raw) as Partial<ReminderSettings>;
    return {
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : true,
      reminderTime:
        typeof parsed.reminderTime === "string" && /^\d{2}:\d{2}$/.test(parsed.reminderTime)
          ? parsed.reminderTime
          : DEFAULT_REMINDER_TIME,
      lastSentDate: typeof parsed.lastSentDate === "string" ? parsed.lastSentDate : null,
      permissionAsked: Boolean(parsed.permissionAsked),
    };
  } catch {
    return getDefaultReminderSettings();
  }
}

export function saveReminderSettings(settings: ReminderSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(REMINDER_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / privacy-mode errors
  }
}

/**
 * Selects tasks needing an update today (not Done and no update today),
 * ordered High priority first, then longest since last update.
 */
export function getTasksNeedingUpdate<T extends Task>(tasks: T[], now: Date = new Date()): T[] {
  const pending = tasks.filter((t) => t.status !== "Done" && !hasUpdateToday(t, now));
  return sortTasksForToday(pending);
}

/**
 * Builds a channel-agnostic reminder payload usable by Browser Notifications,
 * in-app banners, or a future Telegram bot / push API.
 */
export function buildReminderPayload(
  tasksNeedingUpdate: Task[],
  now: Date = new Date()
): ReminderPayload {
  const sorted = sortTasksForToday(tasksNeedingUpdate);
  const summaries: ReminderTaskSummary[] = sorted.map((t) => ({
    id: t.id,
    title: getTaskDisplayName(t),
    priority: t.priority,
    status: t.status,
    daysSinceUpdate: getDaysSinceLastUpdate(t, now),
  }));

  const highPriorityCount = summaries.filter((t) => t.priority === "High").length;
  const topItems = summaries
    .slice(0, 3)
    .map((t) => `[${t.priority}] ${t.title}`)
    .join(" • ");
  const extraCount = Math.max(0, summaries.length - 3);

  const title =
    highPriorityCount > 0
      ? `${summaries.length} task${summaries.length === 1 ? "" : "s"} need an update (${highPriorityCount} High)`
      : `${summaries.length} task${summaries.length === 1 ? "" : "s"} need an update today`;

  const body =
    summaries.length === 0
      ? "All tasks are updated for today!"
      : extraCount > 0
        ? `${topItems} (+${extraCount} more)`
        : topItems;

  return {
    title,
    body,
    totalPending: summaries.length,
    highPriorityCount,
    tasks: summaries,
  };
}

/**
 * Checks whether the daily scheduled reminder should fire now.
 * Fires once per calendar day once `now` reaches `settings.reminderTime`.
 */
export function shouldTriggerDailyReminder(
  settings: ReminderSettings,
  tasksNeedingUpdate: Task[],
  now: Date = new Date()
): boolean {
  if (!settings.enabled || tasksNeedingUpdate.length === 0) return false;
  const todayKey = toKey(now);
  if (settings.lastSentDate === todayKey) return false;

  const [hh, mm] = settings.reminderTime.split(":").map(Number);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return false;

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const targetMinutes = hh * 60 + mm;
  return currentMinutes >= targetMinutes;
}

export function getBrowserNotificationPermission(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | "unsupported"
> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  if (Notification.permission !== "default") {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/** Browser Notification API delivery channel */
export const sendBrowserNotificationChannel: ReminderChannel = async (payload) => {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission !== "granted") return false;

  try {
    new Notification(payload.title, {
      body: payload.body,
      icon: "/marvels-spider-man-3840x2160-11990.jpeg",
      tag: "daily-task-update-reminder",
    });
    return true;
  } catch {
    return false;
  }
};

/**
 * Example extension point for Telegram / server push:
 *
 * export const sendTelegramChannel: ReminderChannel = async (payload) => {
 *   const res = await fetch("/api/reminders/telegram", {
 *     method: "POST",
 *     headers: { "Content-Type": "application/json" },
 *     body: JSON.stringify(payload),
 *   });
 *   return res.ok;
 * };
 */

export async function dispatchReminderChannels(
  payload: ReminderPayload,
  channels: ReminderChannel[] = [sendBrowserNotificationChannel]
): Promise<boolean> {
  if (payload.totalPending === 0) return false;
  const results = await Promise.allSettled(channels.map((ch) => ch(payload)));
  return results.some((r) => r.status === "fulfilled" && r.value);
}
