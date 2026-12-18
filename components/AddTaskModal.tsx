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

export function AddTaskModal({
  defaultCategory,
  onAdd,
  onClose,
}: {
  defaultCategory: Category;
  onAdd: (
    text: string,
    title: string,
    desc: string,
    category: Category,
    priority: Priority,
    status: TaskStatus
  ) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [category, setCategory] = useState<Category>(defaultCategory);
  const [priority, setPriority] = useState<Priority>("Medium");
  const [status, setStatus] = useState<TaskStatus>("Pending");
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  function handleAdd() {
    if (!text.trim()) return;
    onAdd(text.trim(), title.trim(), desc.trim(), category, priority, status);
  }

  return (
    <div
      className="modal-overlay fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto custom-scrollbar rounded-t-3xl sm:rounded-3xl bg-slate-900 border border-white/15 p-5 sm:p-6 shadow-2xl animate-scaleIn text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <h3 className="font-heading text-xl font-bold text-white flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#FF6B4A] to-[#FF4500] flex items-center justify-center text-sm">
              +
            </span>
            Add New Task
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white text-xl font-bold transition-colors"
          >
            ✕
          </button>
        </div>

        <div className="space-y-4">
          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">
              🏷️ Title <span className="text-slate-600 normal-case">(optional)</span>
            </label>
            <input
              ref={titleRef}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Short catchy title..."
              className="task-input w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-base sm:text-sm font-semibold text-white placeholder:text-slate-500 outline-none focus:border-[#FF6B4A] transition-colors"
            />
          </div>

          {/* Task Text */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">
              📋 Task <span className="text-rose-400">*</span>
            </label>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleAdd();
                }
              }}
              placeholder="What needs to be done?"
              className="task-input w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-base sm:text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#FF6B4A] transition-colors"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">
              📝 Description <span className="text-slate-600 normal-case">(optional)</span>
            </label>
            <textarea
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="Add more details about this task..."
              rows={3}
              className="task-input w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-base sm:text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#FF6B4A] resize-none transition-colors"
            />
          </div>

          {/* Priority */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">
              ⚡ Priority
            </label>
            <div className="flex gap-2">
              {PRIORITIES.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={`flex-1 rounded-2xl px-3 py-2 text-xs font-bold border transition-all ${
                    priority === p
                      ? PRIORITY_STYLES[p].activePill
                      : "border-white/10 text-slate-300 hover:border-white/20 hover:text-white bg-black/20"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* Status */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">
              🔄 Status
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {STATUSES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatus(s)}
                  className={`rounded-2xl px-2.5 py-2 text-xs font-bold border transition-all ${
                    status === s
                      ? STATUS_STYLES[s].activePill
                      : "border-white/10 text-slate-300 hover:border-white/20 hover:text-white bg-black/20"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Category */}
          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">
              🗂️ Category
            </label>
            <div className="flex gap-2">
              {CATEGORIES.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => setCategory(c.label)}
                  className={`flex-1 rounded-2xl px-4 py-2.5 text-xs font-bold border transition-all ${
                    category === c.label
                      ? "bg-gradient-to-r from-[#FF6B4A] to-[#FF4500] border-transparent text-white shadow-lg shadow-orange-500/20"
                      : "border-white/10 text-slate-300 hover:border-white/20 hover:text-white bg-black/20"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-6 flex justify-end gap-3 pt-4 border-t border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl px-5 py-2.5 text-sm font-semibold text-slate-300 border border-white/10 hover:bg-white/5 transition-all"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleAdd}
            disabled={!text.trim()}
            className="add-btn flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#FF6B4A] to-[#FF4500] px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-orange-500/20 disabled:opacity-40 disabled:cursor-not-allowed hover:scale-[1.02] active:scale-[0.98] transition-all"
          >
            <span className="text-base">+</span> Add Task
          </button>
        </div>
      </div>
    </div>
  );
}
