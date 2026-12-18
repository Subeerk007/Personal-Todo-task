"use client";

import { useState } from "react";
import { formatShortTime, groupUpdatesByDate, TaskUpdate } from "@/lib/taskUtils";
import { CheckIcon, EditIcon, TrashIcon } from "./Icons";

type TaskTimelineProps = {
  updates: TaskUpdate[];
  onEditUpdate: (updateId: string, newText: string) => void;
  onDeleteUpdate: (updateId: string) => void;
};

/**
 * Date-wise timeline of task updates, newest first, grouped by date ("17 Dec").
 * Supports inline editing and deletion of individual updates.
 */
export function TaskTimeline({ updates, onEditUpdate, onDeleteUpdate }: TaskTimelineProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");

  const groups = groupUpdatesByDate(updates);

  if (groups.length === 0) {
    return (
      <p className="text-xs text-slate-400 italic py-2">
        No updates logged yet. Type in the quick update box above and press Enter.
      </p>
    );
  }

  function startEdit(item: TaskUpdate) {
    setEditingId(item.id);
    setEditDraft(item.text);
  }

  function commitEdit(updateId: string) {
    const trimmed = editDraft.trim();
    if (!trimmed) return;
    onEditUpdate(updateId, trimmed);
    setEditingId(null);
    setEditDraft("");
  }

  return (
    <div className="space-y-3 pt-1">
      {groups.map((group) => (
        <div key={group.dateKey} className="relative pl-4 border-l border-white/15 space-y-2">
          {/* Date Header Badge ("17 Dec") */}
          <div className="flex items-center gap-2 -ml-[21px]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF6B4A] ring-4 ring-slate-900/90 shrink-0" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#FF8C6B]">
              {group.dateLabel}
            </span>
          </div>

          {/* Updates for that date */}
          <ul className="space-y-1.5">
            {group.items.map((item) => {
              const isEditing = editingId === item.id;
              return (
                <li
                  key={item.id}
                  className="group/upd rounded-xl bg-white/5 border border-white/10 px-3 py-2 flex items-start justify-between gap-2"
                >
                  {isEditing ? (
                    <div className="flex-1 flex items-center gap-2">
                      <input
                        autoFocus
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            commitEdit(item.id);
                          } else if (e.key === "Escape") {
                            setEditingId(null);
                            setEditDraft("");
                          }
                        }}
                        className="task-input flex-1 rounded-lg border border-white/20 bg-black/40 px-2.5 py-1.5 text-base sm:text-xs text-white outline-none focus:border-[#FF6B4A]"
                      />
                      <button
                        type="button"
                        onClick={() => commitEdit(item.id)}
                        className="rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 p-1.5 transition-colors"
                        title="Save edit (Enter)"
                        aria-label="Save update edit"
                      >
                        <CheckIcon className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setEditDraft("");
                        }}
                        className="rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 px-2 py-1 text-[11px] font-semibold"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm text-slate-100 leading-snug break-words">
                          {item.text}
                        </p>
                        <span className="text-[10px] text-slate-400">
                          {group.dateLabel} · {formatShortTime(item.createdAt)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0 opacity-80 sm:opacity-0 sm:group-hover/upd:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                          title="Edit update"
                          aria-label="Edit update"
                        >
                          <EditIcon className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteUpdate(item.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 transition-colors"
                          title="Delete update"
                          aria-label="Delete update"
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
