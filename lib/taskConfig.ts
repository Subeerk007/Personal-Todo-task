/**
 * Central configuration constants for the task tracker.
 * Edit STALE_THRESHOLDS here to adjust when stale task highlights appear.
 */

export const STALE_THRESHOLDS = {
  /** Highlight task in amber when it has no update for this many days or more */
  amberDays: 2,
  /** Highlight task in red when it has no update for this many days or more */
  redDays: 4,
} as const;

/** Default daily reminder time in 24h "HH:mm" format (10:00 AM) */
export const DEFAULT_REMINDER_TIME = "10:00";

/** Firebase Realtime Database root path for tasks (kept unchanged) */
export const DB_TASKS_PATH = "tasks";

/** LocalStorage keys */
export const QUOTE_STORAGE_KEY = "daily-quote-v1";
export const REMINDER_SETTINGS_KEY = "task-reminder-settings-v1";

export type Category = "Work" | "Personal" | "Study";
export type Priority = "High" | "Medium" | "Low";
export type TaskStatus = "Pending" | "In Progress" | "Waiting" | "Done";

export const PRIORITIES: Priority[] = ["High", "Medium", "Low"];
export const STATUSES: TaskStatus[] = ["Pending", "In Progress", "Waiting", "Done"];

export const CATEGORIES: { label: Category; color: string; bg: string }[] = [
  { label: "Work", color: "text-tagWorkText", bg: "bg-tagWork" },
  { label: "Personal", color: "text-tagPersonalText", bg: "bg-tagPersonal" },
  { label: "Study", color: "text-tagStudyText", bg: "bg-tagStudy" },
];

export const PRIORITY_STYLES: Record<
  Priority,
  { label: Priority; badge: string; activePill: string; dot: string }
> = {
  High: {
    label: "High",
    badge: "bg-rose-500/20 text-rose-300 border-rose-500/40",
    activePill: "bg-rose-500 text-white border-rose-400 shadow-sm shadow-rose-500/30",
    dot: "bg-rose-400",
  },
  Medium: {
    label: "Medium",
    badge: "bg-amber-500/20 text-amber-300 border-amber-500/40",
    activePill: "bg-amber-500 text-slate-950 border-amber-400 shadow-sm shadow-amber-500/30",
    dot: "bg-amber-400",
  },
  Low: {
    label: "Low",
    badge: "bg-sky-500/20 text-sky-300 border-sky-500/40",
    activePill: "bg-sky-500 text-white border-sky-400 shadow-sm shadow-sky-500/30",
    dot: "bg-sky-400",
  },
};

export const STATUS_STYLES: Record<
  TaskStatus,
  { label: TaskStatus; activePill: string; dot: string }
> = {
  Pending: {
    label: "Pending",
    activePill: "bg-slate-600 text-white border-slate-400",
    dot: "bg-slate-400",
  },
  "In Progress": {
    label: "In Progress",
    activePill: "bg-blue-500 text-white border-blue-400 shadow-sm shadow-blue-500/30",
    dot: "bg-blue-400",
  },
  Waiting: {
    label: "Waiting",
    activePill: "bg-amber-500 text-slate-950 border-amber-400 shadow-sm shadow-amber-500/30",
    dot: "bg-amber-400",
  },
  Done: {
    label: "Done",
    activePill: "bg-emerald-500 text-white border-emerald-400 shadow-sm shadow-emerald-500/30",
    dot: "bg-emerald-400",
  },
};

export const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export const FALLBACK_QUOTES = [
  { q: "A little progress each day adds up to big results.", a: "Satya Nani" },
  { q: "The secret of getting ahead is getting started.", a: "Mark Twain" },
  { q: "It always seems impossible until it's done.", a: "Nelson Mandela" },
  { q: "Your limitation—it's only your imagination.", a: "Unknown" },
  { q: "Push yourself, because no one else is going to do it for you.", a: "Unknown" },
  { q: "Great things never come from comfort zones.", a: "Unknown" },
  { q: "Dream it. Wish it. Do it.", a: "Unknown" },
  { q: "Success doesn't just find you. You have to go out and get it.", a: "Unknown" },
  { q: "The harder you work for something, the greater you'll feel when you achieve it.", a: "Unknown" },
  { q: "Don't stop when you're tired. Stop when you're done.", a: "Unknown" },
];
