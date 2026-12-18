// Frontend-only workspace data adapter. Requests are handled in this file and
// saved in browser storage; this module intentionally makes no network calls.

const DAY_MS = 24 * 60 * 60 * 1000;

// Demo login credentials (matching the original repo)
const DEMO_CREDENTIALS = {
  admin: { email: 'admin@acme.com', password: 'admin123' },
  employee: { email: 'employee@acme.com', password: 'employee123' },
};

// Simulated authenticated users - using real demo data from the original CRM repo
// Avatar images using UI Avatars service for initials-based avatars
const ADMIN_AVATAR = '/brand-mark.png';
const EMPLOYEE_AVATAR = '/brand-mark.png';

const MOCK_USERS = {
  admin: {
    id: 'user-admin',
    name: 'Admin User',
    email: 'admin@acme.com',
    avatar: ADMIN_AVATAR,
    role: 'admin',
  },
  employee: {
    id: 'user-employee',
    name: 'Employee User',
    email: 'employee@acme.com',
    avatar: EMPLOYEE_AVATAR,
    role: 'member',
  },
};

// Mock organization/workspace - using Studio North from seed.ts
const MOCK_ORGANIZATION = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Studio North',
  domain: 'studio-north',
  plan: 'growth',
  settings: {
    theme: 'system',
    currency: 'USD',
    timezone: 'America/New_York',
    dateFormat: 'MM/DD/YYYY',
  },
};

// Mock members - real demo data from demo-data.controller.ts
const MOCK_MEMBERS = [
  { id: 'user-admin', name: 'Admin User', email: 'admin@acme.com', role: 'admin', avatar: ADMIN_AVATAR, status: 'active', lastActiveAt: new Date().toISOString() },
  { id: 'user-employee', name: 'Employee User', email: 'employee@acme.com', role: 'member', avatar: EMPLOYEE_AVATAR, status: 'active', lastActiveAt: new Date(Date.now() - 3600000).toISOString() },
  { id: 'member-jordan', name: 'Jordan Lee', email: 'jordan.lee@example.com', role: 'member', avatar: '/brand-mark.png', status: 'active', lastActiveAt: new Date(Date.now() - 7200000).toISOString() },
];
const WORKSPACE_MODULES = [
  'leads', 'contacts', 'companies', 'vendors', 'billing-invoicing', 'deals',
  'contracts', 'sales-targets', 'activities', 'tasks', 'team', 'automation',
  'email', 'reports', 'audit-logs', 'settings', 'subscription',
];
const EMPLOYEE_MODULES = ['leads', 'contacts', 'companies', 'deals', 'activities', 'tasks', 'reports'];

const MOCK_VENDORS = [
  { id: 'vendor-northstar-cloud', name: 'Northstar Cloud Services', category: 'Software', contactPerson: 'Maya Chen', email: 'maya@northstar.example', phone: '+1 415 555 0142', address: '240 Market Street, San Francisco, CA', status: 'ACTIVE', rating: 4.8, reviewCount: 24, purchaseCount: 12, createdAt: new Date(Date.now() - DAY_MS * 240).toISOString(), updatedAt: new Date(Date.now() - DAY_MS * 8).toISOString() },
  { id: 'vendor-forma-creative', name: 'Forma Creative Studio', category: 'Marketing', contactPerson: 'Jordan Lee', email: 'jordan@forma.example', phone: '+1 212 555 0176', address: '81 Spring Street, New York, NY', status: 'ACTIVE', rating: 4.6, reviewCount: 17, purchaseCount: 8, createdAt: new Date(Date.now() - DAY_MS * 190).toISOString(), updatedAt: new Date(Date.now() - DAY_MS * 14).toISOString() },
  { id: 'vendor-meridian-office', name: 'Meridian Office Supply', category: 'Supplies', contactPerson: 'Riley Jones', email: 'riley@meridian.example', phone: '+1 512 555 0123', address: '510 Congress Avenue, Austin, TX', status: 'ACTIVE', rating: 4.3, reviewCount: 11, purchaseCount: 16, createdAt: new Date(Date.now() - DAY_MS * 150).toISOString(), updatedAt: new Date(Date.now() - DAY_MS * 4).toISOString() },
  { id: 'vendor-greenway-logistics', name: 'Greenway Logistics Co.', category: 'Logistics', contactPerson: 'Alex Morgan', email: 'alex@greenway.example', phone: '+1 206 555 0191', address: '950 Elliott Avenue, Seattle, WA', status: 'PENDING', rating: 4.1, reviewCount: 6, purchaseCount: 3, createdAt: new Date(Date.now() - DAY_MS * 72).toISOString(), updatedAt: new Date(Date.now() - DAY_MS * 3).toISOString() },
  { id: 'vendor-kinfield-advisory', name: 'Kinfield Business Advisory', category: 'Professional Services', contactPerson: 'Demi Wilkinson', email: 'demi@kinfield.example', phone: '+1 617 555 0188', address: '18 State Street, Boston, MA', status: 'ON_HOLD', rating: 3.9, reviewCount: 9, purchaseCount: 5, createdAt: new Date(Date.now() - DAY_MS * 125).toISOString(), updatedAt: new Date(Date.now() - DAY_MS * 21).toISOString() },
  { id: 'vendor-brightpath-security', name: 'BrightPath Security', category: 'Services', contactPerson: 'Taylor Kim', email: 'taylor@brightpath.example', phone: '+1 303 555 0164', address: '1640 Market Street, Denver, CO', status: 'PENDING', rating: 4.5, reviewCount: 8, purchaseCount: 2, createdAt: new Date(Date.now() - DAY_MS * 46).toISOString(), updatedAt: new Date(Date.now() - DAY_MS).toISOString() },
];

// Mock leads - real demo data from demo-data.controller.ts (16 leads)
const MOCK_LEADS = [
  { id: 'lead-01', name: 'Taylor Kim', company: 'Northstar Labs', email: 'prospect-01@example.invalid', phone: '+1 415 555 1200', status: 'qualified', value: 24000, source: 'website', owner: 'Admin User', state: 'California', city: 'San Francisco', address: '100 Market Street', staffCount: 12, productRequirement: 'Sales pipeline and team reporting', demoType: 'Online walkthrough', followUpAt: new Date(Date.now() + 86400000 * 1).toISOString(), createdAt: new Date(Date.now() - 86400000 * 5).toISOString() },
  { id: 'lead-02', name: 'Casey Patel', company: 'Forma Studio', email: 'prospect-02@example.invalid', phone: '+1 415 555 1201', status: 'contacted', value: 18500, source: 'referral', owner: 'Admin User', state: 'New York', city: 'New York', address: '101 Market Street', staffCount: 28, productRequirement: 'Lead tracking with automated follow-up', demoType: 'Product demo', followUpAt: new Date(Date.now() + 86400000 * 2).toISOString(), createdAt: new Date(Date.now() - 86400000 * 12).toISOString() },
  { id: 'lead-03', name: 'Morgan Ellis', company: 'Greenway Co.', email: 'prospect-03@example.invalid', phone: '+1 415 555 1202', status: 'new', value: 12800, source: 'linkedin', owner: 'Admin User', state: 'Texas', city: 'Austin', address: '102 Market Street', staffCount: 45, productRequirement: 'Customer database and analytics', demoType: 'Online walkthrough', followUpAt: new Date(Date.now() + 86400000 * 3).toISOString(), createdAt: new Date(Date.now() - 86400000 * 20).toISOString() },
  { id: 'lead-04', name: 'Jamie Chen', company: 'Kinfield Group', email: 'prospect-04@example.invalid', phone: '+1 415 555 1203', status: 'contacted', value: 9200, source: 'website', owner: 'Admin User', state: 'Washington', city: 'Seattle', address: '103 Market Street', staffCount: 80, productRequirement: 'Workspace onboarding and integrations', demoType: 'Product demo', followUpAt: new Date(Date.now() + 86400000 * 4).toISOString(), createdAt: new Date(Date.now() - 86400000 * 30).toISOString() },
  { id: 'lead-05', name: 'Avery Brooks', company: 'Atlas Works', email: 'prospect-05@example.invalid', phone: '+1 415 555 1204', status: 'qualified', value: 14600, source: 'referral', owner: 'Admin User', state: 'California', city: 'San Francisco', address: '104 Market Street', staffCount: 16, productRequirement: 'Sales pipeline and team reporting', demoType: 'Online walkthrough', followUpAt: new Date(Date.now() + 86400000 * 5).toISOString(), createdAt: new Date(Date.now() - 86400000 * 40).toISOString() },
  { id: 'lead-06', name: 'Drew Wallace', company: 'Juniper Market', email: 'prospect-06@example.invalid', phone: '+1 415 555 1205', status: 'new', value: 22100, source: 'linkedin', owner: 'Admin User', state: 'New York', city: 'New York', address: '105 Market Street', staffCount: 34, productRequirement: 'Lead tracking with automated follow-up', demoType: 'Product demo', followUpAt: new Date(Date.now() + 86400000 * 6).toISOString(), createdAt: new Date(Date.now() - 86400000 * 50).toISOString() },
  { id: 'lead-07', name: 'Robin Shah', company: 'Northstar Labs', email: 'prospect-07@example.invalid', phone: '+1 415 555 1206', status: 'disqualified', value: 0, source: 'other', owner: 'Admin User', state: 'Texas', city: 'Austin', address: '106 Market Street', staffCount: 60, productRequirement: 'Customer database and analytics', demoType: 'Online walkthrough', followUpAt: new Date(Date.now() + 86400000 * 7).toISOString(), createdAt: new Date(Date.now() - 86400000 * 60).toISOString() },
  { id: 'lead-08', name: 'Cameron Diaz', company: 'Forma Studio', email: 'prospect-08@example.invalid', phone: '+1 415 555 1207', status: 'new', value: 0, source: 'website', owner: 'Admin User', state: 'Washington', city: 'Seattle', address: '107 Market Street', staffCount: 105, productRequirement: 'Workspace onboarding and integrations', demoType: 'Product demo', followUpAt: new Date(Date.now() + 86400000 * 8).toISOString(), createdAt: new Date(Date.now() - 86400000 * 70).toISOString() },
  { id: 'lead-09', name: 'Aria Bennett', company: 'Meridian Health', email: 'prospect-09@example.invalid', phone: '+1 415 555 1208', status: 'contacted', value: 0, source: 'referral', owner: 'Admin User', state: 'California', city: 'San Francisco', address: '108 Market Street', staffCount: 12, productRequirement: 'Sales pipeline and team reporting', demoType: 'Online walkthrough', followUpAt: new Date(Date.now() + 86400000 * 9).toISOString(), createdAt: new Date(Date.now() - 86400000 * 80).toISOString() },
  { id: 'lead-10', name: 'Dev Malhotra', company: 'Cloudline Systems', email: 'prospect-10@example.invalid', phone: '+1 415 555 1209', status: 'qualified', value: 0, source: 'linkedin', owner: 'Admin User', state: 'New York', city: 'New York', address: '109 Market Street', staffCount: 28, productRequirement: 'Lead tracking with automated follow-up', demoType: 'Product demo', followUpAt: new Date(Date.now() + 86400000 * 10).toISOString(), createdAt: new Date(Date.now() - 86400000 * 90).toISOString() },
  { id: 'lead-11', name: 'Noah Williams', company: 'Brightpath Learning', email: 'prospect-11@example.invalid', phone: '+1 415 555 1210', status: 'new', value: 0, source: 'website', owner: 'Admin User', state: 'Texas', city: 'Austin', address: '110 Market Street', staffCount: 45, productRequirement: 'Customer database and analytics', demoType: 'Online walkthrough', followUpAt: new Date(Date.now() + 86400000 * 11).toISOString(), createdAt: new Date(Date.now() - 86400000 * 100).toISOString() },
  { id: 'lead-12', name: 'Mira Kapoor', company: 'Evergreen Retail', email: 'prospect-12@example.invalid', phone: '+1 415 555 1211', status: 'contacted', value: 0, source: 'other', owner: 'Admin User', state: 'Washington', city: 'Seattle', address: '111 Market Street', staffCount: 80, productRequirement: 'Workspace onboarding and integrations', demoType: 'Product demo', followUpAt: new Date(Date.now() + 86400000 * 12).toISOString(), createdAt: new Date(Date.now() - 86400000 * 110).toISOString() },
  { id: 'lead-13', name: 'Ethan Brooks', company: 'Summit Logistics', email: 'prospect-13@example.invalid', phone: '+1 415 555 1212', status: 'qualified', value: 0, source: 'referral', owner: 'Admin User', state: 'California', city: 'San Francisco', address: '112 Market Street', staffCount: 16, productRequirement: 'Sales pipeline and team reporting', demoType: 'Online walkthrough', followUpAt: new Date(Date.now() + 86400000 * 13).toISOString(), createdAt: new Date(Date.now() - 86400000 * 120).toISOString() },
  { id: 'lead-14', name: 'Zara Iyer', company: 'Nova Financial', email: 'prospect-14@example.invalid', phone: '+1 415 555 1213', status: 'new', value: 0, source: 'linkedin', owner: 'Admin User', state: 'New York', city: 'New York', address: '113 Market Street', staffCount: 34, productRequirement: 'Lead tracking with automated follow-up', demoType: 'Product demo', followUpAt: new Date(Date.now() + 86400000 * 14).toISOString(), createdAt: new Date(Date.now() - 86400000 * 130).toISOString() },
  { id: 'lead-15', name: 'Leo Martin', company: 'Cedar & Stone', email: 'prospect-15@example.invalid', phone: '+1 415 555 1214', status: 'disqualified', value: 0, source: 'website', owner: 'Admin User', state: 'Texas', city: 'Austin', address: '114 Market Street', staffCount: 60, productRequirement: 'Customer database and analytics', demoType: 'Online walkthrough', followUpAt: new Date(Date.now() + 86400000 * 15).toISOString(), createdAt: new Date(Date.now() - 86400000 * 140).toISOString() },
  { id: 'lead-16', name: 'Anaya Shah', company: 'Bluepeak Energy', email: 'prospect-16@example.invalid', phone: '+1 415 555 1215', status: 'contacted', value: 0, source: 'other', owner: 'Admin User', state: 'Washington', city: 'Seattle', address: '115 Market Street', staffCount: 105, productRequirement: 'Workspace onboarding and integrations', demoType: 'Product demo', followUpAt: new Date(Date.now() + 86400000 * 16).toISOString(), createdAt: new Date(Date.now() - 86400000 * 150).toISOString() },
];

// Mock contacts - real demo data from demo-data.controller.ts (8 contacts)
const MOCK_CONTACTS = [
  { id: 'contact-01', name: 'Olivia Rhye', email: 'olivia@northstar.example', phone: '+1 415 555 0134', company: 'Northstar Labs', jobTitle: 'VP of Operations', status: 'active', owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 10).toISOString() },
  { id: 'contact-02', name: 'Phoenix Baker', email: 'phoenix@forma.example', phone: '+1 415 555 0182', company: 'Forma Studio', jobTitle: 'Founder', status: 'active', owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 15).toISOString() },
  { id: 'contact-03', name: 'Lana Steiner', email: 'lana@greenway.example', phone: '+1 415 555 0117', company: 'Greenway Co.', jobTitle: 'Partnerships Lead', status: 'active', owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 20).toISOString() },
  { id: 'contact-04', name: 'Demi Wilkinson', email: 'demi@kinfield.example', phone: '+1 415 555 0164', company: 'Kinfield Group', jobTitle: 'Director of Sales', status: 'active', owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 25).toISOString() },
  { id: 'contact-05', name: 'Alex Morgan', email: 'alex@atlas.example', phone: '+1 415 555 0176', company: 'Atlas Works', jobTitle: 'Managing Partner', status: 'active', owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 30).toISOString() },
  { id: 'contact-06', name: 'Riley Jones', email: 'riley@juniper.example', phone: '+1 415 555 0195', company: 'Juniper Market', jobTitle: 'Head of Growth', status: 'active', owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 35).toISOString() },
  { id: 'contact-07', name: 'Jordan Lee', email: 'jordan@northstar.example', phone: '+1 415 555 0128', company: 'Northstar Labs', jobTitle: 'Finance Director', status: 'active', owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 40).toISOString() },
  { id: 'contact-08', name: 'Sam Rivera', email: 'sam@forma.example', phone: '+1 415 555 0149', company: 'Forma Studio', jobTitle: 'Operations Manager', status: 'active', owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 45).toISOString() },
];

// Mock companies - real demo data from demo-data.controller.ts (6 companies)
const MOCK_COMPANIES = [
  { id: 'company-01', name: 'Northstar Labs', industry: 'Technology', website: 'https://northstar.example', phone: '+1 415 555 0134', address: 'San Francisco, CA', status: 'customer', owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 60).toISOString() },
  { id: 'company-02', name: 'Forma Studio', industry: 'Design', website: 'https://forma.example', phone: '+1 415 555 0182', address: 'New York, NY', status: 'lead', owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 90).toISOString() },
  { id: 'company-03', name: 'Greenway Co.', industry: 'Sustainability', website: 'https://greenway.example', phone: '+1 415 555 0117', address: 'Austin, TX', status: 'prospect', owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 120).toISOString() },
  { id: 'company-04', name: 'Kinfield Group', industry: 'Healthcare', website: 'https://kinfield.example', phone: '+1 415 555 0164', address: 'Seattle, WA', status: 'customer', owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 150).toISOString() },
  { id: 'company-05', name: 'Atlas Works', industry: 'Professional Services', website: 'https://atlas.example', phone: '+1 415 555 0176', address: 'San Francisco, CA', status: 'lead', owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 180).toISOString() },
  { id: 'company-06', name: 'Juniper Market', industry: 'Retail', website: 'https://juniper.example', phone: '+1 415 555 0195', address: 'New York, NY', status: 'prospect', owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 210).toISOString() },
];

// Mock deals - real demo data from demo-data.controller.ts (6 deals)
const MOCK_DEALS = [
  { id: 'deal-01', name: 'Enterprise workspace', company: 'Northstar Labs', contact: 'Olivia Rhye', value: 24000, stage: 'Proposal', probability: 75, expectedCloseDate: new Date(Date.now() + 86400000 * 12).toISOString(), owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 30).toISOString() },
  { id: 'deal-02', name: 'Annual platform plan', company: 'Forma Studio', contact: 'Phoenix Baker', value: 18500, stage: 'Qualified', probability: 60, expectedCloseDate: new Date(Date.now() + 86400000 * 20).toISOString(), owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 20).toISOString() },
  { id: 'deal-03', name: 'Team rollout', company: 'Greenway Co.', contact: 'Lana Steiner', value: 12800, stage: 'Discovery', probability: 40, expectedCloseDate: new Date(Date.now() + 86400000 * 30).toISOString(), owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 10).toISOString() },
  { id: 'deal-04', name: 'CRM migration', company: 'Kinfield Group', contact: 'Demi Wilkinson', value: 9200, stage: 'Proposal', probability: 50, expectedCloseDate: new Date(Date.now() + 86400000 * 40).toISOString(), owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 15).toISOString() },
  { id: 'deal-05', name: 'Customer success package', company: 'Atlas Works', contact: 'Alex Morgan', value: 14600, stage: 'Qualified', probability: 55, expectedCloseDate: new Date(Date.now() + 86400000 * 55).toISOString(), owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 25).toISOString() },
  { id: 'deal-06', name: 'Retail expansion', company: 'Juniper Market', contact: 'Riley Jones', value: 22100, stage: 'Won', probability: 100, expectedCloseDate: new Date(Date.now() + 86400000 * 65).toISOString(), owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 5).toISOString() },
];

// Mock activities - real demo data from demo-data.controller.ts (8 activities)
const MOCK_ACTIVITIES = [
  { id: 'activity-01', title: 'Discovery call with Northstar', type: 'call', dueAt: new Date(Date.now() + 86400000 * 1).toISOString(), status: 'open', owner: 'Admin User', relatedTo: 'Enterprise workspace', relatedType: 'deal', priority: 'HIGH' },
  { id: 'activity-02', title: 'Prepare workspace proposal', type: 'task', dueAt: new Date(Date.now() + 86400000 * 2).toISOString(), status: 'in_progress', owner: 'Admin User', relatedTo: 'Enterprise workspace', relatedType: 'deal', priority: 'NORMAL' },
  { id: 'activity-03', title: 'Product walkthrough', type: 'meeting', dueAt: new Date(Date.now() + 86400000 * 3).toISOString(), status: 'open', owner: 'Admin User', relatedTo: 'Forma Studio', relatedType: 'company', priority: 'HIGH' },
  { id: 'activity-04', title: 'Send implementation overview', type: 'email', dueAt: new Date(Date.now() + 86400000 * 4).toISOString(), status: 'open', owner: 'Admin User', relatedTo: 'Lana Steiner', relatedType: 'contact', priority: 'NORMAL' },
  { id: 'activity-05', title: 'Confirm decision makers', type: 'task', dueAt: new Date(Date.now() + 86400000 * 5).toISOString(), status: 'open', owner: 'Admin User', relatedTo: 'Avery Brooks', relatedType: 'lead', priority: 'LOW' },
  { id: 'activity-06', title: 'Budget confirmed', type: 'note', dueAt: new Date(Date.now() - 86400000 * 2).toISOString(), status: 'completed', owner: 'Admin User', relatedTo: 'Taylor Kim', relatedType: 'lead', priority: 'NORMAL' },
  { id: 'activity-07', title: 'Quarterly account check-in', type: 'call', dueAt: new Date(Date.now() + 86400000 * 7).toISOString(), status: 'open', owner: 'Admin User', relatedTo: 'Greenway Co.', relatedType: 'company', priority: 'NORMAL' },
  { id: 'activity-08', title: 'Share renewal options', type: 'task', dueAt: new Date(Date.now() + 86400000 * 8).toISOString(), status: 'open', owner: 'Admin User', relatedTo: 'Annual platform plan', relatedType: 'deal', priority: 'HIGH' },
];

// Mock tasks - from activities that are TASK type
const MOCK_TASKS = [
  { id: 'task-01', title: 'Prepare workspace proposal', status: 'in_progress', priority: 'normal', dueAt: new Date(Date.now() + 86400000 * 2).toISOString(), owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 5).toISOString() },
  { id: 'task-02', title: 'Confirm decision makers', status: 'todo', priority: 'low', dueAt: new Date(Date.now() + 86400000 * 5).toISOString(), owner: 'Admin User', createdAt: new Date(Date.now() - 86400000 * 2).toISOString() },
  { id: 'task-03', title: 'Share renewal options', status: 'todo', priority: 'high', dueAt: new Date(Date.now() + 86400000 * 8).toISOString(), owner: 'Admin User', createdAt: new Date(Date.now() - 86400000).toISOString() },
];
const MOCK_TASK_STAGES = [
  { id: 'todo', name: 'To do', status: 'todo', position: 0, color: '#7c6cf2' },
  { id: 'in_progress', name: 'In progress', status: 'in_progress', position: 1, color: '#2bb99a' },
  { id: 'done', name: 'Done', status: 'done', position: 2, color: '#718096' },
];

// Mock notifications - real demo data from demo-data.controller.ts
const MOCK_NOTIFICATIONS = [
  { id: 'notif-01', title: 'Demo activity assigned', message: 'Discovery call with Northstar is due tomorrow.', type: 'info', read: false, createdAt: new Date(Date.now() - 86400000 * 2).toISOString() },
  { id: 'notif-02', title: 'Demo meeting coming up', message: 'Product walkthrough is scheduled in three days.', type: 'info', read: false, createdAt: new Date(Date.now() - 86400000 * 5).toISOString() },
  { id: 'notif-03', title: 'Demo follow-up needed', message: 'Confirm decision makers for the qualified lead.', type: 'warning', read: true, createdAt: new Date(Date.now() - 86400000 * 10).toISOString() },
];

// Mock billing - real demo data from demo-data.controller.ts (3 invoices, 3 products)
const MOCK_BILLING = {
  current: {
    plan: 'business',
    status: 'active',
    endsAt: new Date(Date.now() + DAY_MS * 30).toISOString(),
    provider: 'manual',
    planCode: 'business',
    startsAt: new Date(Date.now() - DAY_MS * 15).toISOString(),
  },
  seats: {
    included: 25,
    additional: 5,
    activeUsers: 3,
    pendingUsers: 0,
    purchases: [],
  },
  plans: [
    {
      code: 'starter',
      name: 'Starter',
      monthlyPrice: 999,
      currency: 'INR',
      billingInterval: 30,
      seats: 3,
      additionalSeatsEnabled: false,
      additionalSeatPrice: 0,
      leadLimit: null,
      features: ['Core CRM workspace'],
      modules: ['leads', 'contacts', 'companies', 'deals', 'activities', 'tasks']
    },
    {
      code: 'growth',
      name: 'Growth',
      monthlyPrice: 2499,
      currency: 'INR',
      billingInterval: 30,
      seats: 10,
      additionalSeatsEnabled: false,
      additionalSeatPrice: 0,
      leadLimit: 100000,
      features: ['Up to 10 workspace users', 'Up to 100,000 active leads'],
      modules: ['leads', 'contacts', 'companies', 'deals', 'activities', 'tasks', 'team', 'reports']
    },
    {
      code: 'business',
      name: 'Business',
      monthlyPrice: 4999,
      currency: 'INR',
      billingInterval: 30,
      seats: 25,
      additionalSeatsEnabled: false,
      additionalSeatPrice: 0,
      leadLimit: 500000,
      features: ['Up to 25 workspace users', 'Up to 500,000 active leads'],
      modules: ['leads', 'contacts', 'companies', 'deals', 'activities', 'tasks', 'team', 'automation', 'email', 'reports', 'billing-invoicing', 'contracts', 'sales-targets', 'vendors', 'audit-logs']
    },
  ],
  invoices: [
    { id: 'invoice-01', invoiceNumber: 'DEMO-INV-001', customerName: 'Olivia Rhye', customerEmail: 'olivia@northstar.example', customerPhone: '+1 415 555 0134', invoiceDate: new Date(Date.now() - 86400000 * 5).toISOString(), dueDate: new Date(Date.now() + 86400000 * 25).toISOString(), currency: 'USD', status: 'ISSUED', paymentStatus: 'PARTIALLY_PAID', subtotal: '1200.00', taxAmount: '0.00', grandTotal: '1200.00', amountPaid: '400.00', balanceDue: '800.00', notes: 'Sample invoice for workspace preview.' },
    { id: 'invoice-02', invoiceNumber: 'DEMO-INV-002', customerName: 'Phoenix Baker', customerEmail: 'phoenix@forma.example', customerPhone: '+1 415 555 0182', invoiceDate: new Date(Date.now() - 86400000 * 2).toISOString(), dueDate: new Date(Date.now() + 86400000 * 28).toISOString(), currency: 'USD', status: 'ISSUED', paymentStatus: 'UNPAID', subtotal: '1500.00', taxAmount: '0.00', grandTotal: '1500.00', amountPaid: '0.00', balanceDue: '1500.00', notes: 'Sample unpaid invoice for workspace preview.' },
    { id: 'invoice-03', invoiceNumber: null, customerName: 'Lana Steiner', customerEmail: 'lana@greenway.example', customerPhone: '+1 415 555 0117', invoiceDate: new Date().toISOString(), dueDate: new Date(Date.now() + 86400000 * 30).toISOString(), currency: 'USD', status: 'DRAFT', paymentStatus: 'UNPAID', subtotal: '600.00', taxAmount: '0.00', grandTotal: '600.00', amountPaid: '0.00', balanceDue: '600.00', notes: 'Sample draft invoice for workspace preview.' },
  ],
  products: [
    { id: 'product-01', name: 'CRM Onboarding Package', category: 'Services', unit: 'package', sellingPrice: '1200.00', description: 'Sample one-time onboarding service.' },
    { id: 'product-02', name: 'Monthly Support Plan', category: 'Services', unit: 'month', sellingPrice: '450.00', description: 'Sample monthly customer support plan.' },
    { id: 'product-03', name: 'Team Training Session', category: 'Services', unit: 'session', sellingPrice: '600.00', description: 'Sample guided team training session.' },
  ],
};

// Mock reports
const MOCK_REPORTS = {
  pipeline: { totalValue: 101200, totalDeals: 6, avgDealSize: 16867, byStage: [] },
  activities: { totalActivities: 8, completedActivities: 1, pendingActivities: 7, byType: [] },
  team: { totalMembers: 3, activeMembers: 3, tasksCompleted: 0, tasksPending: 3 },
};

// Mock settings
const MOCK_SETTINGS = {
  id: 'settings-1',
  organizationId: '11111111-1111-4111-8111-111111111111',
  organizationName: 'Studio North',
  planCode: 'growth',
  theme: 'system',
  crmTheme: 'default',
  currency: 'USD',
  timezone: 'America/New_York',
  weekStartsOn: 1,
  dateFormat: 'MM/DD/YYYY',
  timeFormat: '12h',
  taskReminderCadence: 'due_and_first_overdue',
  taskReminderDaysBefore: 1,
  taskReminderRepeatDays: 1,
  workspaceLogoObjectId: null,
  workspaceLogoData: null,
  updatedAt: null,
  canEdit: true,
  notifications: true,
  emailNotifications: true,
};

// Mock capacity data for leads
const MOCK_LEAD_CAPACITY = {
  used: 16,
  limit: 100,
  remaining: 84,
  planCode: 'growth',
  canManageCleanup: true,
};

type LeadCapacity = {
  used: number;
  limit: number | null;
  remaining: number | null;
  planCode: string | null;
  canManageCleanup: boolean;
};

function errorMessage(payload: unknown) {
  if (!payload || typeof payload !== 'object') return 'Could not load lead capacity.';
  const result = payload as { error?: { message?: unknown }; message?: unknown };
  const message = result.error?.message ?? result.message;
  return typeof message === 'string' ? message : 'Could not load lead capacity.';
}

function isLeadCapacity(value: unknown): value is LeadCapacity {
  if (!value || typeof value !== 'object') return false;
  const capacity = value as Record<string, unknown>;
  return typeof capacity.used === 'number' &&
    (capacity.limit === null || typeof capacity.limit === 'number') &&
    (capacity.remaining === null || typeof capacity.remaining === 'number') &&
    (capacity.planCode === null || typeof capacity.planCode === 'string') &&
    typeof capacity.canManageCleanup === 'boolean';
}

export async function crmApiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);

  // Add organization header if in browser
  if (typeof window !== 'undefined') {
    const savedOrganization = window.sessionStorage.getItem('myr.organization');
    if (savedOrganization) {
      try {
        const organization = JSON.parse(savedOrganization) as { id?: unknown };
        if (typeof organization.id === 'string' && organization.id) {
          headers.set('x-organization-id', organization.id);
        }
      } catch {
        // Ignore invalid local state
      }
    }
  }

  // Store organization on successful auth responses
  const originalPath = path.startsWith('/') ? path : `/${path}`;
  if ((originalPath === '/auth/login' || originalPath === '/auth/signup/verify') && init.method === 'POST') {
    // The mock will return user/org, we'll let the UI handle storing it
  }

  const route = path.startsWith('/') ? path : `/${path}`;

  try {
    return await handleMockRequest(route, { ...init, headers });
  } catch {
    return mockResponse({ error: 'Request failed.' }, 500, false);
  }
}

function mockResponse(data: unknown, status = 200, ok = true): Response {
  return new Response(JSON.stringify(data), {
    status,
    statusText: ok ? 'OK' : 'Error',
    headers: { 'Content-Type': 'application/json' },
  });
}

function message(payload: unknown): string {
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    const p = payload as { error?: { message?: unknown }; message?: unknown };
    if (typeof p.message === 'string') return p.message;
    if (p.error && typeof p.error.message === 'string') return p.error.message;
  }
  return 'Request failed.';
}

type LocalRecord = Record<string, unknown>;

function localTaskChecklist(task: LocalRecord) {
  if (!Array.isArray(task.checklistItems)) return [];
  return task.checklistItems.flatMap((item: unknown, index): LocalRecord[] => {
    if (typeof item === 'string') return [{ id: `${task.id}-item-${index}`, title: item, completed: false, completedAt: null }];
    return item && typeof item === 'object' ? [item as LocalRecord] : [];
  });
}

const localCollectionSeeds: Record<string, LocalRecord[]> = {
  leads: MOCK_LEADS as unknown as LocalRecord[],
  contacts: MOCK_CONTACTS as unknown as LocalRecord[],
  companies: MOCK_COMPANIES as unknown as LocalRecord[],
  deals: MOCK_DEALS as unknown as LocalRecord[],
  activities: MOCK_ACTIVITIES as unknown as LocalRecord[],
  tasks: MOCK_TASKS as unknown as LocalRecord[],
  vendors: MOCK_VENDORS as unknown as LocalRecord[],
  contracts: [],
  'sales-targets': [],
  automations: [],
  emails: [],
  invoicing: [],
  notifications: MOCK_NOTIFICATIONS as unknown as LocalRecord[],
  'audit-logs': [],
  pipelines: [{ id: 'pipeline-1', name: 'Sales Pipeline', isDefault: true, stages: [{ id: 'stage-discovery', name: 'Discovery', position: 1 }, { id: 'stage-qualified', name: 'Qualified', position: 2 }, { id: 'stage-proposal', name: 'Proposal', position: 3 }, { id: 'stage-negotiation', name: 'Negotiation', position: 4 }, { id: 'stage-won', name: 'Won', position: 5 }, { id: 'stage-lost', name: 'Lost', position: 6 }] }],
  'leads-config': [{ statuses: ['new', 'contacted', 'qualified', 'disqualified'], fields: [], canManage: true }],
  'lead-assignment': [{ canManage: true, canScheduleFieldWork: true, canAssignTasks: true, enabled: false, assigneeUserIds: [], assignees: [], taskAssignees: [] }],
  members: MOCK_MEMBERS.map((member) => ({ ...member, userId: member.id, enabledModules: member.role === 'admin' ? WORKSPACE_MODULES : EMPLOYEE_MODULES, emailVerified: true, joinedAt: member.lastActiveAt, departmentId: 'department-sales', departmentName: 'Sales' })),
  roles: [{ id: 'role-admin', name: 'Admin', description: 'Workspace administrator', permissionProfile: 'admin' }, { id: 'role-sales', name: 'Sales representative', description: 'Manage assigned sales work', permissionProfile: 'sales_rep' }],
  departments: [{ id: 'department-sales', name: 'Sales', enabledModules: EMPLOYEE_MODULES }],
  'membership-requests': [],
  'email-settings': [],
  'billing-invoices': MOCK_BILLING.invoices.map((invoice) => ({ ...invoice, customerType: 'contact', isOverdue: false, discountAmount: '0.00', withholdingAmount: '0.00', additionalCharges: '0.00', shippingAmount: '0.00', roundOff: '0.00', taxInclusive: false, taxBreakdown: null, items: [], payments: [] })) as unknown as LocalRecord[],
  'billing-products': MOCK_BILLING.products.map((product, index) => ({ ...product, sku: `DEMO-${index + 1}`, purchasePrice: null, taxRate: '0', taxProfileIds: [], hsnSacCode: null, isActive: true })) as unknown as LocalRecord[],
  'billing-quotations': [],
  'billing-payments': [],
  'billing-receipts': [],
  'billing-tax-profiles': [],
  'notification-preferences': [],
};

function localCollectionKey(name: string) {
  let workspaceId = 'guest';
  try {
    const saved = window.sessionStorage.getItem('myr.organization');
    const organization = saved ? JSON.parse(saved) as { id?: unknown } : null;
    if (typeof organization?.id === 'string' && organization.id) workspaceId = organization.id;
  } catch { /* Keep a guest workspace when session data is invalid. */ }
  return `myr.demo.${workspaceId}.${name}`;
}

function readLocalCollection(name: string): LocalRecord[] {
  const seed = localCollectionSeeds[name] ?? [];
  if (typeof window === 'undefined') return seed;
  try {
    const stored = window.localStorage.getItem(localCollectionKey(name));
    if (!stored) return seed;
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed.filter((record): record is LocalRecord => typeof record === 'object' && record !== null) : seed;
  } catch { return seed; }
}

function currentLocalMember() {
  try {
    const cached = JSON.parse(window.sessionStorage.getItem('myr.user') ?? 'null') as LocalRecord | null;
    if (!cached) return null;
    const member = readLocalCollection('members').find((entry) =>
      cached.id ? (entry.userId ?? entry.id) === cached.id
        : typeof cached.email === 'string' && String(entry.email ?? '').toLowerCase() === cached.email.toLowerCase(),
    );
    return member && (member.status === undefined || member.status === 'active') ? member : null;
  } catch {
    return null;
  }
}

function canManageLocalWorkspace(member: LocalRecord | null) {
  return member?.role === 'owner' || member?.role === 'admin';
}

function employeeModuleList(value: unknown) {
  return Array.isArray(value) ? WORKSPACE_MODULES.filter((module) => module !== 'subscription' && value.includes(module)) : [];
}

function readLocalPipelines(): (LocalRecord & { stages: LocalRecord[] })[] {
  return readLocalCollection('pipelines').map((pipeline) => ({
    ...pipeline,
    stages: Array.isArray(pipeline.stages) && pipeline.stages.length
      ? pipeline.stages as LocalRecord[]
      : [{ id: `${pipeline.id}-discovery`, name: 'Discovery', position: 1 }],
  }));
}

function writeLocalCollection(name: string, records: LocalRecord[]) {
  if (typeof window === 'undefined') return;
  try { window.localStorage.setItem(localCollectionKey(name), JSON.stringify(records)); } catch { /* Browser storage is optional. */ }
}

function queryLocalCollection(name: string, params: URLSearchParams, records = readLocalCollection(name)) {
  let rows = records;
  const search = (params.get('search') ?? params.get('q') ?? '').trim().toLowerCase();
  if (search) rows = rows.filter((row) => JSON.stringify(row).toLowerCase().includes(search));
  const status = params.get('status');
  const statuses = params.get('statuses')?.split(',').filter(Boolean) ?? [];
  if (status && status !== 'all') rows = rows.filter((row) => String(row.status ?? '').toLowerCase() === status.toLowerCase());
  if (statuses.length) rows = rows.filter((row) => statuses.includes(String(row.status ?? '')));
  const source = params.get('source');
  if (source && source !== 'all') rows = rows.filter((row) => String(row.source ?? '').toLowerCase() === source.toLowerCase());
  const sortBy = params.get('sortBy');
  if (sortBy) {
    const direction = params.get('sortOrder') === 'desc' ? -1 : 1;
    rows = [...rows].sort((a, b) => String(a[sortBy] ?? '').localeCompare(String(b[sortBy] ?? ''), undefined, { numeric: true }) * direction);
  }
  const total = rows.length;
  const pageSize = Number(params.get('pageSize'));
  const page = Number(params.get('page'));
  if (Number.isFinite(pageSize) && pageSize > 0 && Number.isFinite(page) && page > 0) {
    rows = rows.slice((page - 1) * pageSize, page * pageSize);
  }
  return { rows, total, totalPages: Number.isFinite(pageSize) && pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1 };
}

function genericLocalRoute(pathname: string, method: string, body: LocalRecord, params: URLSearchParams) {
  const segments = pathname.split('/').filter(Boolean);
  const organizationRoute = segments[0] === 'organizations';
  const invoicingRoute = segments[0] === 'invoicing';
  const vendorBillsRoute = segments[0] === 'vendors' && segments[2] === 'bills';
  const invoicePaymentsRoute = invoicingRoute && segments[1] === 'invoices' && segments[3] === 'payments';
  const collection = organizationRoute ? segments[1]
    : invoicePaymentsRoute ? `billing-invoice-${segments[2]}-payments`
      : invoicingRoute ? `billing-${segments[1] ?? 'invoices'}`
      : vendorBillsRoute ? `vendor-${segments[1]}-bills`
        : segments[0];
  const resourceSegments = organizationRoute ? segments.slice(2)
    : invoicePaymentsRoute ? segments.slice(4)
      : invoicingRoute ? segments.slice(2)
      : vendorBillsRoute ? segments.slice(3)
        : segments.slice(1);
  if (!collection || (!Object.prototype.hasOwnProperty.call(localCollectionSeeds, collection) && !collection.startsWith('vendor-') && !collection.startsWith('billing-'))) return null;
  const records = readLocalCollection(collection);
  const id = resourceSegments[0];
  const recordIndex = id ? records.findIndex((record) => String(record.id ?? record.userId ?? '') === decodeURIComponent(id)) : -1;
  if (method === 'GET' && resourceSegments.length === 0) {
    const result = queryLocalCollection(collection, params);
    const meta = { total: result.total, totalPages: result.totalPages };
    return mockResponse({ data: result.rows, items: result.rows, results: result.rows, total: result.total, meta });
  }
  if (method === 'GET' && resourceSegments.length > 1 && ['runs', 'bills', 'payments', 'session-history', 'contacts', 'deals', 'activities', 'tasks', 'notes', 'invoices', 'quotations'].includes(resourceSegments[1])) {
    return mockResponse({ data: [], items: [], total: 0, meta: { total: 0, totalPages: 1 } });
  }
  if (method === 'GET' && recordIndex >= 0 && resourceSegments.length === 1) return mockResponse({ data: records[recordIndex] });
  if (method === 'POST' && resourceSegments.length === 0) {
    const id = body.id ?? `${collection}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const contact = collection === 'emails'
      ? readLocalCollection('contacts').find((item) => String(item.id) === String(body.contactId))
      : undefined;
    const created = {
      ...(collection === 'contracts' ? { contractNumber: `CN-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`, status: 'draft', value: '0', currency: 'USD', startDate: new Date().toISOString().slice(0, 10), endDate: null, renewalReminderDays: [], owner: 'Admin User', company: null, deal: null } : {}),
      ...(collection === 'emails' ? { contactName: String(contact?.name ?? ''), recipientName: String(contact?.name ?? ''), recipientEmail: String(contact?.email ?? ''), recipientHasOptIn: contact?.emailOptIn === true, recipientEmailIsCurrent: true, recipientIsActive: true, deliveryStatus: 'not_configured', sentAt: null, deliveryAttemptCount: 0, lastDeliveryAttemptAt: null, lastDeliveryError: null, createdByName: 'Admin User' } : {}),
      ...(collection === 'members' ? { userId: id, role: 'sales_rep', status: 'active', enabledModules: [], emailVerified: true, joinedAt: new Date().toISOString() } : {}),
      ...(collection === 'departments' ? { enabledModules: [], memberCount: 0 } : {}),
      ...(collection === 'vendors' ? { category: 'Other', contactPerson: null, email: null, phone: null, address: null, status: 'ACTIVE', rating: 0, reviewCount: 0, purchaseCount: 0, updatedAt: new Date().toISOString() } : {}),
      ...(collection === 'automations' ? { trigger: 'lead_created', triggerStatus: null, activityTitle: 'Follow up with {{leadName}}', activityPriority: 'normal', dueInDays: 1, enabled: true, runCount: 0, lastRunAt: null } : {}),
      ...(collection === 'billing-invoices' ? { invoiceNumber: null, customerType: 'contact', customerName: '', customerEmail: null, customerPhone: null, invoiceDate: new Date().toISOString(), dueDate: null, currency: 'USD', status: 'DRAFT', paymentStatus: 'UNPAID', isOverdue: false, subtotal: '0.00', discountAmount: '0.00', taxAmount: '0.00', withholdingAmount: '0.00', additionalCharges: '0.00', shippingAmount: '0.00', roundOff: '0.00', grandTotal: '0.00', amountPaid: '0.00', balanceDue: '0.00', taxInclusive: false, taxBreakdown: null, items: [], payments: [] } : {}),
      ...(collection === 'billing-quotations' ? { quotationNumber: null, customerName: '', customerEmail: null, validUntil: null, currency: 'USD', status: 'DRAFT', subtotal: '0.00', discountAmount: '0.00', taxAmount: '0.00', grandTotal: '0.00', convertedInvoiceId: null } : {}),
      ...(collection === 'billing-products' ? { sku: '', description: null, category: null, unit: 'unit', sellingPrice: '0', purchasePrice: null, taxRate: '0', taxProfileIds: [], hsnSacCode: null, isActive: true } : {}),
      ...body, id, createdAt: body.createdAt ?? new Date().toISOString(),
    };
    records.unshift(created);
    writeLocalCollection(collection, records);
    return mockResponse({ data: created, success: true }, 201);
  }
  if ((method === 'PATCH' || method === 'PUT' || method === 'POST') && recordIndex >= 0 && resourceSegments.length >= 1) {
    if (resourceSegments[1] === 'read') {
      records[recordIndex] = { ...records[recordIndex], read: true, ...body };
    } else if (collection === 'emails' && resourceSegments[1] === 'send') {
      records[recordIndex] = { ...records[recordIndex], deliveryStatus: 'sent', demoDelivery: true, sentAt: new Date().toISOString() };
      writeLocalCollection(collection, records);
      return mockResponse({ data: records[recordIndex], demo: true, message: 'Demo send recorded. No email was delivered.' });
    } else if (resourceSegments[1] === 'retry') {
      records[recordIndex] = { ...records[recordIndex], status: 'active', ...body };
    } else if (['issue', 'archive', 'restore'].includes(resourceSegments[1])) {
      records[recordIndex] = { ...records[recordIndex], status: resourceSegments[1] === 'issue' ? 'ISSUED' : resourceSegments[1] === 'archive' ? 'archived' : 'active', archived: resourceSegments[1] === 'archive' };
    } else {
      records[recordIndex] = { ...records[recordIndex], ...body, id: records[recordIndex].id };
    }
    writeLocalCollection(collection, records);
    return mockResponse({ data: records[recordIndex], success: true });
  }
  if ((method === 'PATCH' || method === 'PUT') && recordIndex >= 0 && resourceSegments.length === 1) {
    records[recordIndex] = { ...records[recordIndex], ...body, id: records[recordIndex].id };
    writeLocalCollection(collection, records);
    return mockResponse({ data: records[recordIndex], success: true });
  }
  if (method === 'DELETE' && recordIndex >= 0 && resourceSegments.length === 1) {
    const [deleted] = records.splice(recordIndex, 1);
    writeLocalCollection(collection, records);
    return mockResponse({ data: deleted, success: true });
  }
  if ((method === 'POST' || method === 'PATCH' || method === 'DELETE') && resourceSegments.length === 1 && ['archive', 'restore', 'bulk', 'distribute', 'import', 'export'].includes(resourceSegments[0])) {
    const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
    if (resourceSegments[0] === 'archive' && ids.length) writeLocalCollection(collection, records.filter((record) => !ids.includes(String(record.id))));
    return mockResponse({ data: { success: true, affected: ids.length }, success: true });
  }
  if (method !== 'GET') return mockResponse({ data: recordIndex >= 0 ? records[recordIndex] : body, success: true });
  return mockResponse({ data: { items: [], total: 0 }, items: [], results: [], total: 0 });
}

async function handleMockRequest(path: string, init: RequestInit): Promise<Response> {
  const method = (init.method || 'GET').toUpperCase();
  const url = new URL(path, 'http://localhost');
  const searchParams = url.searchParams;
  const pathname = url.pathname; // Use pathname for matching (without query string)
  let requestBody: LocalRecord = {};
  try { requestBody = init.body ? JSON.parse(String(init.body)) as LocalRecord : {}; } catch { /* Routes without JSON bodies are valid. */ }

  // Auth
  if (pathname === '/auth/login' && method === 'POST') {
    try {
      const body = init.body ? JSON.parse(String(init.body)) : {};
      const { email, password } = body;
      const admin = DEMO_CREDENTIALS.admin;
      const employee = DEMO_CREDENTIALS.employee;
      if (email === admin.email && password === admin.password) {
        return mockResponse({ user: MOCK_USERS.admin, organization: MOCK_ORGANIZATION, isPlatformAdmin: false });
      }
      if (email === employee.email && password === employee.password) {
        return mockResponse({ user: MOCK_USERS.employee, organization: MOCK_ORGANIZATION, isPlatformAdmin: false });
      }
      return mockResponse({ error: { message: 'Invalid email or password.' } }, 401, false);
    } catch {
      return mockResponse({ error: { message: 'Invalid request.' } }, 400, false);
    }
  }

  if (pathname === '/auth/me' && method === 'GET') {
    const member = currentLocalMember();
    if (!member) return mockResponse({ error: { message: 'Sign in to continue.' } }, 401, false);
    const savedUser = JSON.parse(window.sessionStorage.getItem('myr.user') ?? '{}') as LocalRecord;
    const user = { ...member, ...savedUser, id: member.userId ?? member.id, role: member.role };
    const savedOrg = window.sessionStorage.getItem('myr.organization');
    const organization = savedOrg ? JSON.parse(savedOrg) : MOCK_ORGANIZATION;
    return mockResponse({ user, organization, organizations: [{ ...organization, role: member.role }] });
  }

  if (pathname === '/auth/logout' && method === 'POST') {
    return mockResponse({ success: true });
  }

  // Leads
  for (const root of ['leads', 'contacts']) {
    const suffix = `/${root}/import/`;
    if (pathname === `${suffix}validate` && method === 'POST') {
      const rows = Array.isArray(requestBody.rows) ? requestBody.rows : [];
      return mockResponse({ data: { rows: rows.map((row, index) => ({ ...(typeof row === 'object' && row ? row : {}), row: index + 1, errors: [] })), canImport: true } });
    }
    if (pathname === `${suffix.replace(/\/$/, '')}` && method === 'POST') {
      const inputRows = Array.isArray(requestBody.rows) ? requestBody.rows : [];
      const current = readLocalCollection(root);
      const imported = inputRows.filter((row): row is LocalRecord => typeof row === 'object' && row !== null).map((row) => ({ ...row, id: `${root}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, owner: 'Admin User', createdAt: new Date().toISOString(), ...(root === 'contacts' ? { emailOptIn: false, emailConsentUpdatedAt: null, title: row.title ?? null, company: row.company ?? null } : { status: row.status ?? 'new', source: row.source ?? 'other' }) }));
      writeLocalCollection(root, [...imported, ...current]);
      return mockResponse({ data: { createdCount: imported.length } });
    }
  }
  if (pathname === '/leads/configuration' && method === 'GET') {
    return mockResponse({ data: readLocalCollection('leads-config')[0] ?? { statuses: ['new', 'contacted', 'qualified', 'disqualified'], fields: [], canManage: true } });
  }
  if (pathname === '/leads/configuration' && (method === 'PATCH' || method === 'PUT')) {
    const current = readLocalCollection('leads-config')[0] ?? { statuses: ['new', 'contacted', 'qualified', 'disqualified'], fields: [], canManage: true };
    const configuration = { ...current, ...requestBody, canManage: true };
    writeLocalCollection('leads-config', [configuration]);
    return mockResponse({ data: configuration });
  }
  if (pathname === '/leads/assignment-settings' && method === 'GET') {
    const members = readLocalCollection('members').map((member) => ({ id: String(member.userId ?? member.id), name: String(member.name ?? 'Workspace member') }));
    const settings = readLocalCollection('lead-assignment')[0] ?? {};
    return mockResponse({ data: { ...settings, canManage: true, canScheduleFieldWork: true, canAssignTasks: true, assignees: members, taskAssignees: members } });
  }
  if (pathname === '/leads/assignment-settings' && (method === 'PATCH' || method === 'PUT')) {
    const settings = { ...(readLocalCollection('lead-assignment')[0] ?? {}), ...requestBody };
    writeLocalCollection('lead-assignment', [settings]);
    return mockResponse({ data: { ...settings, canManage: true, canScheduleFieldWork: true, canAssignTasks: true } });
  }
  if (pathname === '/leads/follow-up-summary' && method === 'GET') {
    const leads = readLocalCollection('leads');
    return mockResponse({ data: { today: leads.filter((lead) => lead.followUpAt && new Date(String(lead.followUpAt)).toDateString() === new Date().toDateString()).length, tomorrow: 0, overdue: 0 } });
  }
  if (pathname === '/leads/analytics' && method === 'GET') {
    const leads = readLocalCollection('leads');
    const distribution = (field: string) => Object.entries(leads.reduce<Record<string, number>>((result, lead) => { const key = String(lead[field] ?? 'unknown'); result[key] = (result[key] ?? 0) + 1; return result; }, {})).map(([label, value]) => ({ label, value }));
    return mockResponse({ data: { bySource: distribution('source'), byStatus: distribution('status') } });
  }
  if (pathname === '/leads' && method === 'GET') {
    const result = queryLocalCollection('leads', searchParams);
    return mockResponse({ data: result.rows, meta: { total: result.total, totalPages: result.totalPages } });
  }

  const leadRoute = pathname.match(/^\/leads\/([^/]+)(?:\/([^/]+))?$/);
  if (leadRoute && leadRoute[1] !== 'capacity' && method === 'GET' && !leadRoute[2]) {
    const lead = readLocalCollection('leads').find((row) => String(row.id) === decodeURIComponent(leadRoute[1]));
    if (!lead) return mockResponse({ error: { message: 'Lead not found.' } }, 404, false);
    const clicks = readLocalCollection('lead-call-clicks').filter((row) => String(row.leadId) === String(lead.id));
    const activities = readLocalCollection('activities').filter((row) => String(row.relatedToId) === String(lead.id) && row.relatedToType === 'lead');
    return mockResponse({ data: {
      ...lead,
      phone: typeof lead.phone === 'string' ? lead.phone : '',
      email: typeof lead.email === 'string' ? lead.email : '',
      state: typeof lead.state === 'string' ? lead.state : '',
      city: typeof lead.city === 'string' ? lead.city : '',
      address: typeof lead.address === 'string' ? lead.address : '',
      staffCount: typeof lead.staffCount === 'number' ? lead.staffCount : null,
      productRequirement: typeof lead.productRequirement === 'string' ? lead.productRequirement : '',
      demoType: typeof lead.demoType === 'string' ? lead.demoType : '', demoAt: typeof lead.demoAt === 'string' ? lead.demoAt : null,
      remarks: typeof lead.remarks === 'string' ? lead.remarks : '', followUpAt: typeof lead.followUpAt === 'string' ? lead.followUpAt : null,
      conversion: lead.conversion && typeof lead.conversion === 'object' ? lead.conversion : null,
      callClicks: { total: clicks.reduce((sum, click) => sum + Number(click.count ?? 0), 0), employees: clicks.map((click) => ({ userId: String(click.userId), name: String(click.name ?? 'Employee'), count: Number(click.count ?? 0) })) },
      calls: Array.isArray(lead.calls) ? lead.calls : [], activities: Array.isArray(lead.activities) ? lead.activities : activities,
    } });
  }
  if (leadRoute && leadRoute[1] !== 'capacity' && method === 'POST' && leadRoute[2] === 'call-clicks') {
    const leadId = decodeURIComponent(leadRoute[1]);
    const leads = readLocalCollection('leads');
    if (!leads.some((row) => String(row.id) === leadId)) return mockResponse({ error: { message: 'Lead not found.' } }, 404, false);
    let user: LocalRecord = { id: 'user-admin', name: 'Admin User' };
    try { user = { ...user, ...JSON.parse(sessionStorage.getItem('myr.user') ?? '{}') }; } catch { /* Use demo owner. */ }
    const clicks = readLocalCollection('lead-call-clicks');
    const existing = clicks.find((row) => String(row.leadId) === leadId && String(row.userId) === String(user.id));
    const count = Number(existing?.count ?? 0) + 1;
    const nextClicks = existing
      ? clicks.map((row) => row === existing ? { ...row, count } : row)
      : [...clicks, { leadId, userId: String(user.id), name: String(user.name ?? 'You'), count }];
    writeLocalCollection('lead-call-clicks', nextClicks);
    return mockResponse({ data: { total: nextClicks.filter((row) => String(row.leadId) === leadId).reduce((sum, row) => sum + Number(row.count ?? 0), 0), userId: String(user.id), userName: String(user.name ?? 'You'), employeeCount: count } });
  }

  // Add capacity endpoint
  if (pathname === '/leads/capacity' && method === 'GET') {
    return mockResponse({ data: MOCK_LEAD_CAPACITY });
  }

  // Contacts
  if (pathname === '/contacts' && method === 'GET') {
    const result = queryLocalCollection('contacts', searchParams);
    return mockResponse({ data: result.rows.map((contact) => ({ ...contact, title: contact.title ?? contact.jobTitle ?? null, emailOptIn: contact.emailOptIn === true, emailConsentUpdatedAt: contact.emailConsentUpdatedAt ?? null, owner: contact.owner ?? 'Admin User' })), meta: { total: result.total, totalPages: result.totalPages } });
  }

  // Companies
  if (pathname === '/companies' && method === 'GET') {
    const result = queryLocalCollection('companies', searchParams);
    return mockResponse({ data: result.rows.map((company) => ({ ...company, ownerUserId: company.ownerUserId ?? 'user-admin', employeeCount: company.employeeCount ?? null, annualRevenue: company.annualRevenue ?? null, contactsCount: company.contactsCount ?? 0, dealsCount: company.dealsCount ?? 0, tags: company.tags ?? [], customFields: company.customFields ?? {}, lastActivityAt: company.lastActivityAt ?? null, nextFollowUpAt: company.nextFollowUpAt ?? null, parentCompany: company.parentCompany ?? null })), meta: { total: result.total, totalPages: result.totalPages } });
  }
  if (pathname === '/companies/bulk/update' && method === 'PATCH') {
    const ids = Array.isArray(requestBody.ids) ? requestBody.ids.map(String) : [];
    const patch = { ...requestBody };
    delete patch.ids;
    const companies = readLocalCollection('companies').map((company) => ids.includes(String(company.id)) ? { ...company, ...patch } : company);
    writeLocalCollection('companies', companies);
    return mockResponse({ data: { updatedCount: ids.length } });
  }
  if (pathname === '/companies/summary' && method === 'GET') {
    const companies = readLocalCollection('companies');
    const byStatus = Object.entries(companies.reduce<Record<string, number>>((result, company) => { const status = String(company.status ?? 'unknown'); result[status] = (result[status] ?? 0) + 1; return result; }, {})).map(([status, count]) => ({ status, count }));
    return mockResponse({ data: { total: companies.length, active: companies.length, customers: byStatus.find((item) => item.status === 'customer')?.count ?? 0, prospects: byStatus.find((item) => item.status === 'prospect')?.count ?? 0, byStatus } });
  }

  // Deals - return as data array with pipeline info for filtering
  if (pathname === '/deals' && method === 'GET') {
    const pipelines = readLocalPipelines();
    const companies = readLocalCollection('companies');
    const deals = readLocalCollection('deals').map(deal => {
        const stageName = String(deal.stage ?? 'Discovery').toLowerCase();
        const selectedPipeline = pipelines.find((pipeline) => String(pipeline.id) === String(deal.pipelineId ?? 'pipeline-1')) ?? pipelines[0];
        const selectedStage = selectedPipeline && Array.isArray(selectedPipeline.stages)
          ? selectedPipeline.stages.find((stage) => String(stage.id) === String(deal.stageId ?? ''))
          : undefined;
        const stage = selectedStage ?? (selectedPipeline && Array.isArray(selectedPipeline.stages) ? selectedPipeline.stages.find((item) => String(item.name).toLowerCase() === stageName) : undefined) ?? { id: 'stage-discovery', name: typeof deal.stage === 'string' ? deal.stage : 'Discovery', position: 1 };
        const legacyCompanyName = typeof deal.company === 'string' ? deal.company : (deal.company as { name?: unknown } | null)?.name;
        const linkedCompany = deal.companyId === undefined
          ? companies.find((company) => company.name === legacyCompanyName)
          : companies.find((company) => company.id === deal.companyId);
        const resolvedStage = String(stage.name).toLowerCase();
        return {
          ...deal,
          company: linkedCompany ? { name: String(linkedCompany.name), id: String(linkedCompany.id) } : null,
          companyId: linkedCompany?.id ?? null,
          pipelineId: selectedPipeline?.id ?? null,
          pipeline: { id: String(selectedPipeline?.id ?? 'pipeline-1'), name: String(selectedPipeline?.name ?? 'Sales Pipeline') },
          stage: { id: String(stage.id), name: String(stage.name), position: Number(stage.position) || 1 },
          closeDate: typeof deal.closeDate === 'string' ? deal.closeDate : typeof deal.expectedCloseDate === 'string' ? deal.expectedCloseDate.slice(0, 10) : null,
          closedAt: deal.closedAt ?? null,
          status: deal.status ?? (['won', 'lost'].includes(resolvedStage) ? resolvedStage : 'open'),
          probability: deal.probability,
          createdAt: deal.createdAt,
          owner: deal.owner,
        };
    });
    const companyId = searchParams.get('companyId');
    const pipelineId = searchParams.get('pipelineId');
    const matching = deals.filter((deal) => (!companyId || deal.companyId === companyId) && (!pipelineId || deal.pipelineId === pipelineId));
    const result = queryLocalCollection('deals', searchParams, matching);
    return mockResponse({ data: result.rows, meta: { total: result.total, totalPages: result.totalPages } });
  }

  // Activities - enriched for dashboard display with data field
  if (pathname === '/activities' && method === 'GET') {
    const result = queryLocalCollection('activities', searchParams);
    return mockResponse({
      data: result.rows.map(a => ({
        ...a,
        createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
        createdByName: a.owner,
        assignedToName: null,
        relatedToName: a.relatedTo
      })), meta: { total: result.total, totalPages: result.totalPages },
    });
  }

  // Tasks
  if (pathname === '/tasks' && method === 'GET') {
    const tasks = readLocalCollection('tasks').map((task) => {
      const stage = MOCK_TASK_STAGES.find((stage) => stage.id === (task.stageId ?? task.status)) ?? MOCK_TASK_STAGES[0];
      return { ...task, status: stage.status, stage, stageId: stage.id, checklistItems: localTaskChecklist(task) };
    });
    const result = queryLocalCollection('tasks', searchParams, tasks);
    return mockResponse({ data: result.rows, meta: { total: result.total, totalPages: result.totalPages } });
  }
  if (pathname === '/tasks/stages' && method === 'GET') {
    return mockResponse({ data: MOCK_TASK_STAGES });
  }
  const taskRecordRoute = pathname.match(/^\/tasks\/([^/]+)$/);
  if (taskRecordRoute && method === 'PATCH' && typeof requestBody.stageId === 'string') {
    const tasks = readLocalCollection('tasks');
    const task = tasks.find((item) => item.id === decodeURIComponent(taskRecordRoute[1]));
    const stage = MOCK_TASK_STAGES.find((item) => item.id === requestBody.stageId);
    if (!task || !stage) return mockResponse({ error: { message: 'Task or stage not found.' } }, 404, false);
    const updated = { ...task, ...requestBody, id: task.id, stageId: stage.id, status: stage.status };
    writeLocalCollection('tasks', tasks.map((item) => item === task ? updated : item));
    return mockResponse({ data: updated });
  }
  const taskDetailRoute = pathname.match(/^\/tasks\/([^/]+)\/(comments|history|checklist|subtasks|dependencies)(?:\/([^/]+))?$/);
  if (taskDetailRoute) {
    const [, taskId, section, itemId] = taskDetailRoute.map((part) => part && decodeURIComponent(part));
    const tasks = readLocalCollection('tasks');
    const task = tasks.find((record) => record.id === taskId);
    if (!task) return mockResponse({ error: { message: 'Task not found.' } }, 404, false);
    const key = section === 'checklist' ? 'checklistItems' : section;
    const items = section === 'checklist' ? localTaskChecklist(task) : Array.isArray(task[key]) ? task[key] as LocalRecord[] : [];
    if (method === 'GET') return mockResponse({ data: items });

    let updated: LocalRecord;
    let updatedItems: LocalRecord[];
    if (method === 'POST' && !itemId && section !== 'history') {
      const id = globalThis.crypto.randomUUID();
      const createdAt = new Date().toISOString();
      if (section === 'comments') {
        const body = typeof requestBody.body === 'string' ? requestBody.body.trim() : '';
        if (!body) return mockResponse({ error: { message: 'Enter a comment.' } }, 400, false);
        let authorName = 'Demo user';
        try { authorName = JSON.parse(window.sessionStorage.getItem('myr.user') ?? '{}').name || authorName; } catch { /* Use the demo display name. */ }
        updated = { id, body, authorName, createdAt };
      } else if (section === 'dependencies') {
        const dependency = tasks.find((record) => record.id === requestBody.dependsOnTaskId && record !== task);
        if (!dependency) return mockResponse({ error: { message: 'Select a related task.' } }, 400, false);
        if (items.some((item) => item.id === dependency.id)) return mockResponse({ error: { message: 'This task is already linked.' } }, 409, false);
        updated = { id: dependency.id, title: dependency.title, status: dependency.status };
      } else {
        const title = typeof requestBody.title === 'string' ? requestBody.title.trim() : '';
        if (!title) return mockResponse({ error: { message: 'Enter a title.' } }, 400, false);
        updated = section === 'checklist' ? { id, title, completed: false, completedAt: null } : { id, title, status: 'todo', dueAt: null };
      }
      updatedItems = [...items, updated];
    } else if (section === 'checklist' && itemId && (method === 'PATCH' || method === 'DELETE')) {
      const item = items.find((record) => record.id === itemId);
      if (!item) return mockResponse({ error: { message: 'Checklist item not found.' } }, 404, false);
      const completed = requestBody.completed === true;
      updated = method === 'DELETE' ? item : { ...item, completed, completedAt: completed ? new Date().toISOString() : null };
      updatedItems = method === 'DELETE' ? items.filter((record) => record !== item) : items.map((record) => record === item ? updated : record);
    } else {
      return mockResponse({ error: { message: 'This task action is unavailable in the demo.' } }, 405, false);
    }
    writeLocalCollection('tasks', tasks.map((record) => record === task ? { ...record, [key]: updatedItems } : record));
    return mockResponse({ data: updated }, method === 'POST' ? 201 : 200);
  }

  // Notifications
  if (pathname === '/notifications' && method === 'GET') {
    const limit = parseInt(searchParams.get('limit') || '20');
    const notifications = readLocalCollection('notifications');
    return mockResponse({ data: notifications.slice(0, limit), meta: { unreadCount: notifications.filter((item) => !item.read && !item.readAt).length } });
  }

  if (pathname === '/notifications/read-all' && method === 'POST') {
    const notifications = readLocalCollection('notifications').map((item) => ({ ...item, read: true }));
    writeLocalCollection('notifications', notifications);
    return mockResponse({ success: true });
  }

  // Dashboard
  if (pathname === '/dashboard/summary' && method === 'GET') {
    const leads = readLocalCollection('leads');
    const deals = readLocalCollection('deals');
    const activities = readLocalCollection('activities');
    const dealStatus = (deal: LocalRecord) => {
      const value = String(deal.status ?? deal.stage ?? 'open').toLowerCase();
      return value === 'won' ? 'won' : value === 'lost' ? 'lost' : 'open';
    };
    const totals = ['open', 'won', 'lost'].map((status) => {
      const matching = deals.filter((deal) => dealStatus(deal) === status);
      return { status, count: matching.length, value: String(matching.reduce((sum, deal) => sum + Number(deal.value ?? 0), 0)) };
    });
    const leadStatuses = Object.entries(leads.reduce<Record<string, number>>((result, lead) => { const status = String(lead.status ?? 'new').toLowerCase(); result[status] = (result[status] ?? 0) + 1; return result; }, {})).map(([status, count]) => ({ status, count }));
    const openPipelineValue = totals.find((item) => item.status === 'open')?.value ?? '0';
    const wonRevenue = totals.find((item) => item.status === 'won')?.value ?? '0';
    return mockResponse({
      data: {
        metrics: {
          totalLeads: leads.length,
          openDeals: totals[0].count,
          openPipelineValue,
          wonRevenue,
          openActivities: activities.filter((activity) => ['open', 'in_progress', 'todo'].includes(String(activity.status))).length,
          completedActivities: activities.filter((activity) => ['completed', 'done'].includes(String(activity.status))).length,
        },
        dealsByStatus: totals,
        leadsByStatus: leadStatuses,
      },
    });
  }

  if (pathname === '/dashboard/analytics' && method === 'GET') {
    const leads = readLocalCollection('leads');
    const deals = readLocalCollection('deals');
    const activities = readLocalCollection('activities');
    const wonDeals = deals.filter((deal) => String(deal.status ?? deal.stage ?? '').toLowerCase() === 'won');
    const lostDeals = deals.filter((deal) => String(deal.status ?? deal.stage ?? '').toLowerCase() === 'lost');
    const openLeads = leads.filter((lead) => !['converted', 'disqualified'].includes(String(lead.status ?? '').toLowerCase()));
    const leadsByStatus = Object.entries(leads.reduce<Record<string, number>>((result, lead) => { const status = String(lead.status ?? 'new').toLowerCase(); result[status] = (result[status] ?? 0) + 1; return result; }, {})).map(([status, count]) => ({ status, count }));
    return mockResponse({
      data: {
        period: searchParams.get('period') || '30d',
        range: { from: new Date().toISOString(), to: new Date().toISOString(), previousFrom: new Date().toISOString(), previousTo: new Date().toISOString() },
        current: {
          leadsCreated: leads.length,
          convertedLeads: leads.filter((lead) => String(lead.status).toLowerCase() === 'converted').length,
          conversionRate: leads.length ? Math.round(leads.filter((lead) => String(lead.status).toLowerCase() === 'converted').length / leads.length * 100) : 0,
          dealsCreated: deals.length,
          wonDeals: wonDeals.length,
          lostDeals: lostDeals.length,
          winRate: deals.length ? Math.round(wonDeals.length / deals.length * 100) : 0,
          averageWonDealValue: wonDeals.length ? String(wonDeals.reduce((sum, deal) => sum + Number(deal.value ?? 0), 0) / wonDeals.length) : '0',
          activitiesCreated: activities.length,
          leadsByStatus,
        },
        previous: {
          leadsCreated: Math.max(0, leads.length - 2),
          convertedLeads: 2,
          conversionRate: 40,
          dealsCreated: Math.max(0, deals.length - 1),
          wonDeals: 1,
          lostDeals: 1,
          winRate: 20,
          averageWonDealValue: '10000',
          activitiesCreated: Math.max(0, activities.length - 1),
          leadsByStatus,
        },
        leadAging: [
            { label: '0-7 days', count: openLeads.length },
            { label: '8-14 days', count: 0 },
            { label: '15-30 days', count: 0 },
            { label: '30+ days', count: 0 },
        ],
      },
    });
  }

  if (pathname === '/pipelines' && method === 'GET') {
    return mockResponse({ data: readLocalPipelines() });
  }
  if (pathname === '/pipelines' && method === 'POST') {
    const name = typeof requestBody.name === 'string' ? requestBody.name.trim() : '';
    if (!name) return mockResponse({ error: { message: 'Enter a pipeline name.' } }, 400, false);
    const id = globalThis.crypto.randomUUID();
    const pipeline = { id, name, isDefault: false, stages: [{ id: globalThis.crypto.randomUUID(), name: 'Discovery', position: 1 }] };
    writeLocalCollection('pipelines', [...readLocalCollection('pipelines'), pipeline]);
    return mockResponse({ data: pipeline }, 201);
  }
  const pipelineStagesRoute = pathname.match(/^\/pipelines\/([^/]+)\/stages$/);
  if (pipelineStagesRoute && method === 'POST') {
    const pipelines = readLocalPipelines();
    const pipeline = pipelines.find((item) => item.id === decodeURIComponent(pipelineStagesRoute[1]));
    if (!pipeline) return mockResponse({ error: { message: 'Pipeline not found.' } }, 404, false);
    const name = typeof requestBody.name === 'string' ? requestBody.name.trim() : '';
    if (!name) return mockResponse({ error: { message: 'Enter a stage name.' } }, 400, false);
    const stages = pipeline.stages;
    const position = Math.max(0, ...stages.map((stage) => Number(stage.position) || 0)) + 1;
    const stage = { id: globalThis.crypto.randomUUID(), name, position };
    writeLocalCollection('pipelines', pipelines.map((item) => item === pipeline ? { ...item, stages: [...stages, stage] } : item));
    return mockResponse({ data: stage }, 201);
  }

  if (pathname === '/billing/plans') {
    return mockResponse({ plans: MOCK_BILLING.plans });
  }

  if (pathname === '/billing/current' && method === 'GET') {
    const canManageBilling = canManageLocalWorkspace(currentLocalMember());
    return mockResponse({
      data: {
        organization: MOCK_ORGANIZATION,
        subscription: MOCK_BILLING.current,
        seats: MOCK_BILLING.seats,
        canManageBilling,
        payuEnabled: false,
        partnerPlansUrl: null,
        plans: MOCK_BILLING.plans,
      }
    });
  }

  // Reports
  if (pathname === '/reports/pipeline') {
    return mockResponse(MOCK_REPORTS.pipeline);
  }

  if (pathname === '/reports/activities') {
    return mockResponse(MOCK_REPORTS.activities);
  }

  if (pathname === '/reports/team') {
    return mockResponse(MOCK_REPORTS.team);
  }

  // Settings
  if (pathname === '/settings' && (method === 'GET' || method === 'PATCH')) {
    const key = localCollectionKey('workspace-settings');
    let settings: LocalRecord = { ...MOCK_SETTINGS };
    if (typeof window === 'undefined') return mockResponse({ data: settings });
    const storage = window.localStorage;
    try {
      const stored = storage.getItem(key) ?? storage.getItem(`myr.workspace.${MOCK_SETTINGS.organizationId}.settings`);
      if (stored) settings = { ...settings, ...JSON.parse(stored) };
    } catch { /* Use defaults for unreadable settings. */ }
    const previousLogo = settings.workspaceLogoObjectId;
    const next = method === 'PATCH' ? { ...settings, ...requestBody } : settings;
    const logoId = typeof next.workspaceLogoObjectId === 'string' ? next.workspaceLogoObjectId : null;
    const workspaceLogoData = logoId ? storage.getItem(localCollectionKey(`logo-${logoId}`)) : null;
    if (method === 'PATCH') {
      if (logoId && !workspaceLogoData && logoId !== previousLogo) {
        return mockResponse({ error: { message: 'The selected logo could not be found.' } }, 404, false);
      }
      try {
        storage.setItem(key, JSON.stringify({ ...next, workspaceLogoData: null }));
      } catch {
        return mockResponse({ error: { message: 'Workspace settings could not be saved in browser storage.' } }, 507, false);
      }
      if (typeof previousLogo === 'string' && previousLogo !== logoId) storage.removeItem(localCollectionKey(`logo-${previousLogo}`));
    }
    return mockResponse({ data: { ...next, workspaceLogoData } });
  }

  // Members
  if (pathname === '/organizations/members' && method === 'GET') {
    const members = readLocalCollection('members');
    return mockResponse({ data: members, items: members, total: members.length });
  }
  const memberAccessRoute = pathname.match(/^\/organizations\/members\/([^/]+)\/(modules|department)$/);
  if (memberAccessRoute && method === 'PATCH') {
    if (!canManageLocalWorkspace(currentLocalMember())) return mockResponse({ error: { message: 'Only workspace admins can change module assignments.' } }, 403, false);
    const members = readLocalCollection('members');
    const member = members.find((entry) => (entry.userId ?? entry.id) === decodeURIComponent(memberAccessRoute[1]));
    if (!member) return mockResponse({ error: { message: 'Member not found.' } }, 404, false);
    const updated = { ...member };
    if (memberAccessRoute[2] === 'modules') {
      if (!Array.isArray(requestBody.enabledModules)) return mockResponse({ error: { message: 'Choose the modules to assign.' } }, 400, false);
      updated.enabledModules = employeeModuleList(requestBody.enabledModules);
    } else {
      if ('departmentId' in requestBody) {
        const department = readLocalCollection('departments').find((item) => item.id === requestBody.departmentId);
        if (requestBody.departmentId !== null && !department) return mockResponse({ error: { message: 'Department not found.' } }, 404, false);
        updated.departmentId = department?.id ?? null;
        updated.departmentName = department?.name ?? null;
        updated.enabledModules = employeeModuleList(department?.enabledModules);
      }
      if ('designation' in requestBody) updated.designation = requestBody.designation;
    }
    writeLocalCollection('members', members.map((entry) => entry === member ? updated : entry));
    return mockResponse({ data: updated });
  }
  const departmentAccessRoute = pathname.match(/^\/organizations\/departments\/([^/]+)$/);
  if (departmentAccessRoute && (method === 'PATCH' || method === 'DELETE')) {
    if (!canManageLocalWorkspace(currentLocalMember())) return mockResponse({ error: { message: 'Only workspace admins can change department assignments.' } }, 403, false);
    const departments = readLocalCollection('departments');
    const department = departments.find((entry) => entry.id === decodeURIComponent(departmentAccessRoute[1]));
    if (!department) return mockResponse({ error: { message: 'Department not found.' } }, 404, false);
    const deleting = method === 'DELETE';
    const updated = {
      ...department,
      name: typeof requestBody.name === 'string' ? requestBody.name.trim() || department.name : department.name,
      enabledModules: employeeModuleList(requestBody.enabledModules ?? department.enabledModules),
    };
    writeLocalCollection('departments', deleting ? departments.filter((item) => item !== department) : departments.map((item) => item === department ? updated : item));
    writeLocalCollection('members', readLocalCollection('members').map((entry) => {
      if (entry.departmentId !== department.id) return entry;
      if (deleting) return { ...entry, departmentId: null, departmentName: null, enabledModules: [] };
      return { ...entry, departmentName: updated.name, enabledModules: 'enabledModules' in requestBody ? updated.enabledModules : entry.enabledModules };
    }));
    return mockResponse({ data: updated, success: true });
  }

  // Profile endpoint for current user
  if (pathname === '/organizations/members/me/profile' && method === 'GET') {
    const member = currentLocalMember();
    if (!member) return mockResponse({ error: { message: 'Sign in to continue.' } }, 401, false);
    const cached = JSON.parse(window.sessionStorage.getItem('myr.user') ?? '{}') as LocalRecord;
    const currentUser = { ...member, ...cached };
    return mockResponse({
      data: {
        userId: String(member.userId ?? member.id),
        name: String(currentUser.name ?? ''),
        email: String(currentUser.email ?? ''),
        accountCreatedAt: new Date(Date.now() - DAY_MS * 365).toISOString(),
        organizationName: 'Studio North',
        role: member.role,
        department: member.departmentName ?? null,
        designation: member.designation ?? null,
        joinedAt: new Date(Date.now() - DAY_MS * 30).toISOString(),
        profilePhoto: {
          id: 'photo-1',
          url: ADMIN_AVATAR,
          expiresAt: new Date(Date.now() + DAY_MS * 365).toISOString()
        },
      }
    });
  }
  if (pathname === '/organizations/members/me/profile' && (method === 'PATCH' || method === 'PUT')) {
    const member = currentLocalMember();
    if (!member) return mockResponse({ error: { message: 'Sign in to continue.' } }, 401, false);
    try {
      const saved = window.sessionStorage.getItem('myr.user');
      const current = saved ? JSON.parse(saved) as LocalRecord : member;
      const updated = { ...current, ...requestBody, id: member.userId ?? member.id, role: member.role };
      window.sessionStorage.setItem('myr.user', JSON.stringify(updated));
      return mockResponse({ data: { ...updated, userId: updated.id, profilePhoto: { url: '/brand-mark.png' } } });
    } catch { return mockResponse({ data: requestBody }); }
  }

  // Organizations modules endpoint
  if (pathname === '/organizations/modules' && method === 'GET') {
    const member = currentLocalMember();
    const isAdmin = canManageLocalWorkspace(member);
    const enabledModules = isAdmin ? WORKSPACE_MODULES : employeeModuleList(member?.enabledModules);
    return mockResponse({
      data: {
        enabledModules,
        enabledFeatures: !member ? [] : !isAdmin ? ['lead_scoring', 'contact_enrichment', 'company_intelligence', 'deal_forecasting', 'task_automation', 'activity_tracking', 'reporting_analytics', 'reports.overall', 'reports.module.leads', 'reports.module.deals', 'reports.module.activities', 'reports.module.contacts', 'reports.module.companies'].filter((feature) => {
          if (!feature.startsWith('reports.')) return true;
          return enabledModules.includes('reports') && (!feature.startsWith('reports.module.') || enabledModules.includes(feature.slice('reports.module.'.length)));
        }) : [
          'lead_scoring',
          'contact_enrichment',
          'company_intelligence',
          'deal_forecasting',
          'task_automation',
          'team_collaboration',
          'activity_tracking',
          'reporting_analytics',
          'settings_management',
          'subscription_mgmt',
          'settings.crm_theme',
          'settings.workspace_logo',
          'leads.import', 'leads.export', 'leads.assignment',
          'contacts.import', 'contacts.export',
          'companies.import', 'companies.export',
          'deals.pipelines', 'contracts.manage', 'sales_targets.forecasting',
          'activities.bulk_actions', 'team.import', 'team.export', 'team.invite',
          'reports.overall', 'billing.overview', 'billing.settings', 'billing.products_services',
          'billing.invoices', 'billing.quotations', 'billing.payments', 'vendors.export', 'email.send',
          'reports.module.leads', 'reports.module.deals', 'reports.module.activities', 'reports.module.contacts',
          'reports.module.companies', 'reports.module.vendors', 'reports.module.automation', 'reports.module.email',
          'reports.module.billing-invoicing', 'reports.module.team', 'reports.module.pipelines', 'reports.module.audit-logs'
        ],
        assignableModules: isAdmin ? employeeModuleList(WORKSPACE_MODULES) : [],
      }
    });
  }

  // Profile endpoint for current user (fallback)
  if (pathname === '/organizations/members/me' && method === 'GET') {
    return mockResponse({
      data: {
        name: 'Admin User',
        role: 'admin',
        department: 'Sales',
        designation: 'Director',
        profilePhoto: { url: '/brand-mark.png' }
      }
    });
  }

  if (pathname === '/organizations/members/export' && method === 'GET') {
    return mockResponse({ data: readLocalCollection('members') });
  }
  if (pathname === '/organizations/members/import/validate' && method === 'POST') {
    const rows = Array.isArray(requestBody.rows) ? requestBody.rows : [];
    return mockResponse({ data: { rows: rows.map((row, index) => ({ ...(typeof row === 'object' && row ? row : {}), row: index + 1, errors: [] })), canImport: true } });
  }
  if (pathname === '/organizations/members/import' && method === 'POST') {
    const inputRows = Array.isArray(requestBody.rows) ? requestBody.rows : [];
    const members = readLocalCollection('members');
    const created = inputRows.filter((row): row is LocalRecord => typeof row === 'object' && row !== null).map((row) => {
      const id = `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      return { ...row, id, userId: id, role: 'sales_rep', status: 'active', enabledModules: [], emailVerified: true, joinedAt: new Date().toISOString() };
    });
    writeLocalCollection('members', [...created, ...members]);
    return mockResponse({ data: { createdCount: created.length } });
  }
  if (pathname === '/organizations/members/session-history' && method === 'GET') return mockResponse({ data: [] });

  if (pathname === '/vendors/summary' && method === 'GET') {
    const vendors = readLocalCollection('vendors');
    return mockResponse({ data: { total: vendors.length, active: vendors.filter((vendor) => vendor.status === 'ACTIVE').length, pending: vendors.filter((vendor) => vendor.status === 'PENDING').length, onHold: vendors.filter((vendor) => vendor.status === 'ON_HOLD').length } });
  }
  if (pathname === '/vendors/categories' && method === 'GET') {
    const categories = readLocalCollection('vendors').flatMap((vendor) => typeof vendor.category === 'string' && vendor.category ? [vendor.category] : []);
    return mockResponse({ data: [...new Set(['Services', 'Software', 'Supplies', 'Marketing', 'Other', ...categories])].sort() });
  }
  if (pathname === '/vendors' && method === 'GET') {
    const category = searchParams.get('category');
    const createdAfter = searchParams.get('createdAfter');
    const vendors = readLocalCollection('vendors').filter((vendor) =>
      (!category || vendor.category === category) &&
      (!createdAfter || (typeof vendor.createdAt === 'string' && Date.parse(vendor.createdAt) >= Date.parse(createdAfter))),
    );
    const result = queryLocalCollection('vendors', searchParams, vendors);
    return mockResponse({ data: result.rows, meta: { total: result.total, totalPages: result.totalPages } });
  }

  if (pathname === '/sales-targets/options' && method === 'GET') {
    return mockResponse({ data: { currentUserId: 'user-admin', members: readLocalCollection('members').map((member) => ({ userId: String(member.userId ?? member.id), name: String(member.name ?? 'Workspace member') })), departments: readLocalCollection('departments').map((department) => ({ id: String(department.id), name: String(department.name ?? 'Department') })) } });
  }
  if (pathname === '/sales-targets/forecast' && method === 'GET') {
    const targets = readLocalCollection('sales-targets');
    const targetAmount = targets.reduce((sum, target) => sum + Number(target.targetAmount ?? 0), 0);
    return mockResponse({ data: { targetAmount, weightedPipeline: 0, attainment: targetAmount ? 0 : 0, gap: targetAmount, targets: targets.map((target) => ({ id: String(target.id), name: String(target.name ?? 'Target'), targetAmount: Number(target.targetAmount ?? 0), weightedPipeline: 0, attainment: 0 })) } });
  }

  if (pathname === '/emails/smtp-settings' && method === 'GET') {
    const settings = readLocalCollection('email-settings')[0] ?? { configured: false, canManage: true, passwordConfigured: false };
    return mockResponse({ data: { ...settings, demo: true } });
  }
  if (pathname === '/emails/smtp-settings' && method === 'PATCH') {
    const current = readLocalCollection('email-settings')[0] ?? {};
    const { password, ...publicSettings } = { ...current, ...requestBody };
    const settings = { ...publicSettings, configured: Boolean(requestBody.host && requestBody.from), canManage: true, passwordConfigured: Boolean(password || current.passwordConfigured) };
    writeLocalCollection('email-settings', [settings]);
    return mockResponse({ data: { ...settings, demo: true } });
  }
  if (pathname === '/emails/smtp-settings/test' && method === 'POST') return mockResponse({ data: { success: true, message: 'Demo connection check completed locally; no email was sent.' } });

  if (pathname === '/notifications/preferences/push-config' && method === 'GET') return mockResponse({ data: { configured: false, publicKey: null } });
  if (pathname === '/notifications/preferences/push-subscriptions') return mockResponse({ data: { subscribed: false, supported: false }, success: true });
  if (pathname === '/notifications/preferences' && method === 'GET') return mockResponse({ data: readLocalCollection('notification-preferences')[0] ?? { emailEnabled: false, pushEnabled: false, activities: true, contracts: true, automation: true, security: true, billing: true } });
  if (pathname === '/notifications/preferences' && method === 'PATCH') {
    const settings = { ...(readLocalCollection('notification-preferences')[0] ?? { emailEnabled: false, pushEnabled: false, activities: true, contracts: true, automation: true, security: true, billing: true }), ...requestBody, pushEnabled: false };
    writeLocalCollection('notification-preferences', [settings]);
    return mockResponse({ data: settings });
  }
  if (pathname === '/storage/objects' && method === 'POST') {
    const file = init.body instanceof FormData ? init.body.get('file') : null;
    if (!file || typeof file === 'string' || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      return mockResponse({ error: { message: 'Choose a PNG, JPEG, or WebP image.' } }, 400, false);
    }
    const id = globalThis.crypto.randomUUID();
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Unable to read image.'));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      window.localStorage.setItem(localCollectionKey(`logo-${id}`), data);
    } catch {
      return mockResponse({ error: { message: 'The logo could not be saved in browser storage. Try a smaller image.' } }, 507, false);
    }
    return mockResponse({ data: { id, name: file.name } }, 201);
  }
  if (pathname.startsWith('/storage/objects/') && method === 'DELETE') {
    window.localStorage.removeItem(localCollectionKey(`logo-${decodeURIComponent(pathname.split('/').at(-1) ?? '')}`));
    return mockResponse({ success: true });
  }

  if (pathname === '/invoicing/customers' && method === 'GET') {
    return mockResponse({ data: {
      contacts: readLocalCollection('contacts').map((contact) => ({ id: String(contact.id), name: String(contact.name ?? ''), email: typeof contact.email === 'string' ? contact.email : null, phone: typeof contact.phone === 'string' ? contact.phone : null, type: 'contact' })),
      companies: readLocalCollection('companies').map((company) => ({ id: String(company.id), name: String(company.name ?? ''), email: typeof company.email === 'string' ? company.email : null, phone: typeof company.phone === 'string' ? company.phone : null, type: 'company' })),
    } });
  }
  if (pathname === '/invoicing/settings' && method === 'GET') {
    const stored = readLocalCollection('billing-settings')[0] ?? {};
    return mockResponse({ data: { currency: 'USD', currencyPrecision: 2, countryCode: 'US', taxSystem: 'GENERIC', registrationJurisdictionType: 'STATE', businessName: 'Studio North', businessEmail: null, businessPhone: null, businessAddress: null, gstin: null, registrationStateCode: null, invoicePrefix: 'INV', quotePrefix: 'QUO', receiptPrefix: 'REC', defaultDueDays: 30, defaultTaxRate: '0', defaultTerms: null, invoiceTemplate: 'modern', ...stored, workspaceLogoData: null } });
  }
  if (pathname === '/invoicing/settings' && method === 'PATCH') {
    const next = { ...(readLocalCollection('billing-settings')[0] ?? {}), ...requestBody };
    writeLocalCollection('billing-settings', [next]);
    return mockResponse({ data: { ...next, currency: next.currency ?? 'USD', currencyPrecision: next.currencyPrecision ?? 2, countryCode: next.countryCode ?? 'US', taxSystem: next.taxSystem ?? 'GENERIC', registrationJurisdictionType: next.registrationJurisdictionType ?? 'STATE', invoicePrefix: next.invoicePrefix ?? 'INV', quotePrefix: next.quotePrefix ?? 'QUO', receiptPrefix: next.receiptPrefix ?? 'REC', defaultDueDays: next.defaultDueDays ?? 30, defaultTaxRate: next.defaultTaxRate ?? '0', invoiceTemplate: next.invoiceTemplate ?? 'modern', workspaceLogoData: null } });
  }
  if (pathname === '/invoicing/dashboard' && method === 'GET') {
    const invoices = readLocalCollection('billing-invoices');
    const payments = readLocalCollection('billing-payments');
    const sum = (rows: LocalRecord[], key: string) => rows.reduce((total, row) => total + Number(row[key] ?? 0), 0);
    return mockResponse({ data: { currency: 'USD', invoices: invoices.length, invoiced: sum(invoices, 'grandTotal').toFixed(2), received: sum(payments, 'amount').toFixed(2), outstanding: sum(invoices, 'balanceDue').toFixed(2), overdueAmount: '0.00', overdueCount: 0, paidCount: invoices.filter((item) => item.paymentStatus === 'PAID').length, partiallyPaidCount: invoices.filter((item) => item.paymentStatus === 'PARTIALLY_PAID').length, unpaidCount: invoices.filter((item) => item.paymentStatus === 'UNPAID').length, monthlyRevenue: [], recentInvoices: invoices.slice(0, 5), recentPayments: payments.slice(0, 5) } });
  }
  if (pathname.startsWith('/settings/integrations/meta')) {
    if (method === 'GET') return mockResponse({ data: { configured: false, webhookUrl: null, whatsappConfigured: false, whatsappAppId: null, whatsappConfigurationId: null, whatsappGraphVersion: null, whatsappIntegrations: [], pages: [], pendingPages: [] } });
    return mockResponse({ data: { connected: false, demo: true, message: 'External integrations are disabled in this local-only workspace.' }, success: true });
  }

  if (pathname === '/reports/summary' && method === 'GET') {
    const leads = readLocalCollection('leads');
    const deals = readLocalCollection('deals');
    const activities = readLocalCollection('activities');
    const contacts = readLocalCollection('contacts');
    const companies = readLocalCollection('companies');
    const vendors = readLocalCollection('vendors');
    const automations = readLocalCollection('automations');
    const emails = readLocalCollection('emails');
    const invoices = readLocalCollection('billing-invoices');
    const members = readLocalCollection('members');
    const pipelines = readLocalCollection('pipelines');
    const auditLogs = readLocalCollection('audit-logs');
    const counts = (rows: LocalRecord[], key: string) => Object.entries(rows.reduce<Record<string, number>>((result, row) => { const value = String(row[key] ?? 'unknown'); result[value] = (result[value] ?? 0) + 1; return result; }, {})).map(([status, count]) => ({ status, count }));
    const valueByStatus = (rows: LocalRecord[], statusKey: string) => Object.entries(rows.reduce<Record<string, number>>((result, row) => { const status = String(row[statusKey] ?? 'unknown').toLowerCase(); result[status] = (result[status] ?? 0) + Number(row.value ?? row.grandTotal ?? 0); return result; }, {})).map(([status, value]) => ({ status, count: rows.filter((row) => String(row[statusKey] ?? 'unknown').toLowerCase() === status).length, value: value.toFixed(2) }));
    const openDeals = deals.filter((deal) => !['won', 'lost'].includes(String(deal.status ?? deal.stage ?? '').toLowerCase()));
    const wonDeals = deals.filter((deal) => String(deal.status ?? deal.stage ?? '').toLowerCase() === 'won');
    const openActivities = activities.filter((activity) => ['open', 'in_progress', 'todo'].includes(String(activity.status ?? '').toLowerCase()));
    const completedActivities = activities.filter((activity) => ['completed', 'done'].includes(String(activity.status ?? '').toLowerCase()));
    return mockResponse({ data: {
      generatedAt: new Date().toISOString(),
      metrics: { totalLeads: leads.filter((lead) => !lead.archived).length, openDeals: openDeals.length, openPipelineValue: openDeals.reduce((sum, deal) => sum + Number(deal.value ?? 0), 0).toFixed(2), wonRevenue: wonDeals.reduce((sum, deal) => sum + Number(deal.value ?? 0), 0).toFixed(2), openActivities: openActivities.length, completedActivities: completedActivities.length },
      leadsByStatus: counts(leads.filter((lead) => !lead.archived), 'status'),
      dealsByStatus: valueByStatus(deals.map((deal) => ({ ...deal, status: deal.status ?? (['won', 'lost'].includes(String(deal.stage ?? '').toLowerCase()) ? deal.stage : 'open') })), 'status'),
      activitiesByStatus: counts(activities, 'status'),
      moduleReports: {
        contactsByOwner: counts(contacts, 'owner'), companiesByStatus: counts(companies, 'status'),
        vendorsByStatus: counts(vendors, 'status'), automationsByStatus: counts(automations, 'status'),
        emailsByStatus: counts(emails, 'deliveryStatus'), invoicesByStatus: valueByStatus(invoices, 'status'),
        teamByRole: counts(members, 'role'), pipelinesByType: counts(pipelines, 'name'), auditByAction: counts(auditLogs, 'action'),
      },
    } });
  }

  // Search
  if (pathname === '/search') {
    const query = searchParams.get('q')?.trim().toLowerCase() ?? '';
    const searchable = [['leads', 'lead'], ['contacts', 'contact'], ['companies', 'company'], ['deals', 'deal'], ['vendors', 'vendor']] as const;
    const data = query.length < 2 ? [] : searchable.flatMap(([collection, type]) =>
      readLocalCollection(collection).flatMap((record) => {
        const title = typeof record.name === 'string' ? record.name : typeof record.title === 'string' ? record.title : '';
        const subtitle = [record.email, record.company, record.industry, record.category].find((value): value is string => typeof value === 'string') ?? '';
        if (!title || record.archived || !`${title} ${subtitle}`.toLowerCase().includes(query)) return [];
        return [{ id: String(record.id), type, module: collection, title, subtitle, href: `/${collection}?q=${encodeURIComponent(title)}` }];
      }),
    );
    return mockResponse({ data });
  }

  // Demo data
  if (pathname === '/demo-data/status') {
    const cleared = typeof window !== 'undefined' && window.localStorage.getItem(localCollectionKey('demo-cleared')) === 'true';
    return mockResponse({ data: { loaded: !cleared, cleared } });
  }

  if (pathname === '/demo-data/clear' && method === 'DELETE') {
    for (const name of ['leads', 'contacts', 'companies', 'deals', 'activities', 'tasks', 'vendors', 'contracts', 'sales-targets', 'automations', 'emails', 'notifications', 'audit-logs', 'billing-invoices', 'billing-products', 'billing-quotations', 'billing-payments', 'billing-receipts', 'billing-tax-profiles']) writeLocalCollection(name, []);
    if (typeof window !== 'undefined') window.localStorage.setItem(localCollectionKey('demo-cleared'), 'true');
    return mockResponse({ success: true, message: 'Sample data cleared locally' });
  }

  if (pathname === '/demo-data/load' && method === 'POST') {
    for (const name of Object.keys(localCollectionSeeds)) {
      try { window.localStorage.removeItem(localCollectionKey(name)); } catch { /* Browser storage is optional. */ }
    }
    if (typeof window !== 'undefined') window.localStorage.removeItem(localCollectionKey('demo-cleared'));
    return mockResponse({ success: true, message: 'Sample data loaded locally' });
  }

  if (pathname === '/demo-data/workspace' && method === 'PATCH') {
    try {
      const saved = sessionStorage.getItem('myr.organization');
      const organization = saved ? JSON.parse(saved) as LocalRecord : { ...MOCK_ORGANIZATION };
      const updated = { ...organization, ...requestBody };
      sessionStorage.setItem('myr.organization', JSON.stringify(updated));
      return mockResponse({ data: updated, success: true });
    } catch { return mockResponse({ data: requestBody, success: true }); }
  }
  if (pathname === '/demo-data/workspace' && method === 'DELETE') {
    if (requestBody.confirmation !== 'CLEAR WORKSPACE') return mockResponse({ error: { message: 'Type CLEAR WORKSPACE to confirm.' } }, 400, false);
    for (const name of ['leads', 'contacts', 'companies', 'deals', 'activities', 'tasks', 'vendors', 'contracts', 'sales-targets', 'automations', 'emails', 'notifications', 'audit-logs', 'billing-invoices', 'billing-products', 'billing-quotations', 'billing-payments', 'billing-receipts', 'billing-tax-profiles']) writeLocalCollection(name, []);
    return mockResponse({ success: true, message: 'Workspace records cleared locally.' });
  }

  // Automation
  if (pathname === '/automations' && method === 'GET') {
    const result = queryLocalCollection('automations', searchParams);
    return mockResponse({ data: result.rows, meta: { total: result.total, totalPages: result.totalPages } });
  }

  // Audit logs
  if (path.startsWith('/audit-logs') && method === 'GET') {
    const result = queryLocalCollection('audit-logs', searchParams);
    return mockResponse({ data: result.rows, meta: { total: result.total, totalPages: result.totalPages } });
  }

  const localRoute = genericLocalRoute(pathname, method, requestBody, searchParams);
  if (localRoute) return localRoute;

  // Default 404
  if (method === 'GET') return mockResponse({ data: [], items: [], results: [], total: 0, meta: { total: 0, totalPages: 1 } });
  return mockResponse({ data: requestBody, success: true });
}
