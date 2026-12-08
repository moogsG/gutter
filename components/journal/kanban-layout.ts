import type { KanbanStatus } from "@/store/api/tasksApi";

export interface KanbanColumnLayout {
  id: KanbanStatus;
  title: string;
  accentClass: string;
  countClass: string;
  visible: boolean;
}

export interface KanbanBoardLayout {
  columns: KanbanColumnLayout[];
}

export const DEFAULT_KANBAN_BOARD_LAYOUT: KanbanBoardLayout = {
  columns: [
    { id: "todo", title: "To Do", accentClass: "bg-muted-foreground", countClass: "bg-muted text-muted-foreground", visible: true },
    { id: "in-progress", title: "In Progress", accentClass: "bg-primary", countClass: "bg-primary/15 text-primary", visible: true },
    { id: "blocked", title: "Blocked", accentClass: "bg-destructive", countClass: "bg-destructive/15 text-destructive", visible: true },
    { id: "done", title: "Done", accentClass: "bg-chart-3", countClass: "bg-chart-3/15 text-chart-3", visible: true },
  ],
};

export function copyKanbanBoardLayout(layout: KanbanBoardLayout): KanbanBoardLayout {
  return { columns: layout.columns.map((column) => ({ ...column })) };
}
