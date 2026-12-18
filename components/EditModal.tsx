"use client";

import { useEffect, useRef, useState } from "react";
import {
  CATEGORIES,
  Category,
  PRIORITIES,
  PRIORITY_STYLES,
  Priority,
  STATUSES,
  STATUS_STYLES,
  TaskStatus,
} from "@/lib/taskConfig";
import { TaskWithDate } from "@/lib/taskUtils";

export function EditModal({
  task,
  onSave,
  onClose,
}: {
  task: TaskWithDate;
  onSave: (updated: TaskWithDate) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(task.text);
  const [title, setTitle] = useState(task.title || "");
  const [description, setDescription] = useState(task.description || "");
  const [category, setCategory] = useState<Category>(task.category);
  const [priority, setPriority] = useState<Priority>(task.priority);
  const [status, setStatus] = useState<TaskStatus>(task.status);

  // Timer state for modal
  const initialSeconds = task.timerDuration || 0;
  const [hours, setHours] = useState(Math.floor(initialSeconds / 3600));
  const [minutes, setMinutes] = useState(Math.floor((initialSeconds % 3600) / 60));
  const [seconds, setSeconds] = useState(initialSeconds % 60);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  function handleSave() {
    if (!text.trim()) return;

    const totalSeconds =
      (Number(hours) || 0) * 3600 + (Number(minutes) || 0) * 60 + (Number(seconds) || 0);

    let updatedTimerEnd = task.timerEnd;
    const updatedTimerDuration: number | undefined = totalSeconds > 0 ? totalSeconds : undefined;

    if (totalSeconds > 0) {
      if (totalSeconds !== task.timerDuration || !task.timerEnd) {
        updatedTimerEnd = Date.now() + totalSeconds * 1000;
      }
    } else {
      updatedTimerEnd = undefined;
    }

    onSave({
      ...task,
      text: text.trim(),
      title: title.trim() || undefined,
      description: description.trim() || undefined,
      category,
      priority,
      status,
      done: status === "Done",
      timerDuration: updatedTimerDuration,
      timerEnd: updatedTimerEnd,
    });
  }

  return (
    <div
      className="modal-overlay fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[92vh] overflow-y-auto custom-scrollbar rounded-t-3xl sm:rounded-3xl bg-slate-900 border border-white/15 p-5 sm:p-6 shadow-2xl animate-scaleIn text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h3 className="font-heading text-xl font-bold text-white flex items-center gap-2">
            <span className="text-[#FF6B4A]">✏️</span> Edit Task
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white text-lg font-bold"
          >
            ✕
          </button>
        </div>

        <div className="space-y-4">
          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Task Title <span className="text-slate-500 font-normal">(optional)</span>
            </label>
            <input
              ref={inputRef}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Short title for this task..."
              className="task-input w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-base sm:text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#FF6B4A]"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Description <span className="text-slate-500 font-normal">(optional)</span>
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detailed description..."
              rows={3}
              className="task-input w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-base sm:text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#FF6B4A] resize-none"
            />
          </div>

          {/* Task text */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Task Text</label>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSave();
              }}
              className="task-input w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-base sm:text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#FF6B4A]"
            />
          </div>

          {/* Priority */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Priority</label>
            <div className="flex gap-2">
              {PRIORITIES.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={`flex-1 rounded-2xl px-3 py-2 text-xs font-bold border transition-all ${
                    priority === p
                      ? PRIORITY_STYLES[p].activePill
                      : "border-white/10 text-slate-300 hover:border-white/20 bg-black/20"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* Status */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Status</label>
            <div className="grid grid-cols-2 gap-2">
              {STATUSES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatus(s)}
                  className={`rounded-2xl px-3 py-2 text-xs font-bold border transition-all ${
                    status === s
                      ? STATUS_STYLES[s].activePill
                      : "border-white/10 text-slate-300 hover:border-white/20 bg-black/20"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Category */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as Category)}
              className="task-input w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-base sm:text-sm text-white outline-none appearance-none cursor-pointer focus:border-[#FF6B4A]"
            >
              {CATEGORIES.map((c) => (
                <option key={c.label} value={c.label} className="bg-slate-900 text-white">
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          {/* Countdown Timer Inputs */}
          <div className="pt-2">
            <label className="block text-xs font-semibold text-amber-400 mb-1.5 flex items-center gap-1.5">
              <span>⏱️</span> Set Countdown Timer (HH : MM : SS)
            </label>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block mb-1">
                  Hours
                </span>
                <input
                  type="number"
                  min="0"
                  max="99"
                  value={hours}
                  onChange={(e) => setHours(Math.max(0, parseInt(e.target.value) || 0))}
                  className="w-full text-center rounded-2xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm font-bold text-white outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block mb-1">
                  Minutes
                </span>
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={minutes}
                  onChange={(e) =>
                    setMinutes(Math.max(0, Math.min(59, parseInt(e.target.value) || 0)))
                  }
                  className="w-full text-center rounded-2xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm font-bold text-white outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block mb-1">
                  Seconds
                </span>
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={seconds}
                  onChange={(e) =>
                    setSeconds(Math.max(0, Math.min(59, parseInt(e.target.value) || 0)))
                  }
                  className="w-full text-center rounded-2xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm font-bold text-white outline-none focus:border-amber-400"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-400 mt-2 italic">
              Timer khtm hone par warning sound bajegi aur notification aayegi.
            </p>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-3 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl px-5 py-2.5 text-sm font-semibold text-slate-300 border border-white/10 hover:bg-white/5 transition-all"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="add-btn rounded-2xl bg-gradient-to-r from-[#FF6B4A] to-[#FF4500] px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-orange-500/20"
          >
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}
