import { expect, type Locator, type Page, test } from "@playwright/test";

async function dragTo(page: Page, source: Locator, target: Locator) {
  const sourceBox = await source.boundingBox();
  const targetBox = await target.boundingBox();
  if (!sourceBox || !targetBox) throw new Error("Drag source or target is not visible");

  await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2, { steps: 12 });
  await page.mouse.up();
}

async function getTaskSnapshot(page: Page, taskId: string) {
  const response = await page.request.get("/api/tasks?status=open,in-progress,blocked,done&limit=500");
  expect(response.ok()).toBe(true);
  const task = (await response.json()).find((candidate: { id: string }) => candidate.id === taskId);
  return { id: task.id, status: task.status };
}

test("column reorder preserves task identity and pointer-drag status semantics", async ({ page }) => {
  const title = `Column order task ${Date.now()}`;
  const createdResponse = await page.request.post("/api/tasks", {
    data: { action: "add", task: { title, status: "open" } },
  });
  expect(createdResponse.ok()).toBe(true);
  const createdTask = (await createdResponse.json()).task as { id: string; status: string };
  const initialSnapshot = await getTaskSnapshot(page, createdTask.id);

  await page.goto("/kanban");
  await page.getByRole("button", { name: "Customize board" }).click();
  const editor = page.getByRole("dialog", { name: "Customize board" });
  await expect(editor.getByRole("button", { name: "Move To Do left" })).toBeDisabled();
  await expect(editor.getByRole("button", { name: "Move Done right" })).toBeDisabled();
  await editor.getByRole("button", { name: "Move Done left" }).press("Enter");
  await editor.getByRole("button", { name: "Apply" }).click();

  await expect(page.locator('[aria-label$=" column"] h2')).toHaveText([
    "To Do",
    "In Progress",
    "Done",
    "Blocked",
  ]);
  expect(await getTaskSnapshot(page, createdTask.id)).toEqual(initialSnapshot);

  const todoCard = page.getByLabel("To Do column").getByRole("button", { name: `Open task: ${title}` }).locator("..");
  await Promise.all([
    page.waitForResponse((response) => {
      if (!response.url().endsWith("/api/tasks") || response.request().method() !== "POST") return false;
      return response.request().postDataJSON().status === "in-progress" && response.ok();
    }),
    dragTo(page, todoCard.getByRole("button", { name: "Drag to reorder" }), page.getByLabel("In Progress tasks")),
  ]);
  await expect(page.getByLabel("In Progress column").getByRole("button", { name: `Open task: ${title}` })).toBeVisible();
  expect(await getTaskSnapshot(page, createdTask.id)).toEqual({ id: createdTask.id, status: "in-progress" });

  let moveRequests = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/api/tasks") && request.method() === "POST") moveRequests += 1;
  });
  const inProgressCard = page.getByLabel("In Progress column").getByRole("button", { name: `Open task: ${title}` }).locator("..");
  await dragTo(page, inProgressCard.getByRole("button", { name: "Drag to reorder" }), page.getByLabel("In Progress tasks"));
  await page.waitForTimeout(250);
  expect(moveRequests).toBe(0);

  await page.route("**/api/tasks", async (route) => {
    const request = route.request();
    if (request.method() === "POST" && request.postDataJSON().status === "blocked") {
      await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Rejected move" }) });
      return;
    }
    await route.continue();
  });
  await Promise.all([
    page.waitForResponse((response) => response.url().endsWith("/api/tasks") && response.request().method() === "POST" && response.status() === 500),
    dragTo(page, inProgressCard.getByRole("button", { name: "Drag to reorder" }), page.getByLabel("Blocked tasks")),
  ]);
  await expect(page.getByRole("alert").filter({ hasText: "previous status was restored" })).toBeVisible();
  await expect(page.getByLabel("In Progress column").getByRole("button", { name: `Open task: ${title}` })).toBeVisible();
  expect(await getTaskSnapshot(page, createdTask.id)).toEqual({ id: createdTask.id, status: "in-progress" });
});
