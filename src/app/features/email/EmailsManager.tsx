"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { crmApiFetch } from "../../../lib/api-client";
import InfoPopover from "../../components/InfoPopover";
import { useWorkspaceAutoRefresh } from "../../components/WorkspaceAutoRefresh";
import { useWorkspaceFeatureAccess, useWorkspaceModuleAccess } from "../../components/WorkspaceModuleAccess";
import ExportMenu from "../../components/ExportMenu";
import type { ExportDataset } from "../../../lib/data-export";

type ContactOption = { id: string; name: string; email: string; emailOptIn: boolean };
type EmailMessage = {
  id: string;
  contactId: string;
  contactName: string;
  recipientName: string;
  recipientEmail: string;
  recipientHasOptIn: boolean;
  recipientEmailIsCurrent: boolean;
  recipientIsActive: boolean;
  subject: string;
  body: string;
  deliveryStatus: "not_configured" | "queued" | "sent" | "failed";
  demoDelivery?: boolean;
  sentAt: string | null;
  deliveryAttemptCount: number;
  lastDeliveryAttemptAt: string | null;
  lastDeliveryError: string | null;
  createdByName: string;
  createdAt: string;
};
type SmtpSettings = {
  configured: boolean;
  demo?: boolean;
  canManage: boolean;
  secretEncryptionConfigured?: boolean;
  host?: string;
  port?: number;
  username?: string;
  from?: string;
  passwordConfigured?: boolean;
};

function errorMessage(payload: unknown) {
  if (!payload || typeof payload !== "object") return "Something went wrong. Please try again.";
  const error = payload as { error?: { message?: unknown }; message?: unknown };
  const message = error.error?.message ?? error.message;
  return typeof message === "string" ? message : "Something went wrong. Please try again.";
}

function formatDate(value: string) {
  return new Date(value).toLocaleString();
}

export default function EmailsManager() {
  const enabledFeatures = useWorkspaceFeatureAccess();
  const enabledModules = useWorkspaceModuleAccess();
  const [emails, setEmails] = useState<EmailMessage[]>([]);
  const [contacts, setContacts] = useState<ContactOption[]>([]);
  const [selectedContact, setSelectedContact] = useState<ContactOption | null>(null);
  const [contactQuery, setContactQuery] = useState("");
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);
  const [contactPage, setContactPage] = useState(1);
  const [contactTotalPages, setContactTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [contactsLoading, setContactsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [smtpSettings, setSmtpSettings] = useState<SmtpSettings | null>(null);
  const [smtpError, setSmtpError] = useState("");
  const [smtpNotice, setSmtpNotice] = useState("");
  const [smtpSaving, setSmtpSaving] = useState(false);
  const [smtpTesting, setSmtpTesting] = useState(false);
  const [sendingEmailId, setSendingEmailId] = useState("");
  const [refresh, setRefresh] = useState(0);
  useWorkspaceAutoRefresh(setRefresh);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    crmApiFetch("/emails/smtp-settings", { signal: controller.signal })
      .then(async (response) => {
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error(errorMessage(payload));
        if (!payload || typeof payload !== "object" || !("data" in payload) || !payload.data || typeof payload.data !== "object") {
          throw new Error("The CRM API returned invalid SMTP settings.");
        }
        if (!cancelled) setSmtpSettings(payload.data as SmtpSettings);
      })
      .catch((caught: unknown) => {
        if (cancelled || (caught instanceof Error && caught.name === "AbortError")) return;
        setSmtpError(caught instanceof Error ? caught.message : "Could not load SMTP settings.");
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [refresh]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({ page: String(historyPage), pageSize: "25" });
        if (historyQuery.trim()) params.set("q", historyQuery.trim());
        const response = await crmApiFetch(`/emails?${params}`, { signal: controller.signal });
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error(errorMessage(payload));
        if (!payload || typeof payload !== "object" || !("data" in payload) || !Array.isArray(payload.data)) {
          throw new Error("The CRM API returned an invalid email history.");
        }
        if (!cancelled) {
          setEmails(payload.data as EmailMessage[]);
          const meta = "meta" in payload && payload.meta && typeof payload.meta === "object"
            ? payload.meta as { totalPages?: unknown }
            : null;
          setHistoryTotalPages(typeof meta?.totalPages === "number" && meta.totalPages > 0 ? meta.totalPages : 1);
        }
      } catch (caught) {
        if (cancelled || (caught instanceof Error && caught.name === "AbortError")) return;
        setError(caught instanceof Error ? caught.message : "Could not load email history.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, historyQuery ? 220 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [historyPage, historyQuery, refresh]);

  useEffect(() => {
    if (!enabledFeatures?.includes("email.send") || !enabledModules?.includes("contacts")) {
      setContacts([]);
      setSelectedContact(null);
      setContactsLoading(false);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setContactsLoading(true);
      try {
        const params = new URLSearchParams({ page: String(contactPage), pageSize: "25", sortBy: "name", sortOrder: "asc" });
        if (contactQuery.trim()) params.set("q", contactQuery.trim());
        const response = await crmApiFetch(`/contacts?${params}`, { signal: controller.signal });
        const payload: unknown = await response.json();
        if (!response.ok) throw new Error(errorMessage(payload));
        if (!payload || typeof payload !== "object" || !("data" in payload) || !Array.isArray(payload.data)) {
          throw new Error("The CRM API returned an invalid contact list.");
        }
        if (!cancelled) {
          const rows = payload.data as ContactOption[];
          setContacts((current) => contactPage === 1 ? rows : [...current, ...rows]);
          const meta = "meta" in payload && payload.meta && typeof payload.meta === "object"
            ? payload.meta as { totalPages?: unknown }
            : null;
          setContactTotalPages(typeof meta?.totalPages === "number" && meta.totalPages > 0 ? meta.totalPages : 1);
        }
      } catch (caught) {
        if (cancelled || (caught instanceof Error && caught.name === "AbortError")) return;
        setError(caught instanceof Error ? caught.message : "Could not load contacts.");
      } finally {
        if (!cancelled) setContactsLoading(false);
      }
    }, contactQuery ? 220 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [contactPage, contactQuery, enabledFeatures, enabledModules, refresh]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const body = {
      contactId: selectedContact?.id ?? "",
      subject: String(formData.get("subject") ?? "").trim(),
      body: String(formData.get("body") ?? "").trim(),
    };
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await crmApiFetch("/emails", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      form.reset();
      setSelectedContact(null);
      setContactQuery("");
      setContactPage(1);
      setHistoryPage(1);
      setNotice("Saved to the outbox as a draft. Sending always requires a manual action.");
      setRefresh((value) => value + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save this email.");
    } finally {
      setSaving(false);
    }
  }

  async function saveSmtpSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const password = String(formData.get("smtp-password") ?? "");
    const body: Record<string, string | number> = {
      host: String(formData.get("smtp-host") ?? "").trim(),
      port: Number(formData.get("smtp-port")),
      username: String(formData.get("smtp-username") ?? "").trim(),
      from: String(formData.get("smtp-from") ?? "").trim(),
    };
    if (password) body.password = password;
    setSmtpSaving(true);
    setSmtpError("");
    setSmtpNotice("");
    try {
      const response = await crmApiFetch("/emails/smtp-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      if (!payload || typeof payload !== "object" || !("data" in payload) || !payload.data || typeof payload.data !== "object") {
        throw new Error("The CRM API returned invalid SMTP settings.");
      }
      setSmtpSettings(payload.data as SmtpSettings);
      setSmtpNotice("SMTP settings saved. Drafts remain unsent.");
      const passwordInput = form.querySelector<HTMLInputElement>("#smtp-password");
      if (passwordInput) passwordInput.value = "";
    } catch (caught) {
      setSmtpError(caught instanceof Error ? caught.message : "Could not save SMTP settings.");
    } finally {
      setSmtpSaving(false);
    }
  }

  async function testSmtpConnection() {
    setSmtpTesting(true);
    setSmtpError("");
    setSmtpNotice("");
    try {
      const response = await crmApiFetch("/emails/smtp-settings/test", { method: "POST" });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      const message = payload && typeof payload === "object" && "data" in payload &&
        payload.data && typeof payload.data === "object" && "message" in payload.data &&
        typeof payload.data.message === "string"
        ? payload.data.message
        : "SMTP connection verified. No email was sent.";
      setSmtpNotice(message);
    } catch (caught) {
      setSmtpError(caught instanceof Error ? caught.message : "Could not verify the SMTP connection.");
    } finally {
      setSmtpTesting(false);
    }
  }

  async function sendEmail(email: EmailMessage) {
    const retry = email.deliveryStatus === "failed" || email.deliveryStatus === "queued";
    if (retry && !smtpSettings?.demo && !window.confirm("The previous attempt may already have reached the contact. Retry only after checking with the recipient or SMTP provider. Continue?")) return;
    setSendingEmailId(email.id);
    setSmtpError("");
    setSmtpNotice("");
    try {
      const response = await crmApiFetch(`/emails/${email.id}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmRetry: retry }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      const demo = smtpSettings?.demo || (payload as { demo?: boolean } | null)?.demo;
      setSmtpNotice(demo ? "Demo send recorded. No email was delivered." : retry ? "Manual retry accepted by the SMTP server." : "Email accepted by the SMTP server.");
      setRefresh((value) => value + 1);
    } catch (caught) {
      setSmtpError(caught instanceof Error ? caught.message : "Could not send this email.");
    } finally {
      setSendingEmailId("");
    }
  }

  const contactOptions = selectedContact && !contacts.some((contact) => contact.id === selectedContact.id)
    ? [selectedContact, ...contacts]
    : contacts;

  async function emailExportDataset(): Promise<ExportDataset> {
    const rows: EmailMessage[] = [];
    let totalPages = 1;
    for (let page = 1; page <= totalPages; page += 1) {
      const params = new URLSearchParams({ page: String(page), pageSize: "100" });
      if (historyQuery.trim()) params.set("q", historyQuery.trim());
      const response = await crmApiFetch(`/emails?${params.toString()}`);
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(errorMessage(payload));
      if (!payload || typeof payload !== "object" || !("data" in payload) || !Array.isArray(payload.data)) {
        throw new Error("The CRM API returned invalid email history.");
      }
      rows.push(...payload.data as EmailMessage[]);
      const meta = "meta" in payload && payload.meta && typeof payload.meta === "object"
        ? payload.meta as { totalPages?: unknown }
        : null;
      totalPages = Math.max(1, Number(meta?.totalPages) || 1);
    }
    return {
      fileName: `leadpilot-email-history-${new Date().toISOString().slice(0, 10)}`,
      title: "Email delivery history",
      headers: ["Contact", "Recipient email", "Subject", "Delivery status", "Sent at", "Delivery attempts", "Last attempt at", "Created by", "Created at"],
      rows: rows.map((email) => [email.contactName, email.recipientEmail, email.subject, email.deliveryStatus, email.sentAt, email.deliveryAttemptCount, email.lastDeliveryAttemptAt, email.createdByName, email.createdAt]),
    };
  }

  return (
    <section className="email-feature">
      <div className="leads-page-heading">
        <div>
          <p className="date-label">WORKSPACE / EMAIL</p>
          <h1>Email</h1>
          <p className="welcome-copy">{smtpSettings?.demo ? "Manage drafts and preview the sending workflow." : "Configure workspace email delivery and manage contact drafts."}</p>
        </div>
        {enabledModules?.includes("email") && <ExportMenu dataset={emailExportDataset} disabled={loading || emails.length === 0} />}
      </div>

      <div className="email-provider-notice" role="note">
        <strong>{smtpSettings?.demo ? "Demo email" : smtpSettings?.configured ? "Manual email delivery is available" : "Email delivery is disabled"}</strong>
        <span>{smtpSettings?.demo ? "Simulated sends stay in this browser. No messages are delivered." : "Only contacts with a recorded opt-in can receive a message. There are no bulk sends or automatic retries."}</span>
      </div>
      {smtpSettings?.demo && smtpNotice && <div className="email-smtp-success" role="status">{smtpNotice}</div>}
      {smtpSettings?.demo && smtpError && <div className="email-smtp-error" role="alert">{smtpError}</div>}
      {smtpSettings?.canManage && !smtpSettings.demo && <form className="panel email-compose email-smtp-settings" onSubmit={(event) => void saveSmtpSettings(event)}>
        <div className="automation-form-heading">
          <div><h2>Workspace SMTP</h2><p>Configure the workspace provider. Credentials are encrypted and never returned to the browser.</p></div>
          <InfoPopover title="Set up workspace SMTP" className="email-smtp-info" interactive>
            <span className="email-smtp-help-intro">Use an email account approved for your workspace. Never enter your normal Google password here.</span>
            <span className="email-smtp-help-steps">
              <span className="email-smtp-help-step"><b>1</b><span>For Gmail, turn on 2-Step Verification, then create an App Password for this CRM.</span></span>
              <span className="email-smtp-help-step"><b>2</b><span>Enter <strong>smtp.gmail.com</strong>, port <strong>587 — STARTTLS</strong>, your full Gmail address as username and sender, and the App Password without spaces.</span></span>
              <span className="email-smtp-help-step"><b>3</b><span>Save settings, then select <strong>Test connection</strong>. A successful test checks connectivity only; it does not send an email.</span></span>
            </span>
            <a className="email-smtp-help-link" href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">Create a Google App Password <span aria-hidden="true">↗</span></a>
            <span className="email-smtp-help-note">If App Passwords are unavailable, a work/school admin or Advanced Protection may block them. Other providers require their own SMTP host and settings. Only workspace Owners/Admins manage credentials; employees can send manually to opted-in contacts. Password storage also requires STORAGE_SECRET_ENCRYPTION_KEY on the API server.</span>
          </InfoPopover>
        </div>
        {!smtpSettings.secretEncryptionConfigured && <div className="email-smtp-warning" role="alert">SMTP password storage is unavailable. Configure STORAGE_SECRET_ENCRYPTION_KEY on the API server before entering or changing SMTP passwords.</div>}
        <div className="email-compose-fields email-smtp-fields">
          <label htmlFor="smtp-host">SMTP host</label>
          <input id="smtp-host" name="smtp-host" required maxLength={253} pattern="(?=.{1,253}$)([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)(\.([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?))*" defaultValue={smtpSettings.host ?? ""} placeholder="smtp.example.com" />
          <label htmlFor="smtp-port">SMTP port</label>
          <select id="smtp-port" name="smtp-port" defaultValue={smtpSettings.port ?? 587}>
            {[25, 465, 587, 2525].map((port) => <option key={port} value={port}>{port}{port === 465 ? " — implicit TLS" : " — STARTTLS"}</option>)}
          </select>
          <label htmlFor="smtp-username">Username <span>(optional)</span></label>
          <input id="smtp-username" name="smtp-username" maxLength={254} autoComplete="username" defaultValue={smtpSettings.username ?? ""} placeholder="SMTP account username" />
          <label htmlFor="smtp-password">Password</label>
          <input id="smtp-password" name="smtp-password" type="password" maxLength={1024} autoComplete="new-password" disabled={!smtpSettings.secretEncryptionConfigured} placeholder={smtpSettings.passwordConfigured ? "Leave blank to keep saved password" : "SMTP account password"} />
          <small>Leave username blank to clear saved credentials. A public DNS hostname is required for connection tests.</small>
          <label htmlFor="smtp-from">Sender email address</label>
          <input id="smtp-from" name="smtp-from" type="email" required maxLength={254} defaultValue={smtpSettings.from ?? ""} placeholder="crm@example.com" />
        </div>
        {smtpError && <div className="email-smtp-error" role="alert">{smtpError}</div>}
        {smtpNotice && <div className="email-smtp-success" role="status">{smtpNotice}</div>}
        <div className="email-compose-footer">
          <span>{smtpSettings.configured ? "Saved configuration" : "SMTP is not configured"} · owner/admin only</span>
          <div className="email-smtp-actions">
            <button className="button button-secondary" type="button" onClick={() => void testSmtpConnection()} disabled={!smtpSettings.configured || smtpTesting || smtpSaving}>
              {smtpTesting ? "Testing…" : "Test connection"}
            </button>
            <button className="button button-primary" type="submit" disabled={smtpSaving || smtpTesting}>
              {smtpSaving ? "Saving…" : "Save SMTP settings"}
            </button>
          </div>
        </div>
      </form>}
      {smtpError && !smtpSettings?.canManage && <div className="leads-error" role="alert">{smtpError}</div>}
      {smtpNotice && !smtpSettings?.canManage && <div className="module-notice" role="status"><span>{smtpNotice}</span></div>}
      {notice && <div className="module-notice" role="status"><span>{notice}</span><button type="button" aria-label="Dismiss message" onClick={() => setNotice("")}>×</button></div>}
      {error && <div className="leads-error" role="alert"><span>{error}</span>{error.toLowerCase().includes("authenticated") || error.toLowerCase().includes("token") ? <Link href="/sign-in">Sign in</Link> : <button type="button" onClick={() => setRefresh((value) => value + 1)}>Retry</button>}</div>}

      {enabledFeatures?.includes("email.send") && enabledModules?.includes("contacts") && <form className="panel email-compose" onSubmit={(event) => void submit(event)}>
        <div className="automation-form-heading">
          <div><h2>Save an email draft</h2><p>Choose an active contact and save a plain-text message to the outbox.</p></div>
        </div>
        <div className="email-compose-fields">
          <label htmlFor="email-contact-search">Find contact</label>
          <input
            id="email-contact-search"
            value={contactQuery}
            onChange={(event) => { setContactQuery(event.target.value); setContactPage(1); }}
            maxLength={120}
            placeholder="Search contacts by name, company, or email"
          />
          <label htmlFor="email-contact">To</label>
          <select
            id="email-contact"
            value={selectedContact?.id ?? ""}
            onChange={(event) => setSelectedContact(contacts.find((contact) => contact.id === event.target.value) ?? null)}
            required
          >
            <option value="">{contactsLoading ? "Loading contacts…" : "Choose a contact"}</option>
            {contactOptions.map((contact) => (
              <option key={contact.id} value={contact.id}>{contact.name} — {contact.email}</option>
            ))}
          </select>
          {selectedContact && !selectedContact.emailOptIn && <small className="email-consent-inline-warning">No recorded opt-in. You can save a draft, but it cannot be sent.</small>}
          {contactPage < contactTotalPages && <button className="email-load-more" type="button" disabled={contactsLoading} onClick={() => setContactPage((value) => value + 1)}>{contactsLoading ? "Loading…" : "Load more contacts"}</button>}
          {!contactsLoading && contactOptions.length === 0 && <small>No contacts match. Add a contact first.</small>}
          <label htmlFor="email-subject">Subject</label>
          <input id="email-subject" name="subject" required maxLength={255} placeholder="A quick follow-up" />
          <label htmlFor="email-body">Message</label>
          <textarea id="email-body" name="body" required maxLength={20_000} rows={6} placeholder="Write your message…" />
        </div>
        <div className="email-compose-footer">
          <span>Drafts are never sent automatically. Send only to contacts with recorded opt-in.</span>
          <button className="button button-primary" type="submit" disabled={saving || contactsLoading || !contacts.length || !selectedContact}>
            {saving ? "Saving…" : "Save draft"}
          </button>
        </div>
      </form>}

      <section className="panel email-outbox" aria-label="Email outbox">
        <header className="automation-list-heading">
          <div><h2>Outbox</h2><p>{loading ? "Loading messages…" : `${emails.length} messages on page ${historyPage}`}</p></div>
          <span className="automation-secure-label">Organization scoped</span>
        </header>
        <label className="module-search email-history-search">
          <span aria-hidden="true">⌕</span>
          <input value={historyQuery} onChange={(event) => { setHistoryQuery(event.target.value); setHistoryPage(1); }} maxLength={120} placeholder="Search subject or recipient…" aria-label="Search email history" />
          {historyQuery && <button type="button" onClick={() => { setHistoryQuery(""); setHistoryPage(1); }} aria-label="Clear email search">×</button>}
        </label>
        {loading ? (
          <div className="automation-empty" role="status">Loading email history…</div>
        ) : emails.length === 0 ? (
          <div className="automation-empty"><span aria-hidden="true">✉</span><strong>No saved emails yet</strong><p>Compose a message to add it to this organization’s outbox.</p></div>
        ) : (
          <div className="email-outbox-list">
            {emails.map((email) => (
              <article className="email-outbox-item" key={email.id}>
                <div className="email-outbox-item-heading">
                  <div><h3>{email.subject}</h3><p>To {email.recipientName} &lt;{email.recipientEmail}&gt;</p></div>
                  <span className={`email-delivery-status status-${email.deliveryStatus}`}>
                    {email.deliveryStatus === "sent" ? (email.demoDelivery || smtpSettings?.demo ? "Demo sent" : "Sent") : email.deliveryStatus === "failed" ? "Delivery failed" : email.deliveryStatus === "queued" ? "Sending / status uncertain" : "Draft"}
                  </span>
                </div>
                <pre>{email.body}</pre>
                {!email.recipientHasOptIn && <p className="email-delivery-note">Cannot send: record the contact’s explicit opt-in in Contacts.</p>}
                {email.recipientHasOptIn && !email.recipientEmailIsCurrent && <p className="email-delivery-note">Cannot send: the contact’s email address changed. Save a new draft for the current address.</p>}
                {!email.recipientIsActive && <p className="email-delivery-note">Cannot send: this contact is archived.</p>}
                {email.lastDeliveryError && <p className="email-delivery-error">{email.lastDeliveryError}</p>}
                {enabledFeatures?.includes("email.send") && (smtpSettings?.configured || smtpSettings?.demo) && email.recipientHasOptIn &&
                  email.recipientEmailIsCurrent && email.recipientIsActive && email.deliveryStatus !== "sent" && (
                    <button className="email-send-button" type="button" disabled={sendingEmailId === email.id || email.deliveryStatus === "queued" && Date.now() - new Date(email.lastDeliveryAttemptAt ?? 0).getTime() < 5 * 60 * 1000}
                      onClick={() => void sendEmail(email)}>
                      {sendingEmailId === email.id ? "Sending…" : smtpSettings?.demo ? "Simulate send" : email.deliveryStatus === "failed" || email.deliveryStatus === "queued" ? "Retry manually" : "Send email"}
                    </button>
                  )}
                <small>{email.deliveryStatus === "sent" && email.sentAt ? `${email.demoDelivery || smtpSettings?.demo ? "Simulated" : "Sent"} ${formatDate(email.sentAt)} · ` : ""}Saved by {email.createdByName} · {formatDate(email.createdAt)}</small>
              </article>
            ))}
          </div>
        )}
        {!loading && historyTotalPages > 1 && <div className="email-pagination"><button type="button" disabled={historyPage <= 1} onClick={() => setHistoryPage((value) => value - 1)}>Previous</button><span>Page {historyPage} of {historyTotalPages}</span><button type="button" disabled={historyPage >= historyTotalPages} onClick={() => setHistoryPage((value) => value + 1)}>Next</button></div>}
      </section>
    </section>
  );
}
