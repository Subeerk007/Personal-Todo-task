import {
  formatFullShortDate,
  formatShortDate,
  formatShortTime,
  getDaysSinceLastUpdate,
  getLastUpdatedLabel,
  getTaskDisplayName,
  TaskWithDate,
  toKey,
} from "./taskUtils";
import { buildXlsxWorkbook, XlsxSheet } from "./xlsxWriter";

function escapeCsvCell(value: string): string {
  const safe = value.replace(/\r?\n/g, " ").replace(/"/g, '""');
  return `"${safe}"`;
}

function triggerDownload(content: BlobPart, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatDateKeyReadable(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  return formatFullShortDate(new Date(y, m - 1, d));
}

/**
 * Builds the 2-sheet Excel data (Tasks Summary + Date-wise Log) so it can be
 * exported directly as .xlsx and also tested cleanly in Node.
 */
export function buildExcelSheets(
  tasks: TaskWithDate[],
  now: Date = new Date()
): XlsxSheet[] {
  const sortedTasks = [...tasks].sort((a, b) => b.dateKey.localeCompare(a.dateKey));

  const summaryRows = sortedTasks.map((t) => {
    const startDate = formatDateKeyReadable(t.dateKey);
    const days = getDaysSinceLastUpdate(t, now);
    const latest = t.updates[0];
    const currentUpdate = latest ? latest.text : "No updates yet";
    const lastUpdateDate = latest
      ? `${formatFullShortDate(latest.createdAt)} ${formatShortTime(latest.createdAt)}`
      : `${startDate} (Created)`;
    const timeline =
      t.updates.length > 0
        ? t.updates
            .map(
              (u) =>
                `${formatShortDate(u.createdAt)} (${formatShortTime(u.createdAt)}): ${u.text}`
            )
            .join("\n")
        : "No updates logged yet";

    return [
      startDate,
      t.title || "",
      t.text,
      t.category,
      t.priority,
      t.status,
      currentUpdate,
      lastUpdateDate,
      getLastUpdatedLabel(days),
      timeline,
    ];
  });

  type ActivityRow = {
    sortKey: string;
    dateLabel: string;
    activityType: string;
    startingDate: string;
    taskName: string;
    priority: string;
    status: string;
    details: string;
  };

  const activityRows: ActivityRow[] = [];
  for (const t of tasks) {
    const startDate = formatDateKeyReadable(t.dateKey);
    const taskName = t.title ? `${t.title} — ${t.text}` : t.text;

    activityRows.push({
      sortKey: `${t.dateKey}T00:00:00`,
      dateLabel: startDate,
      activityType: "Task Started",
      startingDate: startDate,
      taskName,
      priority: t.priority,
      status: t.status,
      details: t.description ? t.description : "Task created",
    });

    for (const u of t.updates) {
      const d = new Date(u.createdAt);
      const uKey = Number.isNaN(d.getTime()) ? t.dateKey : toKey(d);
      activityRows.push({
        sortKey: u.createdAt,
        dateLabel: Number.isNaN(d.getTime()) ? startDate : formatFullShortDate(d),
        activityType: "Daily Update",
        startingDate: startDate,
        taskName,
        priority: t.priority,
        status: t.status,
        details: `${u.text} (${formatShortTime(u.createdAt)})`,
      });
      void uKey;
    }
  }

  // Sort Date-wise Log newest date first
  activityRows.sort((a, b) => b.sortKey.localeCompare(a.sortKey));

  return [
    {
      name: "Tasks Summary",
      headers: [
        "Starting Date",
        "Title",
        "Task",
        "Category",
        "Priority",
        "Status",
        "Current Update",
        "Last Update Date",
        "Status Age",
        "Full Date-wise Timeline",
      ],
      rows: summaryRows,
      colWidths: [16, 22, 34, 12, 11, 14, 34, 24, 18, 44],
    },
    {
      name: "Date-wise Log",
      headers: [
        "Date",
        "Activity Type",
        "Starting Date",
        "Task",
        "Priority",
        "Status",
        "Update / Note",
      ],
      rows: activityRows.map((r) => [
        r.dateLabel,
        r.activityType,
        r.startingDate,
        r.taskName,
        r.priority,
        r.status,
        r.details,
      ]),
      colWidths: [16, 15, 16, 36, 11, 14, 46],
    },
  ];
}

/**
 * Exports tasks directly as a multi-sheet Microsoft Excel (.xlsx) workbook.
 */
export function exportTasksAsExcel(tasks: TaskWithDate[], now: Date = new Date()): void {
  const sheets = buildExcelSheets(tasks, now);
  const xlsxBytes = buildXlsxWorkbook(sheets);
  // Copy into a fresh ArrayBuffer so BlobPart typing stays strict across TS targets
  const buffer = new Uint8Array(xlsxBytes).buffer;
  triggerDownload(
    buffer,
    `tasks-tracker-${toKey(now)}.xlsx`,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
}

/**
 * Exports tasks + date-wise update timelines as a UTF-8 CSV file.
 */
export function exportTasksAsCsv(tasks: TaskWithDate[], now: Date = new Date()): void {
  const headers = [
    "Starting Date",
    "Title",
    "Task",
    "Priority",
    "Status",
    "Category",
    "Last Updated",
    "Current Update",
    "Update History",
  ];

  const rows = tasks.map((t) => {
    const startDate = formatDateKeyReadable(t.dateKey);
    const days = getDaysSinceLastUpdate(t, now);
    const lastUpdated = getLastUpdatedLabel(days);
    const latest = t.updates[0]
      ? `${formatShortDate(t.updates[0].createdAt)}: ${t.updates[0].text}`
      : "";
    const history = t.updates
      .map((u) => `[${formatShortDate(u.createdAt)} ${formatShortTime(u.createdAt)}] ${u.text}`)
      .join(" | ");

    return [
      startDate,
      t.title || "",
      t.text,
      t.priority,
      t.status,
      t.category,
      lastUpdated,
      latest,
      history,
    ]
      .map((cell) => escapeCsvCell(String(cell)))
      .join(",");
  });

  const csvContent = "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows].join("\n");
  triggerDownload(csvContent, `tasks-export-${toKey(now)}.csv`, "text/csv;charset=utf-8;");
}

/**
 * Exports full structured task data (including updates[] and metadata) as JSON.
 */
export function exportTasksAsJson(tasks: TaskWithDate[], now: Date = new Date()): void {
  const payload = {
    exportedAt: now.toISOString(),
    totalTasks: tasks.length,
    tasks: tasks.map((t) => ({
      ...t,
      startingDate: formatDateKeyReadable(t.dateKey),
      displayName: getTaskDisplayName(t),
    })),
  };
  triggerDownload(
    JSON.stringify(payload, null, 2),
    `tasks-backup-${toKey(now)}.json`,
    "application/json;charset=utf-8;"
  );
}
