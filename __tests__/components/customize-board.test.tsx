import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import KanbanPage from "@/app/kanban/page";
import { CustomizeBoardDialog } from "@/components/journal/CustomizeBoardDialog";
import {
  DEFAULT_KANBAN_BOARD_LAYOUT,
  type KanbanBoardLayout,
} from "@/components/journal/kanban-layout";
import type { Task } from "@/types";

const { boardTasks, moveTaskMutation } = vi.hoisted(() => ({
  boardTasks: [
    { id: "task-1", text: "Write release notes", status: "open" },
    { id: "task-blocked", text: "Waiting on approval", status: "blocked" },
  ],
  moveTaskMutation: vi.fn(),
}));

vi.mock("next/link", () => ({ default: ({ children, ...props }: React.ComponentProps<"a">) => <a {...props}>{children}</a> }));
vi.mock("@dnd-kit/core", () => ({
  DndContext: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  DragOverlay: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  PointerSensor: function PointerSensor() {},
  pointerWithin: vi.fn(),
  useSensor: vi.fn(),
  useSensors: vi.fn(() => []),
}));
vi.mock("@/components/journal/JournalHeader", () => ({ JournalHeader: () => <header>Kanban</header> }));
vi.mock("@/components/journal/TaskDetailDrawer", () => ({
  TaskDetailDrawer: ({ selectedTask }: { selectedTask: Task | null }) => selectedTask ? <output aria-label="Selected task">{selectedTask.text}</output> : null,
}));
vi.mock("@/components/journal/KanbanColumn", () => ({
  KanbanColumn: ({ title, accentClass, countClass, tasks, onOpenTask, onMoveTask }: {
    title: string;
    accentClass: string;
    countClass: string;
    tasks: Task[];
    onOpenTask: (task: Task, opener: HTMLButtonElement) => void;
    onMoveTask: (task: Task, status: string) => void;
  }) => (
    <section data-accent={accentClass} data-count={countClass}>
      <h2>{title}</h2>
      {tasks.map((task) => (
        <div key={task.id}>
          <button onClick={(event) => onOpenTask(task, event.currentTarget)}>Open {task.text}</button>
          <button onClick={() => onMoveTask(task, "in-progress")}>Move {task.text}</button>
        </div>
      ))}
    </section>
  ),
}));
vi.mock("@/store/api/tasksApi", () => ({
  useGetKanbanBoardTasksQuery: () => ({
    data: boardTasks,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useMoveTaskMutation: () => [(payload: unknown) => {
    moveTaskMutation(payload);
    return { unwrap: () => Promise.resolve({ ok: true }) };
  }],
}));

const customizedLayout: KanbanBoardLayout = {
  columns: [
    { ...DEFAULT_KANBAN_BOARD_LAYOUT.columns[3] },
    { ...DEFAULT_KANBAN_BOARD_LAYOUT.columns[0] },
    { ...DEFAULT_KANBAN_BOARD_LAYOUT.columns[1] },
    { ...DEFAULT_KANBAN_BOARD_LAYOUT.columns[2], visible: false },
  ],
};

function LayoutHarness({ onLayoutAction }: { onLayoutAction: () => void }) {
  const [layout, setLayout] = useState(customizedLayout);

  return (
    <>
      <output aria-label="Applied layout">
        {layout.columns.filter((column) => column.visible).map((column) => column.title).join(", ")}
      </output>
      <CustomizeBoardDialog
        layout={layout}
        onApply={(nextLayout) => {
          onLayoutAction();
          setLayout(nextLayout);
        }}
      />
    </>
  );
}

describe("Customize board", () => {
  it("preserves the default board appearance and task behavior without treating layout actions as task moves", async () => {
    const user = userEvent.setup();
    moveTaskMutation.mockClear();
    render(<KanbanPage />);

    const headings = screen.getAllByRole("heading", { level: 2 });
    expect(headings.map((heading) => heading.textContent)).toEqual(["To Do", "In Progress", "Blocked", "Done"]);
    expect(headings[0].closest("section")).toHaveAttribute("data-accent", "bg-muted-foreground");
    expect(headings[3].closest("section")).toHaveAttribute("data-count", "bg-chart-3/15 text-chart-3");

    await user.click(screen.getByRole("button", { name: "Open Write release notes" }));
    expect(screen.getByLabelText("Selected task")).toHaveTextContent("Write release notes");

    await user.click(screen.getByRole("button", { name: "Customize board" }));
    const editor = screen.getByRole("dialog", { name: "Customize board" });
    await user.click(within(editor).getByRole("button", { name: "Reset to defaults" }));
    await user.click(within(editor).getByRole("button", { name: "Apply" }));
    expect(moveTaskMutation).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Move Write release notes" }));
    expect(moveTaskMutation).toHaveBeenCalledWith({ taskId: "task-1", status: "in-progress" });
  });

  it("keeps edits in a draft, discards them on cancel, and commits them on apply", async () => {
    const user = userEvent.setup();
    const onLayoutAction = vi.fn();
    render(<LayoutHarness onLayoutAction={onLayoutAction} />);

    const appliedLayout = screen.getByLabelText("Applied layout");
    expect(appliedLayout).toHaveTextContent("Done, To Do, In Progress");

    await user.click(screen.getByRole("button", { name: "Customize board" }));
    let editor = screen.getByRole("dialog", { name: "Customize board" });
    expect(within(editor).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "DoneShown",
      "To DoShown",
      "In ProgressShown",
      "BlockedHidden",
    ]);

    await user.click(within(editor).getByRole("button", { name: "Reset to defaults" }));
    expect(within(editor).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "To DoShown",
      "In ProgressShown",
      "BlockedShown",
      "DoneShown",
    ]);
    expect(appliedLayout).toHaveTextContent("Done, To Do, In Progress");
    expect(onLayoutAction).not.toHaveBeenCalled();

    await user.click(within(editor).getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Customize board" }));
    editor = screen.getByRole("dialog", { name: "Customize board" });
    expect(within(editor).getAllByRole("listitem")[0]).toHaveTextContent("DoneShown");

    await user.click(within(editor).getByRole("button", { name: "Reset to defaults" }));
    await user.click(within(editor).getByRole("button", { name: "Apply" }));
    expect(appliedLayout).toHaveTextContent("To Do, In Progress, Blocked, Done");
    expect(onLayoutAction).toHaveBeenCalledTimes(1);
  });

  it("hides and restores a populated column without moving or changing its tasks", async () => {
    const user = userEvent.setup();
    moveTaskMutation.mockClear();
    render(<KanbanPage />);

    expect(screen.getByRole("heading", { name: "Blocked" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open Waiting on approval" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Customize board" }));
    let editor = screen.getByRole("dialog", { name: "Customize board" });
    const blockedVisibility = within(editor).getByRole("switch", { name: "Show Blocked column" });
    await user.click(blockedVisibility);
    expect(blockedVisibility).not.toBeChecked();
    expect(screen.getByRole("heading", { name: "Blocked", hidden: true })).toBeInTheDocument();

    await user.click(within(editor).getByRole("button", { name: "Apply" }));
    expect(screen.queryByRole("heading", { name: "Blocked" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open Waiting on approval" })).not.toBeInTheDocument();
    expect(boardTasks.find((task) => task.id === "task-blocked")).toMatchObject({ status: "blocked" });
    expect(moveTaskMutation).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Customize board" }));
    editor = screen.getByRole("dialog", { name: "Customize board" });
    await user.click(within(editor).getByRole("switch", { name: "Show Blocked column" }));
    await user.click(within(editor).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("heading", { name: "Blocked" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Customize board" }));
    editor = screen.getByRole("dialog", { name: "Customize board" });
    await user.click(within(editor).getByRole("switch", { name: "Show Blocked column" }));
    await user.click(within(editor).getByRole("button", { name: "Apply" }));
    expect(screen.getByRole("button", { name: "Open Waiting on approval" })).toBeInTheDocument();
    expect(boardTasks.find((task) => task.id === "task-blocked")).toMatchObject({ status: "blocked" });
    expect(moveTaskMutation).not.toHaveBeenCalled();
  });

  it("prevents hiding the last visible column with an accessible explanation", async () => {
    const user = userEvent.setup();
    render(<CustomizeBoardDialog layout={DEFAULT_KANBAN_BOARD_LAYOUT} onApply={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Customize board" }));
    const editor = screen.getByRole("dialog", { name: "Customize board" });
    const switches = within(editor).getAllByRole("switch");
    await user.click(switches[0]);
    await user.click(switches[1]);
    await user.click(switches[2]);
    await user.click(switches[3]);

    expect(switches[3]).toBeChecked();
    expect(within(editor).getByRole("status")).toHaveTextContent("At least one column must remain visible");
  });
});
