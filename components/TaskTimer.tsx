"use client";

import { useEffect, useRef, useState } from "react";
import { stopNotificationSound } from "@/lib/notification";
import { Task } from "@/lib/taskUtils";

/**
 * Live countdown timer pill shown on tasks with an active countdown.
 * Preserves existing alarm sound + stop-timer behavior.
 */
export function TaskTimer({
  task,
  onAlarmTriggered,
  onStopTimer,
}: {
  task: Task;
  onAlarmTriggered: (taskId: string) => void;
  onStopTimer: (taskId: string) => void;
}) {
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const soundPlayedRef = useRef(false);

  useEffect(() => {
    if (!task.timerEnd || task.done) {
      setTimeLeft(null);
      return;
    }

    const calcLeft = () => {
      const remainingMs = task.timerEnd! - Date.now();
      const remainingSec = Math.max(0, Math.floor(remainingMs / 1000));
      setTimeLeft(remainingSec);

      if (remainingSec === 0 && !soundPlayedRef.current) {
        soundPlayedRef.current = true;
        onAlarmTriggered(task.id);
      }
    };

    calcLeft();
    const interval = setInterval(calcLeft, 1000);
    return () => clearInterval(interval);
  }, [task.timerEnd, task.done, task.id, onAlarmTriggered]);

  if (!task.timerEnd || task.done || timeLeft === null) return null;

  const h = Math.floor(timeLeft / 3600);
  const m = Math.floor((timeLeft % 3600) / 60);
  const s = timeLeft % 60;
  const formatted = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;

  const isExpired = timeLeft === 0;

  return (
    <div className="inline-flex items-center gap-2">
      <span
        className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-mono font-bold tracking-wider ${
          isExpired
            ? "bg-rose-500/20 text-rose-400 border border-rose-500/40 animate-pulse"
            : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
        }`}
        title={isExpired ? "Timer Expired! ⏰" : "Countdown Timer Active"}
      >
        <span className={isExpired ? "animate-bounce text-rose-400" : "animate-spin text-amber-400"}>
          ⏰
        </span>
        {isExpired ? "00:00:00 EXPIRED" : formatted}
      </span>

      {isExpired && (
        <button
          onClick={() => {
            stopNotificationSound();
            onStopTimer(task.id);
          }}
          className="rounded-xl bg-rose-600 hover:bg-rose-500 px-3 py-1 text-xs font-extrabold text-white shadow-lg shadow-rose-600/30 flex items-center gap-1 animate-pulse transition-all active:scale-95"
          title="Stop Alarm & Clear Timer"
        >
          <span>🛑</span> Stop
        </button>
      )}
    </div>
  );
}
