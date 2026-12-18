"use client";

import { useState } from "react";
import {
  CATEGORIES,
  PRIORITIES,
  PRIORITY_STYLES,
  Priority,
  STATUSES,
  STATUS_STYLES,
  TaskStatus,
} from "@/lib/taskConfig";
import {
  formatShortDate,
  getDaysSinceLastUpdate,
  getLastUpdatedLabel,
  getStalenessLevel,
  TaskWithDate,
} from "@/lib/taskUtils";
import { CheckIcon, EditIcon, HistoryIcon, SendIcon, TrashIcon } from "./Icons";
import { TaskTimeline } from "./TaskTimeline";
import { TaskTimer } from "./TaskTimer";

type TaskCardProps = {
  task: TaskWithDate;
  now: Date;
  index: number;
  isExpanded: boolean;
  quickUpdateDateLabel?: string;
  onToggleExpand: () => void;
  onToggleDone: (task: TaskWithDate) => void;
  onChangePriority: (task: TaskWithDate, priority: Priority) => void;
  onChangeStatus: (task: TaskWithDate, status: TaskStatus) => void;
  onAddUpdate: (task: TaskWithDate, text: string) => void;
  onEditUpdate: (task: TaskWithDate, updateId: string, newText: string) => void;
  onDeleteUpdate: (task: TaskWithDate, updateId: string) => void;
  onEditTask: (task: TaskWithDate) => void;
  onDeleteTask: (task: TaskWithDate) => void;
  onAlarmTriggered: (taskId: string) => void;
  onStopTimer: (task: TaskWithDate) => void;
};

/**
 * Task card with 1-click priority & status controls, staleness highlight
 * (amber/red), inline keyboard-first Quick Update box, and date-wise timeline.
 */
export function TaskCard({
  task,
  now,
  index,
  isExpanded,
  quickUpdateDateLabel,
  onToggleExpand,
  onToggleDone,
  onChangePriority,
  onChangeStatus,
  onAddUpdate,
  onEditUpdate,
  onDeleteUpdate,
  onEditTask,
  onDeleteTask,
  onAlarmTriggered,
  onStopTimer,
}: TaskCardProps) {
  const [quickNote, setQuickNote] = useState("");

  const catStyle = CATEGORIES.find((c) => c.label === task.category) || CATEGORIES[0];
  const daysSince = getDaysSinceLastUpdate(task, now);
  const staleness = getStalenessLevel(daysSince, task.done);
  const lastUpdatedLabel = getLastUpdatedLabel(daysSince);
  const latestUpdate = task.updates[0];
  const hasDesc = Boolean(task.description && task.description.trim());

  const containerStyle =
    staleness === "red"
      ? "border-rose-500/60 bg-rose-950/25 hover:bg-rose-950/35 shadow-[0_0_24px_rgba(244,63,94,0.14)]"
      : staleness === "amber"
        ? "border-amber-500/50 bg-amber-950/20 hover:bg-amber-950/30 shadow-[0_0_20px_rgba(245,158,11,0.12)]"
        : "border-white/10 bg-black/25 hover:bg-white/5";

  const staleBadgeStyle =
    staleness === "red"
      ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
      : staleness === "amber"
        ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
        : "bg-white/5 text-slate-300 border-white/10";

  function handleQuickSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const trimmed = quickNote.trim();
    if (!trimmed) return;
    onAddUpdate(task, trimmed);
    setQuickNote("");
  }

  return (
    <li
      className={`task-item group rounded-2xl border transition-all animate-fadeUp overflow-hidden ${containerStyle}`}
      style={{ animationDelay: `${Math.min(index, 8) * 0.04}s` }}
    >
      <div className="px-3.5 sm:px-5 pt-3.5 sm:pt-4 pb-3.5 space-y-3">
        {/* Top Meta + Actions Row (stacks cleanly on mobile so task text has full width) */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            {/* Checkbox */}
            <button
              id={`toggle-${task.id}`}
              type="button"
              onClick={() => onToggleDone(task)}
              aria-label={task.done ? "Mark task pending" : "Mark task done"}
              className={[
                "task-checkbox mt-0.5 shrink-0 flex h-6 w-6 items-center justify-center rounded-full border-2 transition-all",
                task.done
                  ? "checked border-emerald-500 bg-emerald-500 shadow-md shadow-emerald-500/30"
                  : "border-slate-500 hover:border-[#FF6B4A]",
              ].join(" ")}
            >
              {task.done && (
                <CheckIcon className="w-3.5 h-3.5 text-white stroke-[3] animate-checkmark" />
              )}
            </button>

            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-bold ${staleBadgeStyle}`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    staleness === "red"
                      ? "bg-rose-400 animate-pulse"
                      : staleness === "amber"
                        ? "bg-amber-400"
                        : "bg-emerald-400"
                  }`}
                />
                {lastUpdatedLabel}
              </span>

              <span
                className={`category-tag inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold ${catStyle.bg} ${catStyle.color} border border-white/5`}
              >
                {task.category}
              </span>

              <span className="text-[10px] text-slate-400">
                Created {formatShortDate(task.createdAt)}
              </span>
            </div>
          </div>

          {/* Right-side Timer & Action Buttons */}
          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            <div className="hidden md:block mr-1">
              <TaskTimer
                task={task}
                onAlarmTriggered={onAlarmTriggered}
                onStopTimer={() => onStopTimer(task)}
              />
            </div>

            <button
              id={`expand-${task.id}`}
              type="button"
              onClick={onToggleExpand}
              aria-label={isExpanded ? "Hide timeline" : "Show timeline"}
              className={`rounded-xl px-2 sm:px-2.5 min-h-[36px] text-xs font-semibold flex items-center gap-1 transition-all ${
                isExpanded
                  ? "bg-[#FF6B4A]/20 text-[#FF8C6B]"
                  : "hover:bg-white/10 text-slate-300 hover:text-white"
              }`}
              title="Toggle update timeline & details"
            >
              <HistoryIcon className="w-4 h-4" />
              <span className="text-[11px] font-bold">{task.updates.length}</span>
            </button>

            <button
              id={`edit-${task.id}`}
              type="button"
              onClick={() => onEditTask(task)}
              className="edit-btn rounded-xl p-2 min-h-[36px] min-w-[36px] flex items-center justify-center hover:bg-white/10 text-slate-300 hover:text-white transition-all"
              aria-label="Edit task"
            >
              <EditIcon className="w-4 h-4" />
            </button>
            <button
              id={`delete-${task.id}`}
              type="button"
              onClick={() => onDeleteTask(task)}
              className="delete-btn rounded-xl p-2 min-h-[36px] min-w-[36px] flex items-center justify-center hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition-all"
              aria-label="Delete task"
            >
              <TrashIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Title + Task Text (Full width on mobile for easy reading) */}
        <div className="pl-8 sm:pl-9">
          {task.title && (
            <p
              className={[
                "text-xs sm:text-[13px] font-bold tracking-wide mb-0.5 break-words",
                task.done ? "text-slate-500 line-through" : "text-[#FF8C6B]",
              ].join(" ")}
            >
              {task.title}
            </p>
          )}
          <p
            className={[
              "text-sm sm:text-[15px] font-medium transition-all break-words leading-snug",
              task.done ? "text-slate-500 line-through" : "text-white",
            ].join(" ")}
          >
            {task.text}
          </p>
        </div>

        {/* Mobile/Tablet Timer row (if active) */}
        {task.timerEnd && !task.done && (
          <div className="md:hidden pl-8 sm:pl-9">
            <TaskTimer
              task={task}
              onAlarmTriggered={onAlarmTriggered}
              onStopTimer={() => onStopTimer(task)}
            />
          </div>
        )}

        {/* 1-Click Priority & Status Controls */}
        <div className="pl-0 sm:pl-9 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
          {/* Priority Pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-0.5">
              Priority:
            </span>
            {PRIORITIES.map((p) => {
              const active = task.priority === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => onChangePriority(task, p)}
                  className={`rounded-lg border px-2.5 py-1.5 sm:py-1 text-[11px] font-bold transition-all active:scale-95 ${
                    active
                      ? PRIORITY_STYLES[p].activePill
                      : "border-white/10 bg-black/25 text-slate-300 hover:bg-white/10"
                  }`}
                >
                  {p}
                </button>
              );
            })}
          </div>

          {/* Status Pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-0.5">
              Status:
            </span>
            {STATUSES.map((s) => {
              const active = task.status === s;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => onChangeStatus(task, s)}
                  className={`rounded-lg border px-2.5 py-1.5 sm:py-1 text-[11px] font-bold transition-all active:scale-95 ${
                    active
                      ? STATUS_STYLES[s].activePill
                      : "border-white/10 bg-black/25 text-slate-300 hover:bg-white/10"
                  }`}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </div>

        {/* Latest Update Preview (collapsed summary) */}
        {latestUpdate && !isExpanded && (
          <button
            type="button"
            onClick={onToggleExpand}
            className="w-full text-left sm:ml-9 sm:w-[calc(100%-2.25rem)] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 px-3 py-2 flex items-center justify-between gap-2 transition-colors"
          >
            <p className="text-xs text-slate-200 truncate">
              <span className="font-bold text-[#FF8C6B] mr-1.5">
                {formatShortDate(latestUpdate.createdAt)}:
              </span>
              {latestUpdate.text}
            </p>
            <span className="text-[10px] font-semibold text-slate-400 shrink-0">
              Timeline ({task.updates.length})
            </span>
          </button>
        )}

        {/* Keyboard-First Quick Update Box (16px font on mobile prevents iOS zoom) */}
        <form onSubmit={handleQuickSubmit} className="sm:pl-9 flex items-center gap-2">
          <input
            type="text"
            value={quickNote}
            onChange={(e) => setQuickNote(e.target.value)}
            placeholder={
              quickUpdateDateLabel
                ? `Log update for ${quickUpdateDateLabel} & press Enter...`
                : "Quick update & press Enter..."
            }
            aria-label={`Quick update for ${task.title || task.text}`}
            className="task-input flex-1 min-w-0 rounded-xl border border-white/10 bg-black/35 px-3.5 py-2.5 sm:py-2 text-base sm:text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#FF6B4A]"
          />
          <button
            type="submit"
            disabled={!quickNote.trim()}
            className="shrink-0 rounded-xl bg-[#FF6B4A]/90 hover:bg-[#FF6B4A] disabled:opacity-30 disabled:cursor-not-allowed px-3.5 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-bold text-white flex items-center gap-1.5 transition-all active:scale-95"
            title="Save update (Enter)"
          >
            <SendIcon className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            <span className="hidden sm:inline">Update</span>
          </button>
        </form>
      </div>

      {/* Expandable Description + Date-Wise Timeline */}
      {isExpanded && (
        <div className="px-3.5 sm:px-5 pb-4 pt-2 border-t border-white/10 bg-black/20 space-y-3 animate-fadeUp">
          {hasDesc && (
            <div className="flex items-start gap-2 rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5">
              <span className="text-[#FF6B4A] text-sm mt-0.5">📝</span>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
                {task.description}
              </p>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Update Timeline (Newest First)
              </h4>
              <span className="text-[11px] text-slate-500">
                {task.updates.length} {task.updates.length === 1 ? "entry" : "entries"}
              </span>
            </div>
            <TaskTimeline
              updates={task.updates}
              onEditUpdate={(updateId, newText) => onEditUpdate(task, updateId, newText)}
              onDeleteUpdate={(updateId) => onDeleteUpdate(task, updateId)}
            />
          </div>
        </div>
      )}
    </li>
  );
}
