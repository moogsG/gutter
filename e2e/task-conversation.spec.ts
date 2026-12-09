import { expect, test } from "@playwright/test";

test("capture → all-task board → conversation → status persists", async ({ page }) => {
  const title = `Playwright task ${Date.now()}`;
  const comment = "**Playwright note:** persisted conversation context.";

  await page.goto("/kanban");
  await expect(page.getByText("All active task work, across capture dates.")).toBeVisible();
  await page.getByRole("link", { name: "Capture task in journal" }).click();

  const captureDialog = page.getByRole("dialog", { name: "Capture a task" });
  await expect(captureDialog).toBeVisible();
  const captureInput = captureDialog.getByRole("textbox", { name: "Start talking or typing…" });
  await captureInput.fill(title);
  await Promise.all([
    page.waitForResponse((response) => response.url().endsWith("/api/journal/transcript/process") && response.request().method() === "POST" && response.ok()),
    captureInput.press("Enter"),
  ]);

  await page.goto("/kanban");
  const taskButton = page.getByRole("button", { name: `Open task: ${title}` });
  await expect(taskButton).toBeVisible();
  await taskButton.click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("No comments yet")).toBeVisible();

  await page.getByLabel("Add a Markdown comment").fill(comment);
  await Promise.all([
    page.waitForResponse((response) => response.url().includes("/comments") && response.request().method() === "POST" && response.status() === 201),
    page.getByRole("button", { name: "Add comment" }).click(),
  ]);
  await expect(page.getByText("Playwright note:")).toBeVisible();

  const tasksResponse = await page.request.get("/api/tasks");
  expect(tasksResponse.ok()).toBe(true);
  const task = (await tasksResponse.json()).find(
    (candidate: { text: string }) => candidate.text === title,
  );
  expect(task).toBeDefined();

  const rejected = await page.request.get(`/api/tasks/${task.id}/comments`, {
    headers: { Authorization: "Bearer invalid-agent-token" },
  });
  expect(rejected.status()).toBe(401);

  const agentToken = process.env.GUTTER_E2E_AGENT_TOKEN;
  if (!agentToken) throw new Error("GUTTER_E2E_AGENT_TOKEN is not configured");
  const agentComment = {
    body: "Agent verification comment",
    source_ref: "playwright:task-conversation",
  };
  const agentHeaders = {
    Authorization: `Bearer ${agentToken}`,
    "Idempotency-Key": "playwright-agent-comment-1",
  };
  const firstAgentWrite = await page.request.post(`/api/tasks/${task.id}/comments`, {
    headers: agentHeaders,
    data: agentComment,
  });
  expect(firstAgentWrite.status()).toBe(201);
  const retryAgentWrite = await page.request.post(`/api/tasks/${task.id}/comments`, {
    headers: agentHeaders,
    data: agentComment,
  });
  expect(retryAgentWrite.status()).toBe(200);
  expect((await retryAgentWrite.json()).id).toBe((await firstAgentWrite.json()).id);

  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: `Move ${title}` }).click();
  await Promise.all([
    page.waitForResponse((response) => response.url().endsWith("/api/tasks") && response.request().method() === "POST" && response.ok()),
    page.getByRole("menuitem", { name: "In Progress" }).click(),
  ]);

  await page.reload();
  await expect(page.getByRole("button", { name: `Open task: ${title}` })).toBeVisible();
  await page.getByRole("button", { name: `Open task: ${title}` }).click();
  const drawer = page.locator('[data-slot="sheet-content"]');
  await expect(drawer.getByText("In Progress", { exact: true })).toBeVisible();
  await expect(page.getByText("Playwright note:")).toBeVisible();
  await expect(page.getByText("Agent verification comment")).toBeVisible();
  await expect(page.getByText("Jynx", { exact: true })).toBeVisible();
  await page.getByText("Provenance", { exact: true }).click();
  await expect(page.getByText("playwright:task-conversation")).toBeVisible();
  await page.screenshot({ path: "test-results/task-conversation.png", fullPage: true });
});

test("column visibility preserves blocked task identity and status", async ({ page }) => {
  const title = `Blocked visibility task ${Date.now()}`;
  const createResponse = await page.request.post("/api/tasks", {
    data: { action: "add", task: { title, status: "blocked" } },
  });
  expect(createResponse.ok()).toBe(true);
  const createdTask = (await createResponse.json()).task as { id: string; status: string };
  expect(createdTask.status).toBe("blocked");

  let moveRequests = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/api/tasks") && request.method() === "POST" && request.postDataJSON()?.action === "move") {
      moveRequests += 1;
    }
  });

  await page.goto("/kanban");
  await expect(page.getByRole("heading", { name: "Blocked" })).toBeVisible();
  await expect(page.getByRole("button", { name: `Open task: ${title}` })).toBeVisible();

  await page.getByRole("button", { name: "Customize board" }).click();
  const editor = page.getByRole("dialog", { name: "Customize board" });
  await editor.getByRole("switch", { name: "Show Blocked column" }).click();
  await editor.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByRole("heading", { name: "Blocked" })).toBeHidden();
  await expect(page.getByRole("button", { name: `Open task: ${title}` })).toBeHidden();

  const hiddenTasksResponse = await page.request.get("/api/tasks?status=open,in-progress,blocked,done&limit=500");
  expect(hiddenTasksResponse.ok()).toBe(true);
  const hiddenTask = (await hiddenTasksResponse.json()).find((task: { id: string }) => task.id === createdTask.id);
  expect(hiddenTask).toMatchObject({ id: createdTask.id, status: "blocked" });

  await page.getByRole("button", { name: "Customize board" }).click();
  await editor.getByRole("switch", { name: "Show Blocked column" }).click();
  await editor.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByRole("button", { name: `Open task: ${title}` })).toBeVisible();

  const restoredTasksResponse = await page.request.get("/api/tasks?status=open,in-progress,blocked,done&limit=500");
  const restoredTask = (await restoredTasksResponse.json()).find((task: { id: string }) => task.id === createdTask.id);
  expect(restoredTask).toMatchObject({ id: createdTask.id, status: "blocked" });
  expect(moveRequests).toBe(0);
});
