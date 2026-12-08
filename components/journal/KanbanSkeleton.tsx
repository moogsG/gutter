import { DEFAULT_KANBAN_BOARD_LAYOUT } from "@/components/journal/kanban-layout";
import { Skeleton } from "@/components/ui/skeleton";

export function KanbanSkeleton() {
  return (
    <div className="flex gap-4 overflow-x-auto p-6">
      {DEFAULT_KANBAN_BOARD_LAYOUT.columns.map((column) => (
        <div key={column.id} className="w-[280px] shrink-0 space-y-3">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-40 w-full" />
        </div>
      ))}
    </div>
  );
}
