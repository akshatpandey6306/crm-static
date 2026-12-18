"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import { crmApiFetch } from "../../lib/api-client";
import { useWorkspaceAutoRefresh } from "../components/WorkspaceAutoRefresh";
import { useWorkspaceFeatureAccess, useWorkspaceModuleAccess } from "../components/WorkspaceModuleAccess";
import InfoPopover from "../components/InfoPopover";
import ExportMenu from "../components/ExportMenu";
import type { ExportDataset } from "../../lib/data-export";
import "./tasks.css";

type Stage = { id: string; name: string; status: string; position: number; color: string };
type Project = { id: string; name: string; color: string; taskCount: number };
type Member = { userId: string; name: string; status: string; enabledModules: string[] };
type ChecklistItem = { id: string; title: string; completed: boolean; completedAt: string | null };
type Task = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  stageId: string;
  stage: Stage;
  projectId: string | null;
  project: { id: string; name: string; color: string } | null;
  dueAt: string | null;
  assignedToUserId: string | null;
  assignedToUserIds: string[];
  assignees: Array<{ userId: string; name: string }>;
  assignedToName: string | null;
  parentTaskId: string | null;
  recurrenceFrequency: string | null;
  recurrenceInterval: number;
  recurrenceEndAt: string | null;
  checklistItems: ChecklistItem[];
  dependencies: { id: string; title: string; status: string }[];
  subtasks: { id: string; title: string; status: string; dueAt: string | null }[];
};
type Template = { id: string; name: string; title: string; description: string | null; priority: string; checklistItems: string[] };
type Comment = { id: string; body: string; authorName: string; createdAt: string };
type History = { id: string; action: string; fromValue: string | null; toValue: string | null; actorName: string; createdAt: string };
type Payload<T> = { data: T };
type CalendarView = "month" | "week" | "day";
type TaskLayout = "list" | "board" | "calendar";

const starterTemplates: Template[] = [
  {
    id: "starter-customer-follow-up",
    name: "Customer follow-up",
    title: "Follow up with customer",
    description: "Confirm the latest discussion, agree on next steps, and record the outcome.",
    priority: "NORMAL",
    checklistItems: ["Review recent account activity", "Prepare the follow-up", "Record the outcome and next step"],
  },
  {
    id: "starter-deal-kickoff",
    name: "New deal kickoff",
    title: "Prepare deal kickoff",
    description: "Organize the first working session for this opportunity.",
    priority: "HIGH",
    checklistItems: ["Confirm key stakeholders", "Review goals and requirements", "Agree on the next milestone"],
  },
  {
    id: "starter-renewal-planning",
    name: "Renewal planning",
    title: "Prepare renewal review",
    description: "Review the account and plan the upcoming renewal conversation.",
    priority: "NORMAL",
    checklistItems: ["Review contract end date", "Check account activity and open issues", "Prepare renewal options"],
  },
];

function messageFrom(payload: unknown) {
  if (!payload || typeof payload !== "object") return "The server returned an invalid response.";
  const body = payload as { error?: { message?: unknown }; message?: unknown };
  const message = body.error?.message ?? body.message;
  return typeof message === "string" ? message : "The request could not be completed.";
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await crmApiFetch(path, init);
  const payload: unknown = await response.json();
  if (!response.ok) throw new Error(messageFrom(payload));
  return payload as T;
}

function dateLabel(value: string | null) {
  if (!value) return "No due date";
  return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function formatLabel(value: string) {
  return value.split("_").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
}

function normalizeTask(value: unknown, fallbackStage?: Stage): Task {
  const task = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const text = (key: string, fallback = "") => typeof task[key] === "string" ? task[key] as string : fallback;
  const stageValue = task.stage && typeof task.stage === "object" ? task.stage as Partial<Stage> : null;
  const status = text("status", "todo");
  const stage: Stage = {
    id: stageValue?.id ?? text("stageId", fallbackStage?.id ?? `stage-${status}`),
    name: stageValue?.name ?? fallbackStage?.name ?? formatLabel(status),
    status: stageValue?.status ?? status,
    position: typeof stageValue?.position === "number" ? stageValue.position : fallbackStage?.position ?? 0,
    color: stageValue?.color ?? fallbackStage?.color ?? "#7c6cf2",
  };
  const rawAssignees = Array.isArray(task.assignees) ? task.assignees : [];
  const assignees = rawAssignees.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const member = entry as Record<string, unknown>;
    return typeof member.name === "string" ? [{ userId: typeof member.userId === "string" ? member.userId : "", name: member.name }] : [];
  });
  return {
    id: text("id", `task-${Date.now()}`), title: text("title", "Untitled task"),
    description: typeof task.description === "string" ? task.description : null, status,
    priority: text("priority", "normal").toLowerCase(), stageId: text("stageId", stage.id), stage,
    projectId: typeof task.projectId === "string" ? task.projectId : null,
    project: task.project && typeof task.project === "object" ? task.project as Task["project"] : null,
    dueAt: typeof task.dueAt === "string" ? task.dueAt : null,
    assignedToUserId: typeof task.assignedToUserId === "string" ? task.assignedToUserId : null,
    assignedToUserIds: Array.isArray(task.assignedToUserIds) ? task.assignedToUserIds.filter((id): id is string => typeof id === "string") : [],
    assignees, assignedToName: typeof task.assignedToName === "string" ? task.assignedToName : typeof task.owner === "string" ? task.owner : null,
    parentTaskId: typeof task.parentTaskId === "string" ? task.parentTaskId : null,
    recurrenceFrequency: typeof task.recurrenceFrequency === "string" ? task.recurrenceFrequency : null,
    recurrenceInterval: typeof task.recurrenceInterval === "number" ? task.recurrenceInterval : 1,
    recurrenceEndAt: typeof task.recurrenceEndAt === "string" ? task.recurrenceEndAt : null,
    checklistItems: Array.isArray(task.checklistItems) ? task.checklistItems as ChecklistItem[] : [],
    dependencies: Array.isArray(task.dependencies) ? task.dependencies as Task["dependencies"] : [],
    subtasks: Array.isArray(task.subtasks) ? task.subtasks as Task["subtasks"] : [],
  };
}

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function taskDateKey(value: string | null) {
  if (!value) return null;
  const datePart = value.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(datePart) ? datePart : null;
}

function calendarPeriodLabel(date: Date, view: CalendarView) {
  if (view === "month") return date.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  if (view === "day") return date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const start = new Date(date);
  start.setDate(date.getDate() - date.getDay());
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const format = (value: Date) => value.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  return `${format(start)} to ${format(end)}`;
}

export default function TasksBoard() {
  const enabledFeatures = useWorkspaceFeatureAccess();
  const enabledModules = useWorkspaceModuleAccess();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [stages, setStages] = useState<Stage[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [history, setHistory] = useState<History[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [query, setQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [layout, setLayout] = useState<TaskLayout>("list");
  const [calendarView, setCalendarView] = useState<CalendarView>("month");
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [relatedFilter, setRelatedFilter] = useState<{ type: string; id: string } | null>(null);
  const [relatedFilterReady, setRelatedFilterReady] = useState(false);
  const [templateId, setTemplateId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [newProjectName, setNewProjectName] = useState("");
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [checklistTitle, setChecklistTitle] = useState("");
  const [commentBody, setCommentBody] = useState("");
  const [mentionedUserIds, setMentionedUserIds] = useState<string[]>([]);
  const [dependencyId, setDependencyId] = useState("");
  useWorkspaceAutoRefresh(setRefresh);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const relatedToType = params.get("relatedToType");
    const relatedToId = params.get("relatedToId");
    if (relatedToType && relatedToId) setRelatedFilter({ type: relatedToType, id: relatedToId });
    setRelatedFilterReady(true);
  }, []);

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!relatedFilterReady) return;
    if (!enabledFeatures) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [taskPayload, stagePayload, projectPayload, templatePayload, memberPayload] = await Promise.all([
        api<Payload<Task[]>>(`/tasks?q=${encodeURIComponent(query)}${projectFilter ? `&projectId=${encodeURIComponent(projectFilter)}` : ""}${relatedFilter ? `&relatedToType=${encodeURIComponent(relatedFilter.type)}&relatedToId=${encodeURIComponent(relatedFilter.id)}` : ""}`, { signal }),
        api<Payload<Stage[]>>("/tasks/stages", { signal }),
        enabledFeatures.includes("tasks.projects")
          ? api<Payload<Project[]>>("/tasks/projects", { signal })
          : Promise.resolve({ data: [] as Project[] }),
        enabledFeatures.includes("tasks.templates")
          ? api<Payload<Template[]>>("/tasks/templates", { signal })
          : Promise.resolve({ data: [] as Template[] }),
        api<Payload<Member[]>>("/organizations/members", { signal }),
      ]);
      const safeStages = Array.isArray(stagePayload.data) ? stagePayload.data.filter((stage): stage is Stage => Boolean(stage && typeof stage.id === "string" && typeof stage.name === "string")) : [];
      const fallbackStage = safeStages[0] ?? { id: "stage-todo", name: "To do", status: "todo", position: 0, color: "#7c6cf2" };
      const normalizedTasks = Array.isArray(taskPayload.data) ? taskPayload.data.map((task) => normalizeTask(task, fallbackStage)) : [];
      setTasks(normalizedTasks);
      setStages(safeStages.length ? safeStages : [fallbackStage]);
      setProjects(projectPayload.data);
      setTemplates(templatePayload.data);
      setMembers(memberPayload.data.filter((member) => member.status === "active" && member.enabledModules.includes("tasks")));
      setSelectedId((current) => current && normalizedTasks.some((task) => task.id === current) ? current : "");
    } catch (caught) {
      if (caught instanceof Error && caught.name === "AbortError") return;
      setError(caught instanceof Error ? caught.message : "Could not load tasks.");
    } finally {
      setLoading(false);
    }
  }, [enabledFeatures, projectFilter, query, relatedFilter, relatedFilterReady]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => void load(controller.signal), query ? 180 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [load, refresh]);

  const selected = tasks.find((task) => task.id === selectedId) ?? null;
  const visibleTasks = useMemo(() => tasks.filter((task) => !task.parentTaskId), [tasks]);
  async function taskExportDataset(): Promise<ExportDataset> {
    return {
      fileName: `leadpilot-tasks-${new Date().toISOString().slice(0, 10)}`,
      title: "Task register",
      headers: ["Title", "Description", "Status", "Stage", "Priority", "Project", "Due at", "Assignees", "Recurrence", "Checklist", "Dependencies", "Subtasks"],
      rows: visibleTasks.map((task) => [
        task.title,
        task.description ?? "",
        task.status,
        task.stage.name,
        task.priority,
        task.project?.name ?? "",
        task.dueAt,
        task.assignees.map(({ name }) => name).join(", ") || "Unassigned",
        task.recurrenceFrequency ? `${task.recurrenceFrequency} every ${task.recurrenceInterval}${task.recurrenceEndAt ? ` until ${task.recurrenceEndAt}` : ""}` : "",
        task.checklistItems.map((item) => `${item.completed ? "[x]" : "[ ]"} ${item.title}`).join("; "),
        task.dependencies.map((dependency) => `${dependency.title} (${dependency.status})`).join("; "),
        task.subtasks.map((subtask) => `${subtask.title} (${subtask.status})`).join("; "),
      ]),
    };
  }
  const calendarDays = useMemo(() => {
    let start: Date;
    let count: number;
    if (calendarView === "month") {
      const firstOfMonth = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1);
      start = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1 - firstOfMonth.getDay());
      count = Math.ceil((firstOfMonth.getDay() + new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 0).getDate()) / 7) * 7;
    } else if (calendarView === "week") {
      start = new Date(calendarDate);
      start.setDate(calendarDate.getDate() - calendarDate.getDay());
      count = 7;
    } else {
      start = new Date(calendarDate);
      count = 1;
    }

    return Array.from({ length: count }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      const key = dateKey(date);
      return {
        date,
        key,
        inCurrentMonth: date.getMonth() === calendarDate.getMonth(),
        tasks: visibleTasks.filter((task) => taskDateKey(task.dueAt) === key),
      };
    });
  }, [calendarDate, calendarView, visibleTasks]);
  const unscheduledTasks = useMemo(() => visibleTasks.filter((task) => !taskDateKey(task.dueAt)), [visibleTasks]);

  useEffect(() => {
    if (!selected) {
      setComments([]);
      setHistory([]);
      return;
    }
    const controller = new AbortController();
    Promise.all([
      api<Payload<Comment[]>>(`/tasks/${selected.id}/comments`, { signal: controller.signal }),
      api<Payload<History[]>>(`/tasks/${selected.id}/history`, { signal: controller.signal }),
    ]).then(([commentPayload, historyPayload]) => {
      setComments(commentPayload.data);
      setHistory(historyPayload.data);
    }).catch((caught: unknown) => {
      if (!(caught instanceof Error && caught.name === "AbortError")) setError(caught instanceof Error ? caught.message : "Could not load task activity.");
    });
    return () => controller.abort();
  }, [selectedId, refresh]);

  async function mutate(path: string, init: RequestInit, successMessage?: string) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api<unknown>(path, init);
      if (successMessage) setNotice(successMessage);
      setRefresh((value) => value + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The task could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const checklistItems = String(form.get("checklistItems") ?? "").split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
    const recurrenceFrequency = String(form.get("recurrenceFrequency") ?? "");
    const body = {
      title: form.get("title"),
      description: form.get("description"),
      dueAt: form.get("dueAt") || null,
      priority: form.get("priority"),
      projectId: form.get("projectId") || null,
      assignedToUserIds: form.getAll("assignedToUserIds").map(String),
      checklistItems,
      recurrenceFrequency: recurrenceFrequency || null,
      recurrenceInterval: Number(form.get("recurrenceInterval") || 1),
      recurrenceEndAt: form.get("recurrenceEndAt") || null,
    };
    const response = await saveTask(body, "/tasks", "Task created.");
    if (response?.data?.id) setSelectedId(response.data.id as string);
    if (response) formElement.reset();
  }

  async function saveTask(body: Record<string, unknown>, path: string, success: string) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await api<Payload<Task>>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      setNotice(success);
      setRefresh((value) => value + 1);
      return response;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The task could not be saved.");
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function moveTask(task: Task, stageId: string) {
    await mutate(`/tasks/${task.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stageId }) });
  }

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newProjectName.trim()) return;
    await mutate("/tasks/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: newProjectName.trim() }) }, "Project created.");
    setNewProjectName("");
  }

  async function createTemplate() {
    if (!selected) return;
    const name = window.prompt("Name this reusable task template", selected.title);
    if (!name?.trim()) return;
    await mutate("/tasks/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        title: selected.title,
        description: selected.description,
        priority: selected.priority.toUpperCase(),
        checklistItems: selected.checklistItems.map((item) => item.title),
      }),
    }, "Template saved.");
  }

  async function applyTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!templateId) return;
    const starter = starterTemplates.find((item) => item.id === templateId);
    if (!starter && !templates.some((item) => item.id === templateId)) return;
    const result = starter
      ? await saveTask({
        title: starter.title,
        description: starter.description,
        priority: starter.priority,
        projectId: projectFilter || null,
        checklistItems: starter.checklistItems,
      }, "/tasks", "Task created from starter template.")
      : await saveTask({}, `/tasks/templates/${templateId}/apply`, "Task created from template.");
    if (result?.data?.id) setSelectedId(result.data.id);
    if (result) setTemplateId("");
  }

  async function addSubtask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !subtaskTitle.trim()) return;
    await mutate(`/tasks/${selected.id}/subtasks`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: subtaskTitle.trim() }) }, "Subtask added.");
    setSubtaskTitle("");
  }

  async function addChecklistItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !checklistTitle.trim()) return;
    await mutate(`/tasks/${selected.id}/checklist`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: checklistTitle.trim() }) }, "Checklist item added.");
    setChecklistTitle("");
  }

  async function addDependency(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !dependencyId) return;
    await mutate(`/tasks/${selected.id}/dependencies`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dependsOnTaskId: dependencyId }) }, "Dependency added.");
    setDependencyId("");
  }

  async function addComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !commentBody.trim()) return;
    await mutate(`/tasks/${selected.id}/comments`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: commentBody.trim(), mentionedUserIds }) }, "Comment added.");
    setCommentBody("");
    setMentionedUserIds([]);
  }

  return (
    <main className="tasks-screen">
      <header className="tasks-header">
        <div>
          <span className="tasks-eyebrow">Plan and deliver</span>
          <div className="tasks-heading-line">
            <h1>Tasks</h1>
            <InfoPopover title="Tasks and calendar">
              Review tasks in List by default, switch to Board to track stages, or use Calendar for due dates by month, week, or day. Search and project filters apply to every view. Select a task to open its checklist, dependencies, comments, and history. Tasks without a due date are listed separately in Calendar.
            </InfoPopover>
          </div>
          <p>Manage project work, ownership, checklists, and dependencies independently from activity history.</p>
        </div>
        <div className="tasks-header-actions">
          {enabledModules?.includes("tasks") && <ExportMenu dataset={taskExportDataset} disabled={loading || !visibleTasks.length} />}
          {enabledFeatures?.includes("tasks.projects") && <form className="tasks-inline-project" onSubmit={(event) => void createProject(event)}>
            <input aria-label="New project name" placeholder="New project" value={newProjectName} onChange={(event) => setNewProjectName(event.target.value)} />
            <button type="submit" disabled={saving || !newProjectName.trim()}>Add project</button>
          </form>}
          {enabledFeatures?.includes("tasks.templates") && <form className="tasks-inline-project" onSubmit={(event) => void applyTemplate(event)}>
            <select aria-label="Choose task template" value={templateId} onChange={(event) => setTemplateId(event.target.value)}>
              <option value="">Use template...</option>
              <optgroup label="Starter templates">
                {starterTemplates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
              </optgroup>
              {templates.length > 0 && <optgroup label="Workspace templates">
                {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
              </optgroup>}
            </select>
            <button type="submit" disabled={saving || !templateId}>Create from template</button>
          </form>}
        </div>
      </header>

      {error && <p className="tasks-alert" role="alert">{error}<button type="button" onClick={() => setRefresh((value) => value + 1)}>Retry</button></p>}
      {notice && <p className="tasks-notice" role="status">{notice}</p>}
      {relatedFilter?.type === "company" && <p className="tasks-notice" role="status">Showing tasks linked to the selected company.</p>}

      <section className="tasks-toolbar" aria-label="Task filters">
        <input aria-label="Search tasks" placeholder="Search tasks..." value={query} onChange={(event) => setQuery(event.target.value)} />
        {enabledFeatures?.includes("tasks.projects") && <select aria-label="Filter by project" value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}>
          <option value="">All projects</option>
          {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select>}
        <span>{visibleTasks.length} {visibleTasks.length === 1 ? "task" : "tasks"}</span>
        <label className="tasks-layout-select"><span>View</span><select aria-label="Task layout" value={layout} onChange={(event) => setLayout(event.target.value as TaskLayout)}>
          <option value="list">List</option><option value="board">Board</option><option value="calendar">Calendar</option>
        </select></label>
      </section>

      <section className="tasks-create-panel">
        <details>
          <summary>Create task</summary>
          <form className="tasks-create-form" onSubmit={(event) => void createTask(event)}>
            <label>Title<input name="title" required maxLength={160} /></label>
            <label>Description<textarea name="description" rows={2} maxLength={10000} /></label>
            {enabledFeatures?.includes("tasks.projects") && <label>Project<select name="projectId" defaultValue=""><option value="">No project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>}
            <fieldset className="tasks-assignee-options">
              <legend>Assign to employees</legend>
              <p>{members.length ? "Choose one or more employees. Everyone will share the same task progress." : "No other active employees have Tasks access. Enable Tasks for teammates in workspace member settings to assign them here."}</p>
              {members.length > 0 && <div>{members.map((member) => <label key={member.userId}><input type="checkbox" name="assignedToUserIds" value={member.userId} />{member.name}</label>)}</div>}
            </fieldset>
            <label>Priority<select name="priority" defaultValue="NORMAL"><option value="LOW">Low</option><option value="NORMAL">Normal</option><option value="HIGH">High</option></select></label>
            <label>Due date<input name="dueAt" type="date" /></label>
            <label>Repeat<select name="recurrenceFrequency" defaultValue=""><option value="">Does not repeat</option><option value="DAILY">Daily</option><option value="WEEKLY">Weekly</option><option value="MONTHLY">Monthly</option><option value="YEARLY">Yearly</option></select></label>
            <label>Every (interval)<input name="recurrenceInterval" type="number" min={1} max={365} defaultValue={1} /></label>
            <label>Repeat until<input name="recurrenceEndAt" type="date" /></label>
            <label className="tasks-wide">Checklist items<textarea name="checklistItems" rows={3} placeholder="One item per line" /></label>
            <button type="submit" disabled={saving}>Create task</button>
          </form>
        </details>
      </section>

      {layout === "list" ? (
        <section className="tasks-list" aria-label="Task list" aria-busy={loading}>
          <div className="tasks-list-scroll">
            <table>
              <thead><tr><th>Task</th><th>Project</th><th>Stage</th><th>Due date</th><th>Assignees</th><th>Priority</th><th>Move stage</th></tr></thead>
              <tbody>
                {visibleTasks.map((task) => <tr key={task.id}>
                  <td><button className="tasks-list-open" type="button" onClick={() => setSelectedId(task.id)}>{task.title}</button>{task.description && <small>{task.description}</small>}</td>
                  <td>{task.project?.name ?? "—"}</td>
                  <td>{task.stage.name}</td>
                  <td>{dateLabel(task.dueAt)}</td>
                  <td>{task.assignees.map(({ name }) => name).join(", ") || "Unassigned"}</td>
                  <td><span className={`tasks-priority tasks-priority-${task.priority}`}>{formatLabel(task.priority)}</span></td>
                  <td><select aria-label={`Move ${task.title} to stage`} value={task.stageId} disabled={saving} onChange={(event) => void moveTask(task, event.target.value)}>
                    {stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}
                  </select></td>
                </tr>)}
                {!loading && visibleTasks.length === 0 && <tr><td colSpan={7} className="tasks-list-empty">No tasks match these filters.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      ) : layout === "board" ? (
        <section className="tasks-board" aria-label="Tasks by stage" aria-busy={loading}>
          {stages.map((stage) => {
            const stageTasks = visibleTasks.filter((task) => task.stageId === stage.id);
            return (
              <section className="tasks-column" key={stage.id} style={{ "--task-stage-color": stage.color } as CSSProperties}>
                <header><span className="tasks-stage-dot" /><div><strong>{stage.name}</strong><small>{stageTasks.length} tasks</small></div></header>
                <div className="tasks-column-cards">
                  {stageTasks.map((task) => (
                    <article className={`tasks-card${task.id === selectedId ? " is-selected" : ""}`} key={task.id}>
                      <button className="tasks-card-open" type="button" onClick={() => setSelectedId(task.id)}>
                        <span className={`tasks-priority tasks-priority-${task.priority}`}>{formatLabel(task.priority)}</span>
                        <strong>{task.title}</strong>
                        {task.project && <small className="tasks-project-tag" style={{ "--project-color": task.project.color } as CSSProperties}>{task.project.name}</small>}
                        <span className="tasks-card-meta">
                          <span>{dateLabel(task.dueAt)}</span>
                          <span>{task.checklistItems.filter((item) => item.completed).length}/{task.checklistItems.length} checklist</span>
                        </span>
                      </button>
                      <label className="tasks-move-label">Move to
                        <select aria-label={`Move ${task.title} to stage`} value={task.stageId} disabled={saving} onChange={(event) => void moveTask(task, event.target.value)}>
                          {stages.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
                        </select>
                      </label>
                    </article>
                  ))}
                  {!stageTasks.length && <p className="tasks-empty-column">No tasks here yet.</p>}
                </div>
              </section>
            );
          })}
          {!loading && stages.length === 0 && <p className="tasks-empty-board">No task stages are available.</p>}
        </section>
      ) : (
        <section className="tasks-calendar" aria-label="Tasks calendar" aria-busy={loading}>
          <div className="tasks-calendar-toolbar">
            <div className="tasks-calendar-period">
              <button type="button" aria-label="Previous period" onClick={() => setCalendarDate((date) => {
                if (calendarView === "month") return new Date(date.getFullYear(), date.getMonth() - 1, 1);
                const next = new Date(date);
                next.setDate(date.getDate() + (calendarView === "day" ? -1 : -7));
                return next;
              })}>Previous</button>
              <h2>{calendarPeriodLabel(calendarDate, calendarView)}</h2>
              <button type="button" aria-label="Next period" onClick={() => setCalendarDate((date) => {
                if (calendarView === "month") return new Date(date.getFullYear(), date.getMonth() + 1, 1);
                const next = new Date(date);
                next.setDate(date.getDate() + (calendarView === "day" ? 1 : 7));
                return next;
              })}>Next</button>
              <button type="button" onClick={() => setCalendarDate(new Date())}>Today</button>
            </div>
            <div className="tasks-calendar-view-switch" role="group" aria-label="Calendar period view">
              {(["month", "week", "day"] as const).map((view) => (
                <button key={view} type="button" aria-pressed={calendarView === view} onClick={() => setCalendarView(view)}>{formatLabel(view)}</button>
              ))}
            </div>
          </div>
          <p className="tasks-calendar-note">Internal task due-date calendar. Google and Outlook sync are not connected.</p>
          <div className="tasks-calendar-scroll">
            {calendarView !== "day" && <div className="tasks-calendar-weekdays" aria-hidden="true">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <span key={day}>{day}</span>)}
            </div>}
            <div className={`tasks-calendar-grid is-${calendarView}`}>
              {calendarDays.map(({ date, key, inCurrentMonth, tasks: dayTasks }) => {
                const displayedTasks = calendarView === "month" ? dayTasks.slice(0, 3) : dayTasks;
                return (
                  <article className={`tasks-calendar-day${calendarView === "month" && !inCurrentMonth ? " is-outside-month" : ""}${key === dateKey(new Date()) ? " is-today" : ""}`} key={key} aria-label={`${date.toLocaleDateString()}: ${dayTasks.length} tasks`}>
                    <header>
                      <span>{date.getDate()}</span>
                      {calendarView !== "month" && <strong>{date.toLocaleDateString(undefined, { weekday: "long" })}</strong>}
                    </header>
                    <div className="tasks-calendar-events">
                      {displayedTasks.map((task) => (
                        <button className="tasks-calendar-event" type="button" key={task.id} aria-label={`${task.title}, ${formatLabel(task.priority)} priority, ${task.stage.name}`} onClick={() => setSelectedId(task.id)}>
                          <strong>{task.title}</strong>
                          <small>{task.stage.name}</small>
                        </button>
                      ))}
                      {calendarView === "month" && dayTasks.length > displayedTasks.length && <small className="tasks-calendar-more">+{dayTasks.length - displayedTasks.length} more</small>}
                      {!dayTasks.length && calendarView !== "month" && <p className="tasks-calendar-empty">No tasks due.</p>}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
          {unscheduledTasks.length > 0 && <section className="tasks-calendar-unscheduled" aria-label="Unscheduled tasks">
            <h3>No due date <span>{unscheduledTasks.length}</span></h3>
            <div>{unscheduledTasks.map((task) => <button type="button" key={task.id} onClick={() => setSelectedId(task.id)}>{task.title}<small>{task.stage.name}</small></button>)}</div>
          </section>}
        </section>
      )}

      {selected && <aside className="tasks-detail" aria-label={`Task details: ${selected.title}`}>
        <div className="tasks-detail-header">
          <div><span className="tasks-eyebrow">Task details</span><h2>{selected.title}</h2></div>
          <button type="button" aria-label="Close task details" onClick={() => setSelectedId("")}>×</button>
        </div>
        {selected.description && <p className="tasks-detail-description">{selected.description}</p>}
        <div className="tasks-detail-facts">
          <span><b>Assigned to</b>{selected.assignees.map(({ name }) => name).join(", ") || "Unassigned"}</span>
          <span><b>Due</b>{dateLabel(selected.dueAt)}</span>
          <span><b>Stage</b>{selected.stage.name}</span>
          {enabledFeatures?.includes("tasks.projects") && <span><b>Project</b>{selected.project?.name ?? "No project"}</span>}
          {selected.recurrenceFrequency && <span><b>Repeats</b>Every {selected.recurrenceInterval} {selected.recurrenceFrequency.toLowerCase()}</span>}
        </div>
        <section className="tasks-detail-section">
          <h3>Checklist</h3>
          {selected.checklistItems.map((item) => <label className="tasks-check-item" key={item.id}>
            <input type="checkbox" checked={item.completed} onChange={(event) => void mutate(`/tasks/${selected.id}/checklist/${item.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ completed: event.target.checked }) })} />
            <span className={item.completed ? "is-complete" : ""}>{item.title}</span>
            <button type="button" aria-label={`Remove ${item.title}`} onClick={() => void mutate(`/tasks/${selected.id}/checklist/${item.id}`, { method: "DELETE" })}>Remove</button>
          </label>)}
          <form className="tasks-detail-form" onSubmit={(event) => void addChecklistItem(event)}>
            <input aria-label="New checklist item" placeholder="Add checklist item" value={checklistTitle} onChange={(event) => setChecklistTitle(event.target.value)} />
            <button type="submit" disabled={saving || !checklistTitle.trim()}>Add</button>
          </form>
        </section>
        <section className="tasks-detail-section">
          <h3>Subtasks</h3>
          {selected.subtasks.map((subtask) => <div className="tasks-related-item" key={subtask.id}><span>{subtask.title}</span><small>{formatLabel(subtask.status)}</small></div>)}
          <form className="tasks-detail-form" onSubmit={(event) => void addSubtask(event)}>
            <input aria-label="New subtask title" placeholder="Add subtask" value={subtaskTitle} onChange={(event) => setSubtaskTitle(event.target.value)} />
            <button type="submit" disabled={saving || !subtaskTitle.trim()}>Add</button>
          </form>
        </section>
        {enabledFeatures?.includes("tasks.dependencies") && <section className="tasks-detail-section">
          <h3>Dependencies</h3>
          {selected.dependencies.map((dependency) => <div className="tasks-related-item" key={dependency.id}><span>{dependency.title}</span><small>{formatLabel(dependency.status)}</small></div>)}
          <form className="tasks-detail-form" onSubmit={(event) => void addDependency(event)}>
            <select aria-label="Choose prerequisite task" value={dependencyId} onChange={(event) => setDependencyId(event.target.value)}>
              <option value="">Select a prerequisite</option>
              {tasks.filter((task) => task.id !== selected.id && !selected.dependencies.some((item) => item.id === task.id)).map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}
            </select>
            <button type="submit" disabled={saving || !dependencyId}>Add</button>
          </form>
        </section>}
        {enabledFeatures?.includes("tasks.templates") && <section className="tasks-detail-section">
          <div className="tasks-section-heading"><h3>Reusable template</h3><button type="button" disabled={saving} onClick={() => void createTemplate()}>Save as template</button></div>
        </section>}
        <section className="tasks-detail-section">
          <h3>Comments</h3>
          {comments.map((comment) => <div className="tasks-comment" key={comment.id}><strong>{comment.authorName}</strong><span>{comment.body}</span><small>{new Date(comment.createdAt).toLocaleString()}</small></div>)}
          <form className="tasks-detail-form" onSubmit={(event) => void addComment(event)}>
            <input aria-label="Write a comment" placeholder="Write a comment" value={commentBody} onChange={(event) => setCommentBody(event.target.value)} />
            <label className="tasks-mention-picker">Mention teammates
              <select aria-label="Mention teammates" multiple size={Math.min(4, Math.max(2, members.filter((member) => member.status.toUpperCase() === "ACTIVE").length))} value={mentionedUserIds} onChange={(event) => setMentionedUserIds(Array.from(event.currentTarget.selectedOptions, (option) => option.value))} disabled={saving}>
                {members.filter((member) => member.status.toUpperCase() === "ACTIVE").map((member) => <option key={member.userId} value={member.userId}>{member.name}</option>)}
              </select>
              <small>Selected active teammates will receive an in-app notification.</small>
            </label>
            <button type="submit" disabled={saving || !commentBody.trim()}>Send</button>
          </form>
        </section>
        <section className="tasks-detail-section">
          <h3>History</h3>
          {history.map((event) => <div className="tasks-history-item" key={event.id}><span>{formatLabel(event.action)}</span><small>{event.actorName} · {new Date(event.createdAt).toLocaleString()}</small></div>)}
          {!history.length && <p className="tasks-muted">No task changes yet.</p>}
        </section>
      </aside>}
    </main>
  );
}
