import {
  DailyTaskItem,
  LinkedInClientItem,
  MarketingCampaignItem,
  ProjectItem,
  TeamMemberItem,
  WorkspaceState,
} from '../types';
import { generateSafeId } from './erpLogic';

export interface BizMealsBlueprintBundle {
  projects: ProjectItem[];
  tasks: DailyTaskItem[];
  clients: LinkedInClientItem[];
  campaigns: MarketingCampaignItem[];
  skippedExistingCount: number;
}

function futureDate(daysFromNow: number): string {
  return new Date(Date.now() + daysFromNow * 86400000).toISOString().slice(0, 10);
}

function pickMember(
  members: TeamMemberItem[],
  preferredRoles: TeamMemberItem['role'][],
  fallbackIndex = 0
): TeamMemberItem | undefined {
  for (const role of preferredRoles) {
    const found = members.find((m) => m.role === role);
    if (found) return found;
  }
  return members[fallbackIndex] || members[0];
}

/**
 * Generates a complete, founder-ready BizMeals Startup Master Program with
 * 1 Master Program + 5 Linked Sub-Projects (Tech, Ops, Sales, Brand, HQ),
 * 10 starter tasks assigned across C-Suite AI Agents & real team members,
 * 3 Corporate B2B CRM accounts, and 2 launch marketing campaigns.
 * Idempotent: skips records already created by exact name.
 */
export function buildBizMealsStartupBlueprint(
  workspace: WorkspaceState,
  ownerId: string
): BizMealsBlueprintBundle {
  const existingProjectNames = new Set(
    workspace.projects.map((p) => p.name.trim().toLowerCase())
  );
  const existingClientCompanies = new Set(
    workspace.clients.map((c) => c.company.trim().toLowerCase())
  );
  const existingCampaignNames = new Set(
    workspace.campaigns.map((c) => c.name.trim().toLowerCase())
  );

  const members = workspace.teamMembers;
  const adminMember = pickMember(members, ['admin'], 0);
  const opsMember = pickMember(members, ['field_staff', 'ops_manager', 'employee'], 1);
  const creativeMember = pickMember(members, ['freelancer', 'marketing_manager'], 2);
  const marketingMember = pickMember(members, ['marketing_manager', 'freelancer'], 3);
  const financeMember = pickMember(members, ['employee', 'ops_manager', 'admin'], 4);

  const defaultAssigneeIds = members.slice(0, 4).map((m) => m.userId);

  const masterProjectId = generateSafeId('proj');
  const techSubId = generateSafeId('proj');
  const opsSubId = generateSafeId('proj');
  const salesSubId = generateSafeId('proj');
  const brandSubId = generateSafeId('proj');
  const hqSubId = generateSafeId('proj');

  const candidateProjects: ProjectItem[] = [
    {
      id: masterProjectId,
      name: 'BizMeals — Startup Master Launch Program',
      clientName: 'BizMeals HQ',
      category: 'internal_product',
      leadName: 'Nitya (CEO Agent)',
      status: 'active',
      budget: 50000,
      deadline: futureDate(60),
      description:
        'Master startup program uniting all 5 BizMeals sub-projects: Tech Ordering App (CTO), Cloud Kitchen & Delivery SOPs (COO), Corporate Subscriptions Sales (CSO), Launch Brand & Retention (CMO), and Compliance & Finance (CEO).',
      assignedUserIds: defaultAssigneeIds,
      sopSteps: [
        {
          id: generateSafeId('sop'),
          title: 'Weekly Monday Founder + Nitya Executive Board Review across all 5 sub-projects',
          ownerRole: 'Nitya · CEO',
          completed: true,
        },
        {
          id: generateSafeId('sop'),
          title: 'Lock MVP menu pricing, daily subscription tiers & corporate tasting box offer',
          ownerRole: 'Nitya · CEO & Kabir · CSO',
          completed: false,
        },
        {
          id: generateSafeId('sop'),
          title: 'Approve Kitchen Readiness Audit + Digital Ordering Sandbox before launch day',
          ownerRole: 'Meera · COO & Arjun · CTO',
          completed: false,
        },
        {
          id: generateSafeId('sop'),
          title: 'Publish first 30-day Client Satisfaction & Unit Economics Report',
          ownerRole: 'Nitya · CEO',
          completed: false,
        },
      ],
      ownerId,
    },
    {
      id: techSubId,
      name: '[BizMeals · Tech] Ordering App, Database & GitHub CI',
      clientName: 'BizMeals HQ (Sub-Project)',
      category: 'internal_product',
      leadName: 'Arjun (CTO Agent)',
      status: 'active',
      budget: 14000,
      deadline: futureDate(35),
      description:
        'Sub-project of BizMeals Master Launch: Corporate meal subscription ordering portal, Firestore/SQL order & menu schema, GitHub repository branch/PR workflow, and n8n WhatsApp order notifications.',
      assignedUserIds: [adminMember?.userId, financeMember?.userId].filter(Boolean) as string[],
      sopSteps: [
        {
          id: generateSafeId('sop'),
          title: 'Finalize Menu, Corporate Account, Subscription & Daily Dispatch database schema',
          ownerRole: 'Arjun · CTO',
          completed: false,
        },
        {
          id: generateSafeId('sop'),
          title: 'Set up GitHub repo protection, PR checklist & automated build checks',
          ownerRole: 'Arjun · CTO',
          completed: false,
        },
        {
          id: generateSafeId('sop'),
          title: 'Connect n8n webhook for automated morning kitchen prep count & delivery updates',
          ownerRole: 'Dev · Systems Builder',
          completed: false,
        },
      ],
      ownerId,
    },
    {
      id: opsSubId,
      name: '[BizMeals · Ops] Cloud Kitchen SOPs & Delivery Fleet',
      clientName: 'BizMeals HQ (Sub-Project)',
      category: 'field_operations',
      leadName: 'Meera (COO Agent)',
      status: 'active',
      budget: 12000,
      deadline: futureDate(25),
      description:
        'Sub-project of BizMeals Master Launch: Hygienic batch-cooking checklist, tamper-evident meal box labeling, 11:45 AM corporate delivery SLA, and daily WhatsApp dispatch proof.',
      assignedUserIds: [opsMember?.userId, adminMember?.userId].filter(Boolean) as string[],
      sopSteps: [
        {
          id: generateSafeId('sop'),
          title: '06:30 AM Fresh ingredient QA check & kitchen hygiene photo log',
          ownerRole: 'Meera · COO / Kitchen Lead',
          completed: false,
        },
        {
          id: generateSafeId('sop'),
          title: '10:30 AM Batch packaging, corporate label verification & insulated bag sealing',
          ownerRole: 'Field Ops',
          completed: false,
        },
        {
          id: generateSafeId('sop'),
          title: '12:00 PM Office drop-off photo proof & client coordinator WhatsApp confirmation',
          ownerRole: 'Delivery Fleet',
          completed: false,
        },
      ],
      ownerId,
    },
    {
      id: salesSubId,
      name: '[BizMeals · Sales] B2B Corporate Meal Subscriptions',
      clientName: 'BizMeals HQ (Sub-Project)',
      category: 'client_delivery',
      leadName: 'Kabir (CSO Agent)',
      status: 'active',
      budget: 8000,
      deadline: futureDate(30),
      description:
        'Sub-project of BizMeals Master Launch: Sign first 10 corporate office lunch accounts (30–150 employees each) via LinkedIn outreach, free HR tasting boxes, and monthly subscription contracts.',
      assignedUserIds: [marketingMember?.userId, adminMember?.userId].filter(Boolean) as string[],
      sopSteps: [
        {
          id: generateSafeId('sop'),
          title: 'Build target list of 50 tech parks, startups & clinics within 8 km delivery radius',
          ownerRole: 'Kabir · CSO',
          completed: false,
        },
        {
          id: generateSafeId('sop'),
          title: 'Deliver complimentary 5-meal HR/Admin Tasting Box with custom subscription quote',
          ownerRole: 'Kabir · CSO & Meera · COO',
          completed: false,
        },
        {
          id: generateSafeId('sop'),
          title: 'Close 30-day pilot contract & onboard office contact into WhatsApp daily menu group',
          ownerRole: 'Kabir · CSO',
          completed: false,
        },
      ],
      ownerId,
    },
    {
      id: brandSubId,
      name: '[BizMeals · Brand] Launch Identity, Reels & Retention',
      clientName: 'BizMeals HQ (Sub-Project)',
      category: 'marketing_launch',
      leadName: 'Ananya (CMO Agent)',
      status: 'active',
      budget: 9000,
      deadline: futureDate(28),
      description:
        'Sub-project of BizMeals Master Launch: Packaging sleeves, menu cards, behind-the-scenes hygiene reels, LinkedIn founder stories, and WhatsApp weekly feedback + referral loop.',
      assignedUserIds: [creativeMember?.userId, marketingMember?.userId].filter(Boolean) as string[],
      sopSteps: [
        {
          id: generateSafeId('sop'),
          title: 'Approve BizMeals box sleeve design, nutrition tags & QR feedback card',
          ownerRole: 'Ananya · CMO',
          completed: false,
        },
        {
          id: generateSafeId('sop'),
          title: 'Shoot 6 crisp kitchen freshness & corporate lunch unboxing reels',
          ownerRole: 'Creative Freelancer',
          completed: false,
        },
        {
          id: generateSafeId('sop'),
          title: 'Launch Friday WhatsApp rating poll & 1-click colleague referral offer',
          ownerRole: 'Ananya · CMO',
          completed: false,
        },
      ],
      ownerId,
    },
    {
      id: hqSubId,
      name: '[BizMeals · HQ] Compliance, Finance & Team Hiring',
      clientName: 'BizMeals HQ (Sub-Project)',
      category: 'internal_product',
      leadName: 'Nitya (CEO Agent)',
      status: 'planning',
      budget: 7000,
      deadline: futureDate(40),
      description:
        'Sub-project of BizMeals Master Launch: Food safety licenses (FSSAI/local health), vendor ingredient agreements, per-meal margin sheet, and freelancer/kitchen crew onboarding.',
      assignedUserIds: [adminMember?.userId, financeMember?.userId].filter(Boolean) as string[],
      sopSteps: [
        {
          id: generateSafeId('sop'),
          title: 'Verify FSSAI / food safety compliance & vendor freshness SLAs',
          ownerRole: 'Nitya · CEO',
          completed: false,
        },
        {
          id: generateSafeId('sop'),
          title: 'Track per-meal food cost, packaging cost & gross margin inside Google Sheets',
          ownerRole: 'Finance / Ops',
          completed: false,
        },
      ],
      ownerId,
    },
  ];

  const projectsToCreate = candidateProjects.filter(
    (p) => !existingProjectNames.has(p.name.trim().toLowerCase())
  );
  const skippedExistingCount = candidateProjects.length - projectsToCreate.length;
  const createdProjectIds = new Set(projectsToCreate.map((p) => p.id));

  const makeTask = (
    project: ProjectItem,
    title: string,
    assignee: TeamMemberItem | undefined,
    priority: DailyTaskItem['priority'],
    dueDays: number,
    guidance: string,
    workNotes: string
  ): DailyTaskItem => ({
    id: generateSafeId('task'),
    projectId: project.id,
    projectName: project.name,
    title,
    assigneeId: assignee?.userId || ownerId,
    assigneeName: assignee?.fullName || 'Operations Lead',
    assigneePhone: assignee?.whatsappPhone || '+14155550101',
    priority,
    status: 'assigned',
    dueDate: futureDate(dueDays),
    workNotes,
    guidance,
    followupCount: 0,
    ownerId,
  });

  const tasks: DailyTaskItem[] = [];
  const pMap = new Map(projectsToCreate.map((p) => [p.id, p]));

  if (createdProjectIds.has(techSubId)) {
    const p = pMap.get(techSubId)!;
    tasks.push(
      makeTask(
        p,
        '[CTO · Arjun] Draft BizMeals Subscription & Daily Order Database Schema',
        adminMember,
        'urgent',
        4,
        'Define collections/tables for corporateAccounts, mealPlans, weeklyMenus, dailyOrders, and deliveryProofs with clean indexing.',
        'Coordinated by Nitya (CEO) & Arjun (CTO)'
      ),
      makeTask(
        p,
        '[CTO · Arjun] Configure GitHub Repo, Branch Protection & n8n Order Webhook Spec',
        financeMember,
        'high',
        7,
        'Create PR review template, environment secret checklist (.env.example), and n8n webhook payload spec for morning kitchen totals.',
        'Coordinated by Arjun (CTO) & Dev (Systems Builder)'
      )
    );
  }

  if (createdProjectIds.has(opsSubId)) {
    const p = pMap.get(opsSubId)!;
    tasks.push(
      makeTask(
        p,
        '[COO · Meera] Run Cloud Kitchen Dry-Run & Packaging Temperature Test',
        opsMember,
        'urgent',
        3,
        'Pack 15 sample corporate meal boxes, verify tamper-evident seals, test thermal retention at 60 mins, and upload verification photos.',
        'Coordinated by Meera (COO)'
      ),
      makeTask(
        p,
        '[COO · Meera] Map 3 Corporate Delivery Routes for 11:45 AM Guaranteed Drop',
        opsMember,
        'high',
        5,
        'Cluster target office parks within 8 km into 3 timed rider loops with backup buffer and WhatsApp proof check-in.',
        'Coordinated by Meera (COO)'
      )
    );
  }

  if (createdProjectIds.has(salesSubId)) {
    const p = pMap.get(salesSubId)!;
    tasks.push(
      makeTask(
        p,
        '[CSO · Kabir] Book 5 Corporate HR Tasting Box Demos via LinkedIn',
        marketingMember,
        'high',
        4,
        'Reach out to 25 Admin/HR heads in nearby tech parks offering a complimentary 5-box executive lunch tasting with zero obligation.',
        'Coordinated by Kabir (CSO)'
      ),
      makeTask(
        p,
        '[CSO · Kabir] Prepare BizMeals 30-Day Corporate Subscription Proposal Deck',
        marketingMember,
        'medium',
        6,
        'Include Veg/High-Protein weekly rotating menus, hygiene guarantees, volume pricing tiers (25 / 50 / 100 meals), and GST invoice terms.',
        'Coordinated by Kabir (CSO) & Nitya (CEO)'
      )
    );
  }

  if (createdProjectIds.has(brandSubId)) {
    const p = pMap.get(brandSubId)!;
    tasks.push(
      makeTask(
        p,
        '[CMO · Ananya] Design BizMeals Box Sleeve, Nutrition Label & QR Feedback Card',
        creativeMember,
        'high',
        5,
        'Create clean, appetizing packaging sleeve highlighting freshness time-stamp, calorie/protein macros, and a QR code to rate the meal in 10 seconds.',
        'Coordinated by Ananya (CMO)'
      ),
      makeTask(
        p,
        '[CMO · Ananya] Produce 3 Short Kitchen Freshness & Unboxing Reels',
        creativeMember,
        'medium',
        8,
        'Shoot 20-second crisp vertical reels showing morning fresh prep, sealed hygienic boxes, and office team unboxing.',
        'Coordinated by Ananya (CMO)'
      )
    );
  }

  if (createdProjectIds.has(hqSubId)) {
    const p = pMap.get(hqSubId)!;
    tasks.push(
      makeTask(
        p,
        '[CEO · Nitya] Build Per-Meal Unit Economics & Monthly Break-Even Sheet',
        financeMember,
        'high',
        4,
        'Calculate ingredient cost, eco-packaging, delivery cost, and net margin per meal across 50, 150, and 400 daily corporate subscriptions.',
        'Coordinated by Nitya (CEO)'
      ),
      makeTask(
        p,
        '[CEO · Nitya] Generate Self-Onboarding Invite Links for Kitchen & Delivery Crew',
        adminMember,
        'medium',
        5,
        'Use HR & Onboarding to send self-onboarding links so every rider and kitchen coordinator gets scoped Employee Portal SOP access.',
        'Coordinated by Nitya (CEO) & Meera (COO)'
      )
    );
  }

  const candidateClients: LinkedInClientItem[] = [
    {
      id: generateSafeId('cli'),
      name: 'Rohan Deshpande (VP People Ops)',
      company: 'TechPark Solutions',
      linkedinUrl: 'https://linkedin.com/in/rohan-techpark',
      whatsappPhone: '+919820112233',
      email: 'rohan@techparksolutions.example',
      stage: 'proposal',
      monthlyValue: 4800,
      nextFollowUp: futureDate(2),
      notes: 'Requested 60-meal daily corporate lunch pilot + Friday executive snack boxes.',
      ownerId,
    },
    {
      id: generateSafeId('cli'),
      name: 'Sneha Kulkarni (Office Admin Lead)',
      company: 'FinBridge Workspace',
      linkedinUrl: 'https://linkedin.com/in/sneha-finbridge',
      whatsappPhone: '+919820445566',
      email: 'sneha@finbridge.example',
      stage: 'qualified',
      monthlyValue: 3200,
      nextFollowUp: futureDate(3),
      notes: 'Interested in BizMeals high-protein subscription boxes for 40 team members.',
      ownerId,
    },
    {
      id: generateSafeId('cli'),
      name: 'Dr. Karthik Menon (Operations Head)',
      company: 'MedCore Clinics',
      linkedinUrl: 'https://linkedin.com/in/karthik-medcore',
      whatsappPhone: '+919820778899',
      email: 'karthik@medcore.example',
      stage: 'outreach',
      monthlyValue: 6500,
      nextFollowUp: futureDate(4),
      notes: 'Multi-shift hygienic staff meal subscription opportunity across 2 clinic branches.',
      ownerId,
    },
  ];

  const clients = candidateClients.filter(
    (c) => !existingClientCompanies.has(c.company.trim().toLowerCase())
  );

  const candidateCampaigns: MarketingCampaignItem[] = [
    {
      id: generateSafeId('cmp'),
      name: 'BizMeals Free Corporate Tasting Box — LinkedIn Outreach',
      channel: 'linkedin_outreach',
      status: 'active',
      budget: 1800,
      leadsGenerated: 14,
      ownerName: 'Kabir (CSO) & Ananya (CMO)',
      ownerId,
    },
    {
      id: generateSafeId('cmp'),
      name: 'BizMeals Office Colleague Referral & WhatsApp Club',
      channel: 'whatsapp_broadcast',
      status: 'planned',
      budget: 900,
      leadsGenerated: 6,
      ownerName: 'Ananya (CMO)',
      ownerId,
    },
  ];

  const campaigns = candidateCampaigns.filter(
    (c) => !existingCampaignNames.has(c.name.trim().toLowerCase())
  );

  return {
    projects: projectsToCreate,
    tasks,
    clients,
    campaigns,
    skippedExistingCount,
  };
}
