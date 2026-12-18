import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crmApiFetch } from "../../../lib/api-client";
import EmailsManager from "./EmailsManager";

vi.mock("../../../lib/api-client", () => ({ crmApiFetch: vi.fn() }));
vi.mock("../../components/WorkspaceModuleAccess", () => ({
  useWorkspaceFeatureAccess: () => ["email.send"],
  useWorkspaceModuleAccess: () => ["email", "contacts"],
}));

afterEach(cleanup);

const apiFetchMock = vi.mocked(crmApiFetch);

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("EmailsManager", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
    apiFetchMock.mockImplementation(async (path, init = {}) => {
      if (path === "/emails/smtp-settings") {
        return jsonResponse({
          data: {
            configured: false,
            canManage: false,
            secretEncryptionConfigured: true,
          },
        });
      }
      if (path.startsWith("/contacts?")) {
        return jsonResponse({
          data: [{ id: "contact-1", name: "Olivia Rhye", email: "olivia@example.com" }],
          meta: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
        });
      }
      if (path.startsWith("/emails?")) return jsonResponse({ data: [] });
      if (path === "/emails" && init.method === "POST") {
        return jsonResponse({
          data: {
            id: "email-1",
            contactId: "contact-1",
            contactName: "Olivia Rhye",
            recipientName: "Olivia Rhye",
            recipientEmail: "olivia@example.com",
            subject: "Follow-up",
            body: "Thanks for your time.",
            deliveryStatus: "not_configured",
            sentAt: null,
            createdByName: "Alex Morgan",
            createdAt: "2026-10-29T10:00:00.000Z",
          },
        });
      }
      return jsonResponse({ error: { message: "Unexpected request" } }, 404);
    });
  });

  it("saves a contact email to the outbox without claiming delivery", async () => {
    const user = userEvent.setup();
    render(<EmailsManager />);

    await screen.findByRole("option", { name: "Olivia Rhye — olivia@example.com" }, { timeout: 5000 });
    await user.selectOptions(screen.getByLabelText("To"), "contact-1");
    await user.type(screen.getByLabelText("Subject"), "Follow-up");
    await user.type(screen.getByLabelText("Message"), "Thanks for your time.");
    await user.click(screen.getByRole("button", { name: "Save draft" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Saved to the outbox as a draft. Sending always requires a manual action.");
    expect(apiFetchMock).toHaveBeenCalledWith("/emails", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({
        contactId: "contact-1",
        subject: "Follow-up",
        body: "Thanks for your time.",
      }),
    }));
  });

  it("shows failed API errors without displaying a success notice", async () => {
    apiFetchMock.mockImplementation(async (path, init = {}) => {
      if (path === "/emails/smtp-settings") {
        return jsonResponse({
          data: { configured: false, canManage: false, secretEncryptionConfigured: true },
        });
      }
      if (path.startsWith("/contacts?")) {
        return jsonResponse({ data: [{ id: "contact-1", name: "Olivia Rhye", email: "olivia@example.com" }] });
      }
      if (path.startsWith("/emails?")) return jsonResponse({ data: [] });
      if (path === "/emails" && init.method === "POST") {
        return jsonResponse({ error: { message: "Email service unavailable" } }, 503);
      }
      return jsonResponse({ error: { message: "Unexpected request" } }, 404);
    });
    const user = userEvent.setup();
    render(<EmailsManager />);

    await screen.findByRole("option", { name: "Olivia Rhye — olivia@example.com" }, { timeout: 5000 });
    await user.selectOptions(screen.getByLabelText("To"), "contact-1");
    await user.type(screen.getByLabelText("Subject"), "Follow-up");
    await user.type(screen.getByLabelText("Message"), "Thanks for your time.");
    await user.click(screen.getByRole("button", { name: "Save draft" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Email service unavailable");
    await waitFor(() => expect(screen.queryByText("Saved to the outbox as a draft. Sending always requires a manual action.")).not.toBeInTheDocument());
  });

  it("saves owner-managed SMTP settings and verifies connectivity without sending a message", async () => {
    apiFetchMock.mockImplementation(async (path, init = {}) => {
      if (path === "/emails/smtp-settings" && !init.method) {
        return jsonResponse({
          data: {
            configured: false,
            canManage: true,
            secretEncryptionConfigured: true,
            host: "",
            port: 587,
            username: "",
            from: "",
            passwordConfigured: false,
          },
        });
      }
      if (path === "/emails/smtp-settings" && init.method === "PATCH") {
        return jsonResponse({
          data: {
            configured: true,
            canManage: true,
            secretEncryptionConfigured: true,
            host: "smtp.example.com",
            port: 587,
            username: "crm@example.com",
            from: "crm@example.com",
            passwordConfigured: true,
          },
        });
      }
      if (path === "/emails/smtp-settings/test" && init.method === "POST") {
        return jsonResponse({ data: { verified: true, message: "SMTP connection verified. No email was sent." } });
      }
      if (path.startsWith("/emails?")) return jsonResponse({ data: [] });
      if (path.startsWith("/contacts?")) return jsonResponse({ data: [] });
      return jsonResponse({ error: { message: "Unexpected request" } }, 404);
    });
    const user = userEvent.setup();
    render(<EmailsManager />);

    await screen.findByRole("heading", { name: "Workspace SMTP" });
    await user.click(screen.getByRole("button", { name: "Information: Set up workspace SMTP" }));
    expect(screen.getByRole("dialog", { name: "Set up workspace SMTP" })).toHaveTextContent("A successful test checks connectivity only; it does not send an email.");
    expect(screen.getByRole("link", { name: "Create a Google App Password" })).toHaveAttribute("href", "https://myaccount.google.com/apppasswords");
    await user.type(screen.getByLabelText("SMTP host"), "smtp.example.com");
    await user.selectOptions(screen.getByLabelText("SMTP port"), "587");
    await user.type(screen.getByLabelText("Username (optional)"), "crm@example.com");
    await user.type(screen.getByLabelText("Password"), "smtp-secret");
    await user.type(screen.getByLabelText("Sender email address"), "crm@example.com");
    await user.click(screen.getByRole("button", { name: "Save SMTP settings" }));

    await screen.findByText("SMTP settings saved. Drafts remain unsent.");
    expect(apiFetchMock).toHaveBeenCalledWith("/emails/smtp-settings", expect.objectContaining({
      method: "PATCH",
      body: JSON.stringify({
        host: "smtp.example.com",
        port: 587,
        username: "crm@example.com",
        from: "crm@example.com",
        password: "smtp-secret",
      }),
    }));
    expect((screen.getByLabelText("Password") as HTMLInputElement).value).toBe("");

    await user.click(screen.getByRole("button", { name: "Test connection" }));
    expect(await screen.findByText("SMTP connection verified. No email was sent.")).toBeInTheDocument();
    expect(apiFetchMock).toHaveBeenCalledWith("/emails/smtp-settings/test", { method: "POST" });
  });

  it("sends a draft only when its contact has a recorded opt-in", async () => {
    apiFetchMock.mockImplementation(async (path, init = {}) => {
      if (path === "/emails/smtp-settings") {
        return jsonResponse({
          data: { configured: true, canManage: false },
        });
      }
      if (path.startsWith("/emails?")) {
        return jsonResponse({
          data: [{
            id: "email-1",
            contactId: "contact-1",
            contactName: "Olivia Rhye",
            recipientName: "Olivia Rhye",
            recipientEmail: "olivia@example.com",
            recipientHasOptIn: true,
            recipientEmailIsCurrent: true,
            recipientIsActive: true,
            subject: "Follow-up",
            body: "Thanks for your time.",
            deliveryStatus: "not_configured",
            sentAt: null,
            deliveryAttemptCount: 0,
            lastDeliveryAttemptAt: null,
            lastDeliveryError: null,
            createdByName: "Alex Morgan",
            createdAt: "2026-10-29T10:00:00.000Z",
          }],
        });
      }
      if (path === "/emails/email-1/send" && init.method === "POST") {
        return jsonResponse({ data: { deliveryStatus: "sent" } });
      }
      return jsonResponse({ data: [] });
    });
    const user = userEvent.setup();
    render(<EmailsManager />);

    await screen.findByText("Follow-up");
    await user.click(screen.getByRole("button", { name: "Send email" }));

    expect(apiFetchMock).toHaveBeenCalledWith("/emails/email-1/send", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ confirmRetry: false }),
    }));
    expect(await screen.findByText("Email accepted by the SMTP server.")).toBeInTheDocument();
  });
});
