"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { db } from "@/lib/firebase";
import { ref, onValue, set, push, remove, update } from "firebase/database";
import {
  cancelScheduledNotificationSound,
  enableNotifications,
  listenToForegroundMessages,
  playNotificationSound,
  scheduleNotificationSound,
  stopNotificationSound,
} from "@/lib/notification";
import {
  CATEGORIES,
  Category,
  DB_TASKS_PATH,
  FALLBACK_QUOTES,
  MONTHS,
  Priority,
  QUOTE_STORAGE_KEY,
  TaskStatus,
} from "@/lib/taskConfig";
import {
  createTaskUpdate,
  FilterType,
  flattenTasksWithDate,
  formatDayInfo,
  formatShortDate,
  getActiveDateKeys,
  getTaskDisplayName,
  normalizeTask,
  serializeTaskForFirebase,
  sortTasksForToday,
  taskHasActivityOnDate,
  TaskMap,
  TaskWithDate,
  toKey,
  ViewMode,
} from "@/lib/taskUtils";
import {
  buildReminderPayload,
  dispatchReminderChannels,
  getBrowserNotificationPermission,
  getTasksNeedingUpdate,
  loadReminderSettings,
  ReminderSettings,
  requestBrowserNotificationPermission,
  saveReminderSettings,
  sendBrowserNotificationChannel,
  shouldTriggerDailyReminder,
} from "@/lib/reminders";
import {
  CalendarIcon,
  ChevronLeft,
  ChevronRight,
  CompletedIcon,
  DateIcon,
  ListIcon,
  PendingIcon,
  PlusIcon,
  SunIcon,
  TaskCheckIcon,
} from "@/components/Icons";
import { AddTaskModal } from "@/components/AddTaskModal";
import { EditModal } from "@/components/EditModal";
import { TaskCard } from "@/components/TaskCard";
import { ReminderBanner } from "@/components/ReminderBanner";
import { ExportButton } from "@/components/ExportButton";
import { PwaInstallButton } from "@/components/PwaInstallButton";

type ExtendedViewMode = ViewMode | "all";

/* ═══════════════════════════ MAIN COMPONENT ═══════════════════════════ */
export default function Home() {
  const [now, setNow] = useState<Date>(() => new Date());
  const today = useMemo(() => new Date(), []);

  const [selected, setSelected] = useState<Date>(today);
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMode, setViewMode] = useState<ExtendedViewMode>("today");

  const [tasks, setTasks] = useState<TaskMap>({});
  const [draft, setDraft] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);

  const [draftCategory, setDraftCategory] = useState<Category>("Work");
  const [filter, setFilter] = useState<FilterType>("all");
  const [hydrated, setHydrated] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskWithDate | null>(null);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [quote, setQuote] = useState<{ q: string; a: string } | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(true);
  const [fcmToken, setFcmToken] = useState<string | null>(null);
  const [dateQuickTaskId, setDateQuickTaskId] = useState<string>("");
  const [dateQuickNote, setDateQuickNote] = useState("");

  // Daily browser reminder state
  const [reminderSettings, setReminderSettings] = useState<ReminderSettings>(() =>
    loadReminderSettings()
  );
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">(
    "default"
  );

  const inputRef = useRef<HTMLInputElement>(null);
  const scheduledTimerIds = useRef(new Set<string>());

  /* ── Keep `now` ticking every 30s for day rollover & daily reminders ── */
  useEffect(() => {
    setNotifPermission(getBrowserNotificationPermission());
    const interval = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(interval);
  }, []);

  /* ── Ask browser notification permission once on initial load if not asked yet ── */
  useEffect(() => {
    const current = loadReminderSettings();
    setReminderSettings(current);

    if (!current.permissionAsked && getBrowserNotificationPermission() === "default") {
      const updated: ReminderSettings = { ...current, permissionAsked: true };
      saveReminderSettings(updated);
      setReminderSettings(updated);
      requestBrowserNotificationPermission().then((perm) => setNotifPermission(perm));
    }
  }, []);

  /* ── Initialize Push Notifications (existing FCM flow) ── */
  useEffect(() => {
    enableNotifications().then((token) => {
      if (token) {
        setFcmToken(token);
      }
      setNotifPermission(getBrowserNotificationPermission());
    });

    listenToForegroundMessages((payload) => {
      console.log("Notification payload received:", payload);
    });
  }, []);

  /* ── Schedule active countdown alarms in Web Audio ── */
  useEffect(() => {
    const activeIds = new Set<string>();
    Object.values(tasks)
      .flat()
      .forEach((task) => {
        if (task.timerEnd && !task.done && task.timerEnd > Date.now()) {
          activeIds.add(task.id);
          scheduleNotificationSound(task.id, task.timerEnd);
        }
      });

    scheduledTimerIds.current.forEach((id) => {
      if (!activeIds.has(id)) cancelScheduledNotificationSound(id);
    });
    scheduledTimerIds.current = activeIds;
  }, [tasks]);

  /* ── Sync tasks from Firebase Realtime Database (with legacy migration) ── */
  useEffect(() => {
    const tasksRef = ref(db, DB_TASKS_PATH);
    const unsubscribe = onValue(
      tasksRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.val() as Record<string, Record<string, Record<string, unknown>>>;
          const taskMap: TaskMap = {};
          for (const dateKey in data) {
            const dateTasks = data[dateKey];
            if (!dateTasks || typeof dateTasks !== "object") continue;
            taskMap[dateKey] = Object.keys(dateTasks).map((taskId) =>
              normalizeTask(dateTasks[taskId], taskId)
            );
          }
          setTasks(taskMap);
        } else {
          setTasks({});
        }
        setHydrated(true);
      },
      (error) => {
        console.error("Firebase read error:", error);
        setHydrated(true);
      }
    );

    return () => unsubscribe();
  }, []);

  /* ── Fetch daily quote ── */
  useEffect(() => {
    const todayKey = toKey(today);

    try {
      const cached = window.localStorage.getItem(QUOTE_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed.date === todayKey && parsed.quote) {
          setQuote(parsed.quote);
          setQuoteLoading(false);
          return;
        }
      }
    } catch {
      // ignore
    }

    async function fetchQuote() {
      try {
        const res = await fetch("/api/quote");
        if (!res.ok) throw new Error("API error");
        const data = await res.json();
        if (data && data[0]) {
          const q = { q: data[0].q, a: data[0].a };
          setQuote(q);
          window.localStorage.setItem(
            QUOTE_STORAGE_KEY,
            JSON.stringify({ date: todayKey, quote: q })
          );
        }
      } catch {
        const fallback = FALLBACK_QUOTES[Math.floor(Math.random() * FALLBACK_QUOTES.length)];
        setQuote(fallback);
      } finally {
        setQuoteLoading(false);
      }
    }
    fetchQuote();
  }, [today]);

  /* ── Derived state ── */
  const selectedKey = toKey(selected);
  const { day, weekday, month, monthShort, year } = formatDayInfo(selected);

  const allTasksWithDate = useMemo(() => flattenTasksWithDate(tasks), [tasks]);
  const activeDateKeys = useMemo(() => getActiveDateKeys(allTasksWithDate), [allTasksWithDate]);

  // Tasks for Today View: not Done AND have no update today, sorted High priority -> longest stale
  const todayPendingTasks = useMemo(
    () => getTasksNeedingUpdate(allTasksWithDate, now),
    [allTasksWithDate, now]
  );

  const reminderPayload = useMemo(
    () => buildReminderPayload(todayPendingTasks, now),
    [todayPendingTasks, now]
  );

  // Tasks created on OR updated on the selected calendar date
  const selectedDateTasks: TaskWithDate[] = useMemo(
    () =>
      sortTasksForToday(
        allTasksWithDate.filter((t) => taskHasActivityOnDate(t, selectedKey))
      ),
    [allTasksWithDate, selectedKey]
  );

  const sortedAllTasks = useMemo(
    () => sortTasksForToday(allTasksWithDate),
    [allTasksWithDate]
  );

  const allCompletedCount = useMemo(
    () => allTasksWithDate.filter((t) => t.done).length,
    [allTasksWithDate]
  );
  const allInProgressCount = useMemo(
    () => allTasksWithDate.filter((t) => !t.done && t.status === "In Progress").length,
    [allTasksWithDate]
  );
  const allPendingCount = useMemo(
    () => allTasksWithDate.filter((t) => !t.done && t.status !== "In Progress").length,
    [allTasksWithDate]
  );

  // Active task list based on view mode & status filter
  const scopeTasks = useMemo(() => {
    if (viewMode === "today") return todayPendingTasks;
    if (viewMode === "all") return sortTasksForToday(allTasksWithDate);
    return selectedDateTasks;
  }, [viewMode, todayPendingTasks, allTasksWithDate, selectedDateTasks]);

  const completedCount = scopeTasks.filter((t) => t.done).length;
  const inProgressCount = scopeTasks.filter((t) => !t.done && t.status === "In Progress").length;
  const pendingCount = scopeTasks.filter((t) => !t.done && t.status !== "In Progress").length;

  const filteredTasks = useMemo(() => {
    if (viewMode === "today") return scopeTasks;
    if (filter === "pending") return scopeTasks.filter((t) => !t.done && t.status !== "In Progress");
    if (filter === "in_progress") return scopeTasks.filter((t) => !t.done && t.status === "In Progress");
    if (filter === "completed") return scopeTasks.filter((t) => t.done);
    return scopeTasks;
  }, [viewMode, scopeTasks, filter]);

  /* ── Daily Reminder Scheduler (fires once a day at configured time) ── */
  useEffect(() => {
    if (!hydrated) return;
    if (!shouldTriggerDailyReminder(reminderSettings, todayPendingTasks, now)) return;

    const todayKey = toKey(now);
    const updatedSettings: ReminderSettings = {
      ...reminderSettings,
      lastSentDate: todayKey,
    };
    saveReminderSettings(updatedSettings);
    setReminderSettings(updatedSettings);

    dispatchReminderChannels(reminderPayload, [sendBrowserNotificationChannel]);
  }, [hydrated, reminderSettings, todayPendingTasks, reminderPayload, now]);

  /* ── Calendar grid ── */
  const firstOfMonth = new Date(viewYear, viewMonth, 1);
  const startWeekday = firstOfMonth.getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();
  const cells: { date: Date; isCurrentMonth: boolean }[] = [];
  for (let i = startWeekday - 1; i >= 0; i--) {
    cells.push({
      date: new Date(viewYear, viewMonth - 1, prevMonthDays - i),
      isCurrentMonth: false,
    });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ date: new Date(viewYear, viewMonth, d), isCurrentMonth: true });
  }
  const remaining = 42 - cells.length;
  for (let d = 1; d <= remaining; d++) {
    cells.push({
      date: new Date(viewYear, viewMonth + 1, d),
      isCurrentMonth: false,
    });
  }

  /* ── Navigation Handlers ── */
  function goPrevMonth() {
    setViewMonth((m) => (m === 0 ? 11 : m - 1));
    if (viewMonth === 0) setViewYear((y) => y - 1);
  }
  function goNextMonth() {
    setViewMonth((m) => (m === 11 ? 0 : m + 1));
    if (viewMonth === 11) setViewYear((y) => y + 1);
  }
  function goToday() {
    const freshToday = new Date();
    setSelected(freshToday);
    setViewMonth(freshToday.getMonth());
    setViewYear(freshToday.getFullYear());
    setViewMode("today");
  }

  /* ── Firebase Task Mutation Helpers ── */
  function persistTaskUpdate(dateKey: string, taskId: string, updater: (t: TaskWithDate) => TaskWithDate) {
    let nextTask: TaskWithDate | null = null;

    setTasks((prev) => {
      const currentList = prev[dateKey] || [];
      return {
        ...prev,
        [dateKey]: currentList.map((t) => {
          if (t.id !== taskId) return t;
          nextTask = updater({ ...t, dateKey });
          return nextTask;
        }),
      };
    });

    const sourceList = tasks[dateKey] || [];
    const existing = sourceList.find((t) => t.id === taskId);
    const updatedTask = nextTask || (existing ? updater({ ...existing, dateKey }) : null);
    if (!updatedTask) return;

    try {
      const taskRef = ref(db, `${DB_TASKS_PATH}/${dateKey}/${taskId}`);
      set(taskRef, serializeTaskForFirebase(updatedTask)).catch((err) =>
        console.error("Firebase update error:", err)
      );
    } catch (e) {
      console.error("Firebase connection error:", e);
    }
  }

  function addTask(
    text: string,
    title: string,
    desc: string,
    category: Category,
    priority: Priority,
    status: TaskStatus
  ) {
    const targetDateKey = viewMode === "date" ? selectedKey : toKey(new Date());
    const dateRef = ref(db, `${DB_TASKS_PATH}/${targetDateKey}`);
    const newTaskRef = push(dateRef);
    const newId = newTaskRef.key || Date.now().toString();

    const newTask = {
      id: newId,
      text,
      title: title || undefined,
      description: desc || undefined,
      done: status === "Done",
      category,
      priority,
      status,
      createdAt: Date.now(),
      updates: [],
    };

    setShowAddModal(false);
    setDraft("");

    setTasks((prev) => {
      const currentList = prev[targetDateKey] || [];
      return { ...prev, [targetDateKey]: [newTask, ...currentList] };
    });

    try {
      set(newTaskRef, serializeTaskForFirebase(newTask)).catch((err) => {
        console.error("Firebase push error:", err);
      });
    } catch (e) {
      console.error("Firebase connection error:", e);
    }
  }

  const toggleTask = useCallback(
    (task: TaskWithDate) => {
      const nextDone = !task.done;
      const nextStatus: TaskStatus = nextDone ? "Done" : "Pending";
      persistTaskUpdate(task.dateKey, task.id, (t) => ({
        ...t,
        done: nextDone,
        status: nextStatus,
      }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks]
  );

  const changePriority = useCallback(
    (task: TaskWithDate, priority: Priority) => {
      persistTaskUpdate(task.dateKey, task.id, (t) => ({
        ...t,
        priority,
      }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks]
  );

  const changeStatus = useCallback(
    (task: TaskWithDate, status: TaskStatus) => {
      persistTaskUpdate(task.dateKey, task.id, (t) => ({
        ...t,
        status,
        done: status === "Done",
      }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks]
  );

  const addTaskUpdate = useCallback(
    (task: TaskWithDate, text: string, targetDate?: Date) => {
      const effectiveDate = targetDate ?? (viewMode === "date" ? selected : undefined);
      const entry = createTaskUpdate(text, effectiveDate);
      persistTaskUpdate(task.dateKey, task.id, (t) => ({
        ...t,
        updates: [entry, ...t.updates].sort(
          (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
        ),
      }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks, viewMode, selected]
  );

  function handleDateQuickSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = dateQuickNote.trim();
    if (!trimmed || sortedAllTasks.length === 0) return;
    const target =
      sortedAllTasks.find((t) => `${t.dateKey}::${t.id}` === dateQuickTaskId) ||
      sortedAllTasks[0];
    if (!target) return;
    addTaskUpdate(target, trimmed, selected);
    setDateQuickNote("");
  }

  const editTaskUpdate = useCallback(
    (task: TaskWithDate, updateId: string, newText: string) => {
      persistTaskUpdate(task.dateKey, task.id, (t) => ({
        ...t,
        updates: t.updates.map((u) => (u.id === updateId ? { ...u, text: newText } : u)),
      }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks]
  );

  const deleteTaskUpdate = useCallback(
    (task: TaskWithDate, updateId: string) => {
      persistTaskUpdate(task.dateKey, task.id, (t) => ({
        ...t,
        updates: t.updates.filter((u) => u.id !== updateId),
      }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks]
  );

  const deleteTask = useCallback((task: TaskWithDate) => {
    setTasks((prev) => {
      const currentList = prev[task.dateKey] || [];
      return {
        ...prev,
        [task.dateKey]: currentList.filter((t) => t.id !== task.id),
      };
    });

    try {
      const taskRef = ref(db, `${DB_TASKS_PATH}/${task.dateKey}/${task.id}`);
      remove(taskRef).catch((err) => console.error("Firebase remove error:", err));
    } catch (e) {
      console.error("Firebase connection error:", e);
    }
  }, []);

  const handleAlarmTriggered = useCallback((_taskId: string) => {
    playNotificationSound(true);

    if (typeof window !== "undefined" && Notification.permission === "granted") {
      new Notification("⏰ Task Alarm Expired!", {
        body: "Your task timer has ended! Click Stop Alarm in app.",
        icon: "/marvels-spider-man-3840x2160-11990.jpeg",
      });
    }
  }, []);

  const handleStopTimer = useCallback(
    (task: TaskWithDate) => {
      stopNotificationSound();
      cancelScheduledNotificationSound(task.id);

      setTasks((prev) => {
        const currentList = prev[task.dateKey] || [];
        return {
          ...prev,
          [task.dateKey]: currentList.map((t) =>
            t.id === task.id ? { ...t, timerDuration: undefined, timerEnd: undefined } : t
          ),
        };
      });

      try {
        const taskRef = ref(db, `${DB_TASKS_PATH}/${task.dateKey}/${task.id}`);
        update(taskRef, { timerDuration: null, timerEnd: null }).catch((err) =>
          console.error("Firebase update error:", err)
        );
      } catch (e) {
        console.error("Firebase connection error:", e);
      }
    },
    []
  );

  function saveEditedTask(updated: TaskWithDate) {
    if (updated.timerEnd && !updated.done) {
      scheduleNotificationSound(updated.id, updated.timerEnd);
    } else {
      cancelScheduledNotificationSound(updated.id);
    }

    setTasks((prev) => {
      const currentList = prev[updated.dateKey] || [];
      return {
        ...prev,
        [updated.dateKey]: currentList.map((t) => (t.id === updated.id ? updated : t)),
      };
    });
    setEditingTask(null);

    try {
      const taskRef = ref(db, `${DB_TASKS_PATH}/${updated.dateKey}/${updated.id}`);
      set(taskRef, serializeTaskForFirebase(updated)).catch((err) =>
        console.error("Firebase set error:", err)
      );
    } catch (e) {
      console.error("Firebase connection error:", e);
    }
  }

  /* ── Reminder Settings Handlers ── */
  function handleUpdateReminderSettings(next: Partial<ReminderSettings>) {
    const updated = { ...reminderSettings, ...next };
    setReminderSettings(updated);
    saveReminderSettings(updated);
  }

  async function handleRequestPermission() {
    const perm = await requestBrowserNotificationPermission();
    setNotifPermission(perm);
    handleUpdateReminderSettings({ permissionAsked: true });
  }

  async function handleSendTestReminder() {
    if (notifPermission === "default") {
      const perm = await requestBrowserNotificationPermission();
      setNotifPermission(perm);
    }
    const testPayload =
      todayPendingTasks.length > 0
        ? reminderPayload
        : {
            title: "Task Tracker Reminder Active",
            body: "All tasks are updated today! You will be reminded here when tasks need an update.",
            totalPending: 1,
            highPriorityCount: 0,
            tasks: [],
          };
    await dispatchReminderChannels(testPayload, [sendBrowserNotificationChannel]);
  }

  /* ════════════════════ RENDER ════════════════════ */
  return (
    <main
      className="min-h-screen relative p-3 pb-10 sm:p-4 md:p-6 lg:p-8 bg-cover bg-center bg-fixed bg-no-repeat text-white overflow-x-hidden"
      style={{
        backgroundImage: `linear-gradient(to bottom, rgba(15, 23, 42, 0.4), rgba(15, 23, 42, 0.6)), url('/marvels-spider-man-3840x2160-11990.jpeg')`,
      }}
    >
      <div className="mx-auto max-w-[1200px] relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-5 lg:gap-6">
          {/* ══════════ LEFT SIDEBAR ══════════ */}
          <aside className="space-y-5 lg:space-y-6 order-2 lg:order-1">
            {/* Date & Calendar Card */}
            <div className="glass-panel rounded-3xl p-5 sm:p-6 shadow-card animate-fadeUp">
              <div className="flex items-start justify-between mb-5">
                <div>
                  <p className="text-xs font-bold tracking-[0.2em] text-[#FF6B4A] uppercase flex items-center gap-2">
                    <span className="inline-block w-2 h-2 rounded-full bg-[#FF6B4A]"></span>
                    {weekday}
                  </p>
                  <p className="font-heading text-5xl sm:text-6xl font-extrabold text-white mt-1 leading-none tracking-tight">
                    {day}
                  </p>
                  <p className="font-heading text-base font-medium text-slate-300 mt-2">
                    {month} {year}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    A productive day leads to a better you! ✨
                  </p>
                </div>
                <button
                  id="today-button"
                  onClick={goToday}
                  className="today-btn flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15 transition-all shadow-sm"
                >
                  <CalendarIcon className="w-3.5 h-3.5 text-[#FF6B4A]" />
                  Today
                </button>
              </div>

              {/* Calendar Box */}
              <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                <div className="flex items-center justify-between mb-4 px-1">
                  <button
                    id="prev-month-btn"
                    onClick={goPrevMonth}
                    aria-label="Previous month"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-all"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <h2 className="font-heading text-sm font-bold text-white tracking-wide">
                    {MONTHS[viewMonth]} {viewYear}
                  </h2>
                  <button
                    id="next-month-btn"
                    onClick={goNextMonth}
                    aria-label="Next month"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-all"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Weekday headers */}
                <div className="grid grid-cols-7 mb-2">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((w, i) => (
                    <div key={i} className="text-center text-[11px] font-medium text-slate-400 py-1">
                      {w}
                    </div>
                  ))}
                </div>

                {/* Calendar days */}
                <div className="grid grid-cols-7 gap-y-1">
                  {cells.map(({ date: cellDate, isCurrentMonth }, idx) => {
                    const key = toKey(cellDate);
                    const isSelected = key === selectedKey && viewMode === "date";
                    const isToday = key === toKey(today);
                    const hasTasks = activeDateKeys.has(key);

                    return (
                      <button
                        key={idx}
                        onClick={() => {
                          setSelected(cellDate);
                          setViewMode("date");
                          if (!isCurrentMonth) {
                            setViewMonth(cellDate.getMonth());
                            setViewYear(cellDate.getFullYear());
                          }
                        }}
                        className={[
                          "cal-day relative mx-auto flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold transition-all",
                          !isCurrentMonth && "text-slate-600 opacity-40",
                          isSelected &&
                            "!bg-[#FF522B] text-white shadow-lg shadow-[#FF522B]/40 font-bold scale-105",
                          isToday && !isSelected && "border-2 border-[#FF522B] text-[#FF522B]",
                          !isSelected &&
                            !isToday &&
                            isCurrentMonth &&
                            "text-slate-200 hover:bg-white/10",
                          hasTasks && !isSelected && "has-tasks",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        {cellDate.getDate()}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Quote / Mountain Card */}
            <div
              className="glass-panel rounded-3xl p-6 shadow-card animate-fadeUp relative overflow-hidden bg-gradient-to-b from-[#111A2E]/80 to-[#0A101D]/90"
              style={{ animationDelay: "0.1s" }}
            >
              <div className="relative z-10 flex flex-col justify-between h-full">
                <span className="text-3xl text-[#FF6B4A] font-serif leading-none opacity-80">
                  “
                </span>
                {quoteLoading ? (
                  <div className="space-y-2 py-2">
                    <div className="h-3 w-full rounded bg-white/10 animate-pulse" />
                    <div className="h-3 w-4/5 rounded bg-white/10 animate-pulse" />
                  </div>
                ) : quote ? (
                  <div className="pt-1 pb-4">
                    <p className="text-sm font-semibold text-white leading-relaxed">{quote.q}</p>
                    <div className="mt-3 flex items-center gap-2">
                      <span className="h-0.5 w-5 bg-[#FF6B4A] rounded-full"></span>
                      <p className="text-xs font-semibold text-[#FF6B4A]">
                        {quote.a || "Keep Going!"}
                      </p>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Mountain Illustration SVG graphic */}
              <div className="absolute right-2 bottom-0 w-32 h-20 opacity-35 pointer-events-none">
                <svg viewBox="0 0 160 100" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M120 20L160 90H80L120 20Z" fill="url(#m1)" />
                  <path d="M70 40L120 90H20L70 40Z" fill="url(#m2)" />
                  <path d="M120 20L127 32L120 38L113 32L120 20Z" fill="#FF6B4A" />
                  <line x1="120" y1="20" x2="120" y2="45" stroke="#FF6B4A" strokeWidth="2" />
                  <defs>
                    <linearGradient
                      id="m1"
                      x1="120"
                      y1="20"
                      x2="120"
                      y2="90"
                      gradientUnits="userSpaceOnUse"
                    >
                      <stop stopColor="#FF6B4A" />
                      <stop offset="1" stopColor="#111A2E" stopOpacity="0" />
                    </linearGradient>
                    <linearGradient
                      id="m2"
                      x1="70"
                      y1="40"
                      x2="70"
                      y2="90"
                      gradientUnits="userSpaceOnUse"
                    >
                      <stop stopColor="#FF8266" />
                      <stop offset="1" stopColor="#111A2E" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                </svg>
              </div>
            </div>
          </aside>

          {/* ══════════ RIGHT PANEL ══════════ */}
          <section className="space-y-5 lg:space-y-6 order-1 lg:order-2">
            {/* Header + Stats */}
            <div
              className="glass-panel rounded-3xl p-5 sm:p-6 shadow-card animate-fadeUp relative overflow-hidden bg-gradient-to-r from-slate-900/80 via-slate-900/60 to-slate-900/80"
              style={{ animationDelay: "0.05s" }}
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div>
                  <h1 className="font-heading text-2xl sm:text-3xl md:text-5xl font-extrabold text-white tracking-tight flex flex-wrap items-center gap-2 sm:gap-3">
                    <span className="text-3xl sm:text-4xl animate-bounce shrink-0">👋</span>
                    <span className="text-white">Welcome back,</span>
                    <span className="relative inline-block ml-1">
                      <span className="font-handwriting text-4xl sm:text-5xl md:text-6xl font-bold bg-gradient-to-r from-[#FFB020] via-[#FF6B4A] to-[#FF3B60] bg-clip-text text-transparent transform -rotate-2 inline-block drop-shadow-md">
                        Subeer!
                      </span>
                      <svg
                        className="absolute -bottom-2 left-0 w-full h-3 text-[#FF6B4A]"
                        viewBox="0 0 100 20"
                        preserveAspectRatio="none"
                        fill="none"
                      >
                        <path
                          d="M 5 12 Q 50 18 95 6"
                          stroke="currentColor"
                          strokeWidth="4"
                          strokeLinecap="round"
                        />
                      </svg>
                    </span>
                  </h1>
                  <p className="text-xs font-medium text-slate-300 mt-2 flex items-center gap-1">
                    Stay focused, stay consistent, and make it happen. 🚀
                  </p>
                </div>

                <div className="flex items-center gap-2 sm:gap-3 self-start md:self-auto flex-wrap">
                  <div className="hidden xl:block text-right pr-2">
                    <p className="text-[11px] italic text-slate-300 font-medium">
                      &quot;Discipline today builds the success of tomorrow.&quot;
                    </p>
                    <p className="text-[10px] text-[#FF6B4A] font-semibold mt-0.5">
                      — Good Day Ahead! ☀️
                    </p>
                  </div>

                  {/* Install PWA Button (shows on supported phones/browsers when installable) */}
                  <PwaInstallButton />

                  {/* Export CSV / JSON Button */}
                  <ExportButton
                    allTasks={allTasksWithDate}
                    currentTasks={filteredTasks}
                    now={now}
                  />

                  {/* Notification Toggle Button */}
                  <button
                    onClick={() => {
                      playNotificationSound();
                      enableNotifications().then((t) => {
                        setFcmToken(t);
                        setNotifPermission(getBrowserNotificationPermission());
                      });
                    }}
                    className="flex items-center gap-1.5 rounded-2xl border border-white/10 bg-white/5 px-3 py-2 min-h-[40px] text-xs font-semibold text-white hover:bg-white/10 transition-all active:scale-95"
                    title={fcmToken ? "Click to test chime sound" : "Enable Push Notifications & Chime"}
                  >
                    <span className={fcmToken ? "text-emerald-400" : "text-amber-400"}>🔔</span>
                    <span className="hidden sm:inline">
                      {fcmToken ? "Enabled" : "Notifications"}
                    </span>
                  </button>

                  {/* Today Badge ("18 Dec 2026") */}
                  <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2 min-h-[40px] shadow-sm shrink-0">
                    <SunIcon className="w-4 h-4 text-[#FFB020]" />
                    <span className="text-xs font-semibold text-white">
                      {day} {monthShort} {year}
                    </span>
                  </div>
                </div>
              </div>

              {/* Stat Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {/* Total Tasks Card */}
                <div className="stat-card rounded-2xl p-4 flex flex-col justify-between bg-gradient-to-br from-orange-500/10 via-white/5 to-transparent border border-orange-500/20">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-orange-500/20 text-[#FF6B4A]">
                      <TaskCheckIcon />
                    </div>
                    <div>
                      <p className="font-heading text-2xl font-bold text-white">
                        {viewMode === "date" ? selectedDateTasks.length : allTasksWithDate.length}
                      </p>
                      <p className="text-[11px] font-medium text-slate-300">
                        {viewMode === "date" ? "Date Tasks" : "All Tasks"}
                      </p>
                    </div>
                  </div>
                  <div className="w-full h-1.5 bg-white/10 rounded-full mt-4 overflow-hidden">
                    <div
                      className="h-full bg-[#FF6B4A] rounded-full transition-all duration-500"
                      style={{
                        width: `${
                          (viewMode === "date" ? selectedDateTasks.length : allTasksWithDate.length) >
                          0
                            ? 100
                            : 0
                        }%`,
                      }}
                    ></div>
                  </div>
                </div>

                {/* Needs Update Today / Completed Card */}
                <div className="stat-card rounded-2xl p-4 flex flex-col justify-between bg-gradient-to-br from-emerald-500/10 via-white/5 to-transparent border border-emerald-500/20">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-400">
                      <CompletedIcon />
                    </div>
                    <div>
                      <p className="font-heading text-2xl font-bold text-white">
                        {viewMode === "date"
                          ? completedCount
                          : allTasksWithDate.filter((t) => t.done).length}
                      </p>
                      <p className="text-[11px] font-medium text-slate-300">Completed</p>
                    </div>
                  </div>
                  <div className="w-full h-1.5 bg-white/10 rounded-full mt-4 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 rounded-full transition-all duration-500"
                      style={{
                        width: `${
                          viewMode === "date"
                            ? selectedDateTasks.length > 0
                              ? (completedCount / selectedDateTasks.length) * 100
                              : 0
                            : allTasksWithDate.length > 0
                              ? (allTasksWithDate.filter((t) => t.done).length /
                                  allTasksWithDate.length) *
                                100
                              : 0
                        }%`,
                      }}
                    ></div>
                  </div>
                </div>

                {/* Needs Update Today / Pending Card */}
                <div className="stat-card rounded-2xl p-4 flex flex-col justify-between bg-gradient-to-br from-amber-500/10 via-white/5 to-transparent border border-amber-500/20">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400">
                      <PendingIcon />
                    </div>
                    <div>
                      <p className="font-heading text-2xl font-bold text-white">
                        {viewMode === "date" ? pendingCount : todayPendingTasks.length}
                      </p>
                      <p className="text-[11px] font-medium text-slate-300">
                        {viewMode === "date" ? "Pending" : "Need Update"}
                      </p>
                    </div>
                  </div>
                  <div className="w-full h-1.5 bg-white/10 rounded-full mt-4 overflow-hidden">
                    <div
                      className="h-full bg-amber-400 rounded-full transition-all duration-500"
                      style={{
                        width: `${
                          viewMode === "date"
                            ? selectedDateTasks.length > 0
                              ? (pendingCount / selectedDateTasks.length) * 100
                              : 0
                            : allTasksWithDate.length > 0
                              ? (todayPendingTasks.length / allTasksWithDate.length) * 100
                              : 0
                        }%`,
                      }}
                    ></div>
                  </div>
                </div>

                {/* Selected Date Card */}
                <div className="stat-card rounded-2xl p-4 flex flex-col justify-between bg-gradient-to-br from-blue-500/10 via-white/5 to-transparent border border-blue-500/20">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-blue-500/20 text-blue-400">
                      <DateIcon />
                    </div>
                    <div>
                      <p className="font-heading text-xl font-bold text-white leading-tight">
                        {day} {monthShort}
                      </p>
                      <p className="text-[11px] font-medium text-slate-300">
                        {viewMode === "today" ? "Today View" : "Selected Date"}
                      </p>
                    </div>
                  </div>
                  <div className="w-full h-1.5 bg-white/10 rounded-full mt-4 overflow-hidden">
                    <div className="h-full bg-blue-400 rounded-full w-full"></div>
                  </div>
                </div>
              </div>
            </div>

            {/* In-App + Daily Browser Reminder Banner */}
            <ReminderBanner
              payload={reminderPayload}
              settings={reminderSettings}
              permission={notifPermission}
              onRequestPermission={handleRequestPermission}
              onUpdateSettings={handleUpdateReminderSettings}
              onSendTestNotification={handleSendTestReminder}
            />

            {/* Add Task Input Container */}
            <div
              className="glass-panel rounded-3xl p-4 shadow-card animate-fadeUp"
              style={{ animationDelay: "0.1s" }}
            >
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="flex items-center gap-3 flex-1 rounded-2xl border border-white/10 bg-black/20 px-4 py-3">
                  <ListIcon className="w-5 h-5 text-[#FF6B4A] shrink-0" />
                  <input
                    id="task-input"
                    ref={inputRef}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        setShowAddModal(true);
                      }
                    }}
                    onClick={() => setShowAddModal(true)}
                    placeholder="Click or press Enter to add a task..."
                    readOnly
                    className="task-input flex-1 bg-transparent text-sm text-white placeholder:text-slate-400 outline-none border-none cursor-pointer"
                  />
                </div>
                <div className="flex gap-2">
                  <select
                    id="category-select"
                    value={draftCategory}
                    onChange={(e) => setDraftCategory(e.target.value as Category)}
                    className="rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-xs font-semibold text-white outline-none appearance-none cursor-pointer hover:border-white/20 transition-all"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.label} value={c.label} className="bg-slate-900 text-white">
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <button
                    id="add-task-btn"
                    onClick={() => setShowAddModal(true)}
                    className="add-btn flex-1 sm:flex-initial flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#FF6B4A] to-[#FF4500] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-orange-500/30 whitespace-nowrap hover:scale-[1.02] active:scale-[0.98] transition-all"
                  >
                    <PlusIcon className="w-4 h-4 stroke-[3]" />
                    Add Task
                  </button>
                </div>
              </div>
            </div>

            {/* Task List Section */}
            <div
              className="glass-panel rounded-3xl p-4 sm:p-6 shadow-card animate-fadeUp"
              style={{ animationDelay: "0.15s" }}
            >
              {/* View Switcher + Title */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                <div>
                  <h2 className="font-heading text-xl font-bold text-white flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FF6B4A]"></span>
                    {viewMode === "today"
                      ? "Today View"
                      : viewMode === "all"
                        ? "All Tasks"
                        : `Tasks for ${day} ${monthShort}`}
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {viewMode === "today"
                      ? "Tasks not Done without an update today — High priority & oldest first."
                      : viewMode === "all"
                        ? "Every task across dates, including tasks already updated today."
                        : `Tasks started or updated on ${day} ${monthShort}. Updates added here save directly into the task under ${day} ${monthShort}.`}
                  </p>
                </div>

                {/* View Mode + Status Tabs (Today | All | Pending | In Progress | Completed | Date) */}
                <div className="flex flex-wrap items-center gap-1 rounded-2xl bg-black/30 p-1 border border-white/5 w-full lg:w-auto">
                  <button
                    type="button"
                    onClick={() => setViewMode("today")}
                    className={`flex-1 sm:flex-initial justify-center flex items-center rounded-xl px-3 py-2 text-xs font-bold transition-all ${
                      viewMode === "today"
                        ? "bg-gradient-to-r from-[#FF6B4A] to-[#FF522B] text-white shadow-md shadow-orange-500/20"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Today
                    <span className="ml-1.5 px-1.5 py-0.5 bg-white/20 rounded-md text-[10px]">
                      {todayPendingTasks.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode("all");
                      setFilter("all");
                    }}
                    className={`flex-1 sm:flex-initial justify-center flex items-center rounded-xl px-3 py-2 text-xs font-bold transition-all ${
                      viewMode === "all" && filter === "all"
                        ? "bg-gradient-to-r from-[#FF6B4A] to-[#FF522B] text-white shadow-md shadow-orange-500/20"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    All
                    <span className="ml-1.5 px-1.5 py-0.5 bg-white/20 rounded-md text-[10px]">
                      {allTasksWithDate.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode("all");
                      setFilter("pending");
                    }}
                    className={`flex-1 sm:flex-initial justify-center flex items-center rounded-xl px-3 py-2 text-xs font-bold transition-all ${
                      viewMode === "all" && filter === "pending"
                        ? "bg-gradient-to-r from-[#FF6B4A] to-[#FF522B] text-white shadow-md shadow-orange-500/20"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Pending
                    <span className="ml-1.5 px-1.5 py-0.5 bg-white/20 rounded-md text-[10px]">
                      {allPendingCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode("all");
                      setFilter("in_progress");
                    }}
                    className={`flex-1 sm:flex-initial justify-center flex items-center rounded-xl px-3 py-2 text-xs font-bold transition-all whitespace-nowrap ${
                      viewMode === "all" && filter === "in_progress"
                        ? "bg-gradient-to-r from-[#FF6B4A] to-[#FF522B] text-white shadow-md shadow-orange-500/20"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    In Progress
                    <span className="ml-1.5 px-1.5 py-0.5 bg-white/20 rounded-md text-[10px]">
                      {allInProgressCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode("all");
                      setFilter("completed");
                    }}
                    className={`flex-1 sm:flex-initial justify-center flex items-center rounded-xl px-3 py-2 text-xs font-bold transition-all ${
                      viewMode === "all" && filter === "completed"
                        ? "bg-gradient-to-r from-[#FF6B4A] to-[#FF522B] text-white shadow-md shadow-orange-500/20"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Completed
                    <span className="ml-1.5 px-1.5 py-0.5 bg-white/20 rounded-md text-[10px]">
                      {allCompletedCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode("date");
                      setFilter("all");
                    }}
                    className={`flex-1 sm:flex-initial justify-center flex items-center rounded-xl px-3 py-2 text-xs font-bold transition-all whitespace-nowrap ${
                      viewMode === "date"
                        ? "bg-gradient-to-r from-[#FF6B4A] to-[#FF522B] text-white shadow-md shadow-orange-500/20"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {day} {monthShort}
                  </button>
                </div>
              </div>

              {/* Today View Top Banner */}
              {viewMode === "today" && (
                <div
                  className={`mb-5 rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 ${
                    todayPendingTasks.length > 0
                      ? "border-[#FF6B4A]/40 bg-[#FF6B4A]/10 text-white"
                      : "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
                  }`}
                >
                  <p className="text-xs sm:text-sm font-bold">
                    {todayPendingTasks.length > 0
                      ? `${todayPendingTasks.length} ${
                          todayPendingTasks.length === 1 ? "task needs" : "tasks need"
                        } an update today`
                      : "0 tasks need an update today — you are all caught up! 🎉"}
                  </p>
                  {allTasksWithDate.length > 0 && todayPendingTasks.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setViewMode("all")}
                      className="text-xs font-bold text-[#FF8C6B] hover:underline shrink-0"
                    >
                      View all tasks →
                    </button>
                  )}
                </div>
              )}

              {/* Calendar Date Quick-Update Bar: log an update on any existing task for the chosen calendar date */}
              {viewMode === "date" && sortedAllTasks.length > 0 && (
                <form
                  onSubmit={handleDateQuickSubmit}
                  className="mb-5 rounded-2xl border border-[#FF6B4A]/30 bg-[#FF6B4A]/10 p-3 space-y-2"
                >
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#FF8C6B]">
                    Log update for {day} {monthShort} into any task
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={
                        sortedAllTasks.some((t) => `${t.dateKey}::${t.id}` === dateQuickTaskId)
                          ? dateQuickTaskId
                          : `${sortedAllTasks[0].dateKey}::${sortedAllTasks[0].id}`
                      }
                      onChange={(e) => setDateQuickTaskId(e.target.value)}
                      className="sm:w-56 rounded-xl border border-white/15 bg-black/40 px-3 py-2.5 sm:py-2 text-base sm:text-xs font-semibold text-white outline-none focus:border-[#FF6B4A]"
                    >
                      {sortedAllTasks.map((t) => (
                        <option
                          key={`${t.dateKey}::${t.id}`}
                          value={`${t.dateKey}::${t.id}`}
                          className="bg-slate-900 text-white"
                        >
                          {getTaskDisplayName(t)} (Started {formatShortDate(t.createdAt)})
                        </option>
                      ))}
                    </select>
                    <div className="flex gap-2 flex-1">
                      <input
                        type="text"
                        value={dateQuickNote}
                        onChange={(e) => setDateQuickNote(e.target.value)}
                        placeholder={`What happened on ${day} ${monthShort}? Press Enter...`}
                        className="task-input flex-1 min-w-0 rounded-xl border border-white/15 bg-black/40 px-3 py-2.5 sm:py-2 text-base sm:text-xs text-white placeholder:text-slate-400 outline-none focus:border-[#FF6B4A]"
                      />
                      <button
                        type="submit"
                        disabled={!dateQuickNote.trim()}
                        className="shrink-0 rounded-xl bg-gradient-to-r from-[#FF6B4A] to-[#FF4500] px-4 py-2 text-xs font-bold text-white disabled:opacity-40 transition-all active:scale-95"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* Filter Tabs (shown in Date view so date tasks can also filter by status) */}
              {viewMode === "date" && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-black/30 p-1 border border-white/5 mb-5 w-full sm:w-fit">
                  <button
                    id="filter-all"
                    onClick={() => setFilter("all")}
                    className={`filter-tab flex-1 sm:flex-initial rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                      filter === "all"
                        ? "bg-gradient-to-r from-[#FF6B4A] to-[#FF522B] text-white shadow-md shadow-orange-500/20"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    All{" "}
                    {scopeTasks.length > 0 && (
                      <span className="ml-1.5 opacity-80 px-1.5 py-0.5 bg-white/20 rounded-md text-[10px]">
                        {scopeTasks.length}
                      </span>
                    )}
                  </button>
                  <button
                    id="filter-pending"
                    onClick={() => setFilter("pending")}
                    className={`filter-tab flex-1 sm:flex-initial rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                      filter === "pending"
                        ? "bg-gradient-to-r from-[#FF6B4A] to-[#FF522B] text-white shadow-md shadow-orange-500/20"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Pending{" "}
                    {pendingCount > 0 && (
                      <span className="ml-1.5 opacity-80 px-1.5 py-0.5 bg-white/20 rounded-md text-[10px]">
                        {pendingCount}
                      </span>
                    )}
                  </button>
                  <button
                    id="filter-in-progress"
                    onClick={() => setFilter("in_progress")}
                    className={`filter-tab flex-1 sm:flex-initial rounded-xl px-3.5 py-2 text-xs font-bold transition-all whitespace-nowrap ${
                      filter === "in_progress"
                        ? "bg-gradient-to-r from-[#FF6B4A] to-[#FF522B] text-white shadow-md shadow-orange-500/20"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    In Progress{" "}
                    {inProgressCount > 0 && (
                      <span className="ml-1.5 opacity-80 px-1.5 py-0.5 bg-white/20 rounded-md text-[10px]">
                        {inProgressCount}
                      </span>
                    )}
                  </button>
                  <button
                    id="filter-completed"
                    onClick={() => setFilter("completed")}
                    className={`filter-tab flex-1 sm:flex-initial rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                      filter === "completed"
                        ? "bg-gradient-to-r from-[#FF6B4A] to-[#FF522B] text-white shadow-md shadow-orange-500/20"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Completed{" "}
                    {completedCount > 0 && (
                      <span className="ml-1.5 opacity-80 px-1.5 py-0.5 bg-white/20 rounded-md text-[10px]">
                        {completedCount}
                      </span>
                    )}
                  </button>
                </div>
              )}

              {/* Task Items */}
              {!hydrated ? (
                <div className="space-y-3 py-4">
                  <div className="h-24 rounded-2xl bg-white/5 animate-pulse" />
                  <div className="h-24 rounded-2xl bg-white/5 animate-pulse" />
                </div>
              ) : filteredTasks.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center rounded-2xl border border-dashed border-white/10 bg-black/10">
                  <div className="w-14 h-14 rounded-full bg-white/5 flex items-center justify-center mb-3 text-[#FF6B4A]">
                    <CalendarIcon className="w-7 h-7" />
                  </div>
                  <p className="font-heading text-sm font-semibold text-slate-200">
                    {viewMode === "today"
                      ? "No tasks waiting for today's update"
                      : filter === "all"
                        ? "No tasks yet"
                        : filter === "pending"
                          ? "No pending tasks"
                          : filter === "in_progress"
                            ? "No tasks in progress"
                            : "No completed tasks"}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    {viewMode === "today"
                      ? "Add a task above or switch to All / Calendar date to review updated tasks."
                      : "Add a task above to get started!"}
                  </p>
                </div>
              ) : (
                <ul className="space-y-3 lg:max-h-[680px] lg:overflow-y-auto lg:custom-scrollbar lg:pr-1">
                  {filteredTasks.map((t, i) => (
                    <TaskCard
                      key={`${t.dateKey}-${t.id}`}
                      task={t}
                      now={now}
                      index={i}
                      isExpanded={expandedTaskId === t.id}
                      quickUpdateDateLabel={
                        viewMode === "date" && selectedKey !== toKey(now)
                          ? `${day} ${monthShort}`
                          : undefined
                      }
                      onToggleExpand={() =>
                        setExpandedTaskId(expandedTaskId === t.id ? null : t.id)
                      }
                      onToggleDone={toggleTask}
                      onChangePriority={changePriority}
                      onChangeStatus={changeStatus}
                      onAddUpdate={addTaskUpdate}
                      onEditUpdate={editTaskUpdate}
                      onDeleteUpdate={deleteTaskUpdate}
                      onEditTask={(task) => setEditingTask(task)}
                      onDeleteTask={deleteTask}
                      onAlarmTriggered={handleAlarmTriggered}
                      onStopTimer={handleStopTimer}
                    />
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Add Task Modal */}
      {showAddModal && (
        <AddTaskModal
          defaultCategory={draftCategory}
          onAdd={addTask}
          onClose={() => setShowAddModal(false)}
        />
      )}

      {/* Edit Modal */}
      {editingTask && (
        <EditModal
          task={editingTask}
          onSave={saveEditedTask}
          onClose={() => setEditingTask(null)}
        />
      )}
    </main>
  );
}
