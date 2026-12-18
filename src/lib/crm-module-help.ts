const moduleHelp: Record<string, string> = {
  Overview: 'Review key sales and activity metrics for the selected workspace. Use the module pages to inspect or update the records behind these summaries; visibility follows your role and enabled features.',
  Leads: 'Capture prospects, assign owners, and move leads through qualification. Use the filter dropdown to narrow the list and choose which standard or custom columns are visible. Workspace admins can add text, number, or date fields under Lead statuses & fields. Convert qualified leads using the available workflow; visibility follows workspace and record permissions.',
  Contacts: 'Keep person-level customer details connected to companies, deals, and activities. Contact email can be used for manual messages only after the contact has explicitly opted in. Access follows workspace permissions.',
  Companies: 'Use each company profile to see related contacts, deals, activities, tasks, and billing history. Related lists are paginated, and records remain subject to workspace and owner permissions.',
  Deals: 'Track opportunities by value, owner, expected close date, and pipeline stage. Won and lost reports use the recorded close time, while deal-created totals use the creation date.',
  Contracts: 'Track workspace contracts linked to companies or deals, assign an owner, and set renewal reminders. Status changes follow the contract lifecycle; documents and e-signatures are not stored here.',
  'Sales Targets': 'Set owner, team, or organization targets and compare them with weighted open pipeline. Stage probabilities are workspace estimates; forecasts use open deals expected to close in the selected date range and are not guaranteed revenue.',
  Vendors: 'Maintain supplier details and review related vendor bills. Vendor records and bill information belong to the selected workspace and are available according to your role.',
  'Billing & Invoicing': 'Create quotations and invoices, record payments, and review receipts. Workspace admins configure reusable tax profiles by category, country, rate, and effective dates; select the applicable profiles for each product or invoice item. Verify applicable tax rules because the CRM does not file returns or automatically update statutory rates.',
  Activities: 'Record and filter calls, meetings, notes, emails, and follow-ups linked to leads, contacts, companies, or deals. Use List for the full activity history or Calendar for dated activities by month, week, or day; search and filters apply to both. Select a calendar item to edit it when your role allows. Pin notes to keep them at the top of the list and mention active teammates to send in-app notifications. These are manual CRM records, not synchronized Gmail, WhatsApp, or telephony conversations; Tasks are managed separately.',
  Tasks: 'Organize assigned work with due dates, priorities, projects, checklists, dependencies, and comments. Use Board to manage work by stage or Calendar to plan due dates by month, week, or day; search and project filters apply to both. Tasks without due dates remain available in the calendar’s separate list. Reminder timing is controlled by workspace settings, and tasks are separate from the activity timeline.',
  Automation: 'Use a starter recipe or build a rule with lead, deal, or task-completion triggers and choose whether it creates a task or activity. Configure a per-hour limit and test mode, then review the preview. Runs retain the rule version used, and failures can be retried manually within the attempt limit. Current automation does not send customer messages or support arbitrary visual workflows.',
  Email: 'Configure workspace SMTP and send messages individually to contacts. Sending requires recorded email consent; delivery failures are visible and retries are manual. This is not a bulk marketing tool.',
  Reports: 'Explore workspace data with the available module, category, and date filters, then export visible results to CSV. Date ranges follow the workspace time zone, and report data respects your record permissions.',
  'Audit Logs': 'Review recorded workspace changes and the users who performed them. Audit history is read-only, and access is limited to authorized workspace roles.',
  Settings: 'Manage workspace identity, regional formats, CRM theme, logo, and task reminder preferences. Changes apply to the selected workspace; some options depend on plan entitlements.',
  Team: 'Invite teammates and manage workspace membership and roles. Members only see workspaces and records permitted by their access; platform administration is managed separately.',
  Subscription: 'Review the selected workspace plan, renewal information, and payment history. Available modules and features depend on the plan and the entitlements configured for this workspace.',
  'My Profile': 'Update your personal details and profile photo. Workspace role and permissions are managed by your workspace administrator.',
};

const fallbackHelp = 'This area uses the currently selected workspace. Available records and actions depend on your workspace role and plan.';

export function getCrmModuleHelp(title: string) {
  return hasCrmModuleHelp(title) ? moduleHelp[title] : fallbackHelp;
}

export function hasCrmModuleHelp(title: string) {
  return Object.prototype.hasOwnProperty.call(moduleHelp, title);
}
