"use client";

import { useEffect, useRef, useState } from "react";
import { exportTasksAsCsv, exportTasksAsExcel, exportTasksAsJson } from "@/lib/exportTasks";
import { TaskWithDate } from "@/lib/taskUtils";
import { DownloadIcon } from "./Icons";

type ExportButtonProps = {
  allTasks: TaskWithDate[];
  currentTasks: TaskWithDate[];
  now: Date;
};

/**
 * Compact Export button with 1-tap Excel (.xlsx), CSV, and JSON backup options.
 */
export function ExportButton({ allTasks, currentTasks, now }: ExportButtonProps) {
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [open]);

  function notifyExported(label: string) {
    setFeedback(label);
    setOpen(false);
    setTimeout(() => setFeedback(null), 2200);
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        id="export-tasks-btn"
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={allTasks.length === 0}
        className="flex items-center gap-1.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 min-h-[40px] text-xs font-bold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-95"
        title="Export tasks directly to Excel (.xlsx), CSV, or JSON"
      >
        <DownloadIcon className="w-4 h-4 shrink-0" />
        <span>{feedback || "Export Excel"}</span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-slate-900/95 backdrop-blur-xl border border-white/15 p-2 shadow-2xl z-40 animate-scaleIn">
          <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Export Tasks ({allTasks.length} total)
          </p>

          <button
            type="button"
            onClick={() => {
              exportTasksAsExcel(allTasks, now);
              notifyExported("Excel Saved!");
            }}
            className="w-full text-left rounded-xl px-3 py-2.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/15 transition-colors flex items-center justify-between"
          >
            <span>📗 Excel (.xlsx) — All Tasks</span>
            <span className="text-[10px] text-emerald-400/80">2 Sheets</span>
          </button>

          <button
            type="button"
            onClick={() => {
              exportTasksAsExcel(currentTasks, now);
              notifyExported("View Excel!");
            }}
            disabled={currentTasks.length === 0}
            className="w-full text-left rounded-xl px-3 py-2.5 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-40 transition-colors flex items-center justify-between"
          >
            <span>📑 Excel (.xlsx) — Current View</span>
            <span className="text-[10px] text-slate-400">{currentTasks.length}</span>
          </button>

          <div className="my-1 border-t border-white/10" />

          <button
            type="button"
            onClick={() => {
              exportTasksAsCsv(allTasks, now);
              notifyExported("CSV Saved!");
            }}
            className="w-full text-left rounded-xl px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors flex items-center justify-between"
          >
            <span>📊 CSV (All Tasks)</span>
            <span className="text-[10px] text-slate-400">.csv</span>
          </button>

          <button
            type="button"
            onClick={() => {
              exportTasksAsJson(allTasks, now);
              notifyExported("JSON Saved!");
            }}
            className="w-full text-left rounded-xl px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors flex items-center justify-between"
          >
            <span>💾 JSON (Full Backup)</span>
            <span className="text-[10px] text-slate-400">.json</span>
          </button>
        </div>
      )}
    </div>
  );
}
