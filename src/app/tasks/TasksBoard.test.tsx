import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crmApiFetch } from "../../lib/api-client";
import TasksBoard from "./TasksBoard";

vi.mock("../../lib/api-client", () => ({ crmApiFetch: vi.fn() }));
vi.mock("../components/WorkspaceModuleAccess", () => ({
  useWorkspaceFeatureAccess: () => ["tasks.projects", "tasks.templates", "tasks.dependencies"],
  useWorkspaceModuleAccess: () => ["tasks"],
}));

afterEach(() => {
  cleanup();
  window.history.replaceState({}, '', '/');
});

const taskId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const todoStageId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const doneStageId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const taskDueAt = new Date(new Date().getFullYear(), new Date().getMonth(), 15, 12).toISOString();
const apiFetchMock = vi.mocked(crmApiFetch);

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("TasksBoard", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
    apiFetchMock.mockImplementation(async (path, init = {}) => {
      const url = new URL(path, "https://crm.test");
      if (url.pathname === "/tasks" && (init.method ?? "GET") === "GET") {
        return jsonResponse({ data: [{
          id: taskId,
          title: "Draft project brief",
          description: null,
          status: "open",
          priority: "high",
          stageId: todoStageId,
          stage: { id: todoStageId, name: "To do", status: "OPEN", position: 0, color: "#64748b" },
          projectId: null,
          project: null,
          dueAt: taskDueAt,
          assignedToUserId: null,
          assignedToUserIds: [],
          assignees: [],
          assignedToName: null,
          parentTaskId: null,
          recurrenceFrequency: null,
          recurrenceInterval: 1,
          recurrenceEndAt: null,
          checklistItems: [],
          dependencies: [],
          subtasks: [],
        }] });
      }
      if (url.pathname === "/tasks" && init.method === "POST") {
        return jsonResponse({ data: { id: taskId } });
      }
      if (url.pathname === "/tasks/stages") {
        return jsonResponse({ data: [
          { id: todoStageId, name: "To do", status: "OPEN", position: 0, color: "#64748b" },
          { id: doneStageId, name: "Done", status: "COMPLETED", position: 1, color: "#22c55e" },
        ] });
      }
      if (url.pathname === "/organizations/members") {
        return jsonResponse({ data: [
          { userId: "employee-a", name: "Maya Chen", status: "active", enabledModules: ["tasks"] },
          { userId: "employee-b", name: "Jordan Lee", status: "active", enabledModules: ["tasks"] },
        ] });
      }
      if (url.pathname === "/tasks/projects" || url.pathname === "/tasks/templates") {
        return jsonResponse({ data: [] });
      }
      if (url.pathname === `/tasks/${taskId}/comments` || url.pathname === `/tasks/${taskId}/history`) {
        return jsonResponse({ data: [] });
      }
      if (url.pathname === `/tasks/${taskId}` && init.method === "PATCH") return jsonResponse({ data: {} });
      return jsonResponse({ error: { message: `Unexpected request: ${url.pathname}` } }, 404);
    });
  });

  it("loads the task list by default and moves a task using the Tasks API", async () => {
    const user = userEvent.setup();
    render(<TasksBoard />);

    expect(await screen.findByText("Draft project brief")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Tasks" })).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith(expect.stringMatching(/^\/tasks\?/), expect.anything());

    await user.selectOptions(screen.getByRole("combobox", { name: "Move Draft project brief to stage" }), doneStageId);
    await waitFor(() => {
      const update = apiFetchMock.mock.calls.find(([path, init]) => path === `/tasks/${taskId}` && init?.method === "PATCH");
      expect(update).toBeDefined();
      expect(JSON.parse(String(update?.[1]?.body))).toEqual({ stageId: doneStageId });
    });
  });

  it("assigns one task to multiple employees", async () => {
    const user = userEvent.setup();
    render(<TasksBoard />);

    await screen.findByText("Draft project brief");
    await user.click(screen.getByText("Create task", { selector: "summary" }));
    await user.type(screen.getByLabelText("Title"), "Prepare renewal plan");
    await user.click(screen.getByLabelText("Maya Chen"));
    await user.click(screen.getByLabelText("Jordan Lee"));
    await user.click(screen.getByRole("button", { name: "Create task" }));

    await waitFor(() => {
      const create = apiFetchMock.mock.calls.find(([path, init]) => path === "/tasks" && init?.method === "POST");
      expect(JSON.parse(String(create?.[1]?.body))).toMatchObject({
        title: "Prepare renewal plan",
        assignedToUserIds: ["employee-a", "employee-b"],
      });
    });
  });

  it("explains when no task-enabled employees are available", async () => {
    const defaultFetch = apiFetchMock.getMockImplementation();
    apiFetchMock.mockImplementation(async (path, init = {}) => {
      if (path === "/organizations/members") return jsonResponse({ data: [] });
      return defaultFetch!(path, init);
    });

    const user = userEvent.setup();
    render(<TasksBoard />);

    await screen.findByText("Draft project brief");
    await user.click(screen.getByText("Create task", { selector: "summary" }));
    expect(await screen.findByText(/No other active employees have Tasks access/)).toBeInTheDocument();
  });

  it("opens the task board filtered to company-related tasks", async () => {
    const companyId = "22222222-2222-4222-8222-222222222222";
    window.history.replaceState({}, "", `/tasks?relatedToType=company&relatedToId=${companyId}`);
    render(<TasksBoard />);

    expect(await screen.findByText("Draft project brief")).toBeInTheDocument();
    expect(screen.getByText("Showing tasks linked to the selected company.")).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith(
      `/tasks?q=&relatedToType=company&relatedToId=${companyId}`,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("shows due tasks in the calendar and opens their details", async () => {
    const user = userEvent.setup();
    render(<TasksBoard />);

    await screen.findByText("Draft project brief");
    await user.click(screen.getByRole("button", { name: "Information: Tasks and calendar" }));
    expect(screen.getByText(/use Calendar for due dates by month, week, or day/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Task layout"), "calendar");

    expect(screen.getByRole("region", { name: "Tasks calendar" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Draft project brief, High priority, To do" }));
    expect(screen.getByRole("complementary", { name: "Task details: Draft project brief" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Close task details" }));
    await user.click(screen.getByRole("button", { name: "Week" }));
    expect(screen.getByRole("button", { name: "Day" })).toHaveAttribute("aria-pressed", "false");
    await user.click(screen.getByRole("button", { name: "Day" }));
    expect(screen.getByRole("button", { name: "Day" })).toHaveAttribute("aria-pressed", "true");
  });

  it("offers starter templates when the workspace has no saved templates", async () => {
    const user = userEvent.setup();
    render(<TasksBoard />);

    await screen.findByText("Draft project brief");
    await user.selectOptions(screen.getByLabelText("Choose task template"), "starter-customer-follow-up");
    await user.click(screen.getByRole("button", { name: "Create from template" }));

    await waitFor(() => {
      const create = apiFetchMock.mock.calls.find(([path, init]) => path === "/tasks" && init?.method === "POST");
      expect(JSON.parse(String(create?.[1]?.body))).toMatchObject({
        title: "Follow up with customer",
        priority: "NORMAL",
        checklistItems: ["Review recent account activity", "Prepare the follow-up", "Record the outcome and next step"],
      });
    });
  });
});
