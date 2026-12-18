import {
  Category,
  MONTHS,
  MONTH_SHORT,
  PRIORITIES,
  Priority,
  STALE_THRESHOLDS,
  STATUSES,
  TaskStatus,
} from "./taskConfig";

/* ───────── Types ───────── */
export type TaskUpdate = {
  id: string;
  text: string;
  createdAt: string; // ISO 8601 string
};

export type Task = {
  id: string;
  text: string;
  title?: string;
  description?: string;
  done: boolean;
  category: Category;
  priority: Priority;
  status: TaskStatus;
  createdAt: number | string;
  updates: TaskUpdate[];
  timerDuration?: number;
  timerEnd?: number;
};

/** Task paired with its Firebase date bucket key (YYYY-MM-DD) for cross-date views */
export type TaskWithDate = Task & {
  dateKey: string;
};

export type TaskMap = Record<string, Task[]>;
export type FilterType = "all" | "pending" | "in_progress" | "completed";
export type ViewMode = "today" | "date";
export type StalenessLevel = "normal" | "amber" | "red";

export type GroupedUpdates = {
  dateKey: string;
  dateLabel: string; // e.g., "17 Dec"
  items: TaskUpdate[];
};

const PRIORITY_RANK: Record<Priority, number> = {
  High: 0,
  Medium: 1,
  Low: 2,
};

/* ───────── Date Formatting Helpers ───────── */
export function toKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

export function formatDayInfo(date: Date) {
  const weekday = date.toLocaleDateString("en-US", { weekday: "long" }).toUpperCase();
  return {
    day: date.getDate(),
    weekday,
    month: MONTHS[date.getMonth()],
    monthShort: MONTH_SHORT[date.getMonth()],
    year: date.getFullYear(),
  };
}

/** Format any date/timestamp as "17 Dec" in the user's local timezone */
export function formatShortDate(input: Date | number | string): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
}

/** Format any date/timestamp as "17 Dec 2026" in the user's local timezone */
export function formatFullShortDate(input: Date | number | string): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getDate()} ${MONTH_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

/** Format timestamp as compact time like "10:15 AM" */
export function formatShortTime(input: Date | number | string): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function parseTimestamp(value: number | string | undefined): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const num = Number(value);
    if (!Number.isNaN(num) && value.trim() !== "") return num;
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return Date.now();
}

function startOfLocalDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/* ───────── Migration & Normalization ───────── */
/**
 * Normalizes a raw task record (including legacy Firebase tasks that lack
 * priority, status, or updates[]) so old tasks continue working seamlessly.
 */
export function normalizeUpdates(rawUpdates: unknown): TaskUpdate[] {
  if (!rawUpdates) return [];
  const rawList: unknown[] = Array.isArray(rawUpdates)
    ? rawUpdates
    : typeof rawUpdates === "object"
      ? Object.values(rawUpdates as Record<string, unknown>)
      : [];

  return rawList
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item, idx) => {
      const text = typeof item.text === "string" ? item.text.trim() : "";
      const createdAt =
        typeof item.createdAt === "string" && !Number.isNaN(Date.parse(item.createdAt))
          ? item.createdAt
          : new Date().toISOString();
      const id =
        typeof item.id === "string" && item.id.trim()
          ? item.id
          : `${Date.parse(createdAt)}-${idx}`;
      return { id, text, createdAt };
    })
    .filter((u) => u.text.length > 0)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export function normalizeTask(raw: Record<string, unknown>, id: string): Task {
  const rawDone = Boolean(raw.done);
  const rawStatus = typeof raw.status === "string" ? (raw.status as TaskStatus) : undefined;
  const status: TaskStatus =
    rawStatus && STATUSES.includes(rawStatus)
      ? rawStatus
      : rawDone
        ? "Done"
        : "Pending";

  const rawPriority = typeof raw.priority === "string" ? (raw.priority as Priority) : undefined;
  const priority: Priority =
    rawPriority && PRIORITIES.includes(rawPriority) ? rawPriority : "Medium";

  const category: Category =
    raw.category === "Work" || raw.category === "Personal" || raw.category === "Study"
      ? raw.category
      : "Work";

  const updates = normalizeUpdates(raw.updates);

  return {
    id,
    text: typeof raw.text === "string" ? raw.text : typeof raw.title === "string" ? raw.title : "",
    title: typeof raw.title === "string" && raw.title.trim() ? raw.title : undefined,
    description:
      typeof raw.description === "string" && raw.description.trim() ? raw.description : undefined,
    done: status === "Done",
    category,
    priority,
    status,
    createdAt:
      typeof raw.createdAt === "number" || typeof raw.createdAt === "string"
        ? raw.createdAt
        : Date.now(),
    updates,
    timerDuration: typeof raw.timerDuration === "number" ? raw.timerDuration : undefined,
    timerEnd: typeof raw.timerEnd === "number" ? raw.timerEnd : undefined,
  };
}

/**
 * Strips undefined values before writing to Firebase Realtime Database,
 * preserving compatibility with existing fields and avoiding RTDB serialization errors.
 */
export function serializeTaskForFirebase(task: Omit<Task, "id"> | Task): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    text: task.text,
    title: task.title ?? null,
    description: task.description ?? null,
    done: task.done,
    category: task.category,
    priority: task.priority,
    status: task.status,
    createdAt: task.createdAt,
    updates: task.updates ?? [],
    timerDuration: task.timerDuration ?? null,
    timerEnd: task.timerEnd ?? null,
  };
  return payload;
}

/* ───────── Activity, Staleness & Timeline Helpers ───────── */
export function getTaskDisplayName(task: Pick<Task, "title" | "text">): string {
  return (task.title && task.title.trim()) || task.text;
}

/** Returns epoch ms of the latest update, or task creation time if no updates yet */
export function getLastActivityTimestamp(task: Task): number {
  if (task.updates && task.updates.length > 0) {
    // updates are sorted newest first, but compute max defensively
    return task.updates.reduce((latest, u) => {
      const ts = Date.parse(u.createdAt);
      return !Number.isNaN(ts) && ts > latest ? ts : latest;
    }, 0);
  }
  return parseTimestamp(task.createdAt);
}

/** Returns true if the task has at least one update recorded on `now`'s local calendar day */
export function hasUpdateToday(task: Task, now: Date = new Date()): boolean {
  if (!task.updates || task.updates.length === 0) return false;
  const todayKey = toKey(now);
  return task.updates.some((u) => {
    const d = new Date(u.createdAt);
    return !Number.isNaN(d.getTime()) && toKey(d) === todayKey;
  });
}

/** Whole local calendar days since the task's last update (or creation if never updated) */
export function getDaysSinceLastUpdate(task: Task, now: Date = new Date()): number {
  const lastTs = getLastActivityTimestamp(task);
  const diffMs = startOfLocalDay(now) - startOfLocalDay(new Date(lastTs));
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

export function getLastUpdatedLabel(daysSince: number): string {
  if (daysSince <= 0) return "Updated today";
  if (daysSince === 1) return "Updated 1 day ago";
  return `Updated ${daysSince} days ago`;
}

export function getStalenessLevel(daysSince: number, isDone: boolean): StalenessLevel {
  if (isDone) return "normal";
  if (daysSince >= STALE_THRESHOLDS.redDays) return "red";
  if (daysSince >= STALE_THRESHOLDS.amberDays) return "amber";
  return "normal";
}

/** Groups a task's updates newest-first by local date ("17 Dec") */
export function groupUpdatesByDate(updates: TaskUpdate[]): GroupedUpdates[] {
  const sorted = [...updates].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
  );
  const groups = new Map<string, GroupedUpdates>();

  for (const item of sorted) {
    const d = new Date(item.createdAt);
    if (Number.isNaN(d.getTime())) continue;
    const dateKey = toKey(d);
    const existing = groups.get(dateKey);
    if (existing) {
      existing.items.push(item);
    } else {
      groups.set(dateKey, {
        dateKey,
        dateLabel: formatShortDate(d),
        items: [item],
      });
    }
  }

  return Array.from(groups.values());
}

/**
 * Sorts tasks for Today View:
 * 1. High priority first (High -> Medium -> Low)
 * 2. Longest since last update first (oldest activity timestamp first)
 */
export function sortTasksForToday<T extends Task>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const pDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (pDiff !== 0) return pDiff;
    return getLastActivityTimestamp(a) - getLastActivityTimestamp(b);
  });
}

export function flattenTasksWithDate(taskMap: TaskMap): TaskWithDate[] {
  const result: TaskWithDate[] = [];
  for (const [dateKey, list] of Object.entries(taskMap)) {
    for (const task of list) {
      result.push({ ...task, dateKey });
    }
  }
  return result;
}

export function createTaskUpdate(text: string, targetDate?: Date): TaskUpdate {
  const now = new Date();
  let stamp = now;
  if (targetDate && toKey(targetDate) !== toKey(now)) {
    stamp = new Date(
      targetDate.getFullYear(),
      targetDate.getMonth(),
      targetDate.getDate(),
      now.getHours(),
      now.getMinutes(),
      now.getSeconds()
    );
  }
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text: text.trim(),
    createdAt: stamp.toISOString(),
  };
}

/** Returns true if a task was created on `dateKey` or has any update on `dateKey` */
export function taskHasActivityOnDate(task: TaskWithDate, dateKey: string): boolean {
  if (task.dateKey === dateKey) return true;
  return task.updates.some((u) => {
    const d = new Date(u.createdAt);
    return !Number.isNaN(d.getTime()) && toKey(d) === dateKey;
  });
}

/** Returns all dateKeys (YYYY-MM-DD) that have task creation or update activity */
export function getActiveDateKeys(allTasks: TaskWithDate[]): Set<string> {
  const keys = new Set<string>();
  for (const t of allTasks) {
    keys.add(t.dateKey);
    for (const u of t.updates) {
      const d = new Date(u.createdAt);
      if (!Number.isNaN(d.getTime())) {
        keys.add(toKey(d));
      }
    }
  }
  return keys;
}
