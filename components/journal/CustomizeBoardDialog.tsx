"use client";

import { Settings2 } from "lucide-react";
import { useState } from "react";
import {
  copyKanbanBoardLayout,
  DEFAULT_KANBAN_BOARD_LAYOUT,
  type KanbanBoardLayout,
} from "@/components/journal/kanban-layout";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

interface CustomizeBoardDialogProps {
  layout: KanbanBoardLayout;
  onApply: (layout: KanbanBoardLayout) => void;
}

export function CustomizeBoardDialog({ layout, onApply }: CustomizeBoardDialogProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => copyKanbanBoardLayout(layout));
  const [visibilityMessage, setVisibilityMessage] = useState("Choose which columns appear on the board.");

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setDraft(copyKanbanBoardLayout(layout));
      setVisibilityMessage("Choose which columns appear on the board.");
    }
    setOpen(nextOpen);
  };

  const handleVisibilityChange = (columnId: string, visible: boolean) => {
    if (!visible && draft.columns.filter((column) => column.visible).length === 1) {
      setVisibilityMessage("At least one column must remain visible.");
      return;
    }

    setDraft((current) => ({
      columns: current.columns.map((column) => column.id === columnId ? { ...column, visible } : column),
    }));
    setVisibilityMessage("Choose which columns appear on the board.");
  };

  const handleApply = () => {
    onApply(copyKanbanBoardLayout(draft));
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline"><Settings2 />Customize board</Button>
      </DialogTrigger>
      <DialogContent aria-label="Customize board">
        <DialogHeader>
          <DialogTitle>Customize board</DialogTitle>
          <DialogDescription>
            Review the column layout. Changes stay in this draft until you apply them.
          </DialogDescription>
        </DialogHeader>
        <ol className="space-y-2" aria-label="Column layout draft">
          {draft.columns.map((column) => (
            <li key={column.id} className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2">
              <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                <span className={cn("size-2 rounded-full", column.accentClass)} />
                {column.title}
              </span>
              <span className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{column.visible ? "Shown" : "Hidden"}</span>
                <Switch
                  aria-describedby="column-visibility-help"
                  aria-label={`Show ${column.title} column`}
                  checked={column.visible}
                  onCheckedChange={(visible) => handleVisibilityChange(column.id, visible)}
                />
              </span>
            </li>
          ))}
        </ol>
        <p id="column-visibility-help" role="status" aria-live="polite" className="text-xs text-muted-foreground">
          {visibilityMessage}
        </p>
        <div>
          <Button variant="ghost" onClick={() => setDraft(copyKanbanBoardLayout(DEFAULT_KANBAN_BOARD_LAYOUT))}>
            Reset to defaults
          </Button>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={handleApply}>Apply</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
