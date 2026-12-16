import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  ClientPortalRecord,
  DailyTaskItem,
  LinkedInClientItem,
  MarketingCampaignItem,
  OnboardingInviteItem,
  ProjectItem,
  ProjectMilestone,
  SopStep,
  TeamMemberItem,
  WorkspaceSettings,
  WorkspaceState,
} from '../types';
import { normalizeWorkspaceSettings } from '../utils/erpLogic';
import { createInitialSeedWorkspace } from '../utils/seedData';

export async function checkIsUserAdmin(uid: string, email?: string | null): Promise<boolean> {
  if (email && email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function loadWorkspaceFromFirestore(
  uid: string,
  isAdmin: boolean
): Promise<WorkspaceState> {
  const empty: WorkspaceState = {
    projects: [],
    tasks: [],
    clients: [],
    campaigns: [],
    teamMembers: [],
    invites: [],
  };

  try {
    const projectsQ = isAdmin
      ? query(collection(db, 'projects'), limit(50))
      : query(collection(db, 'projects'), where('assignedUserIds', 'array-contains', uid), limit(50));
    const tasksQ = isAdmin
      ? query(collection(db, 'tasks'), limit(50))
      : query(collection(db, 'tasks'), where('assigneeId', '==', uid), limit(50));
    const teamQ = isAdmin
      ? query(collection(db, 'teamMembers'), limit(50))
      : query(collection(db, 'teamMembers'), where('userId', '==', uid), limit(10));

    const [projSnap, taskSnap, teamSnap] = await Promise.all([
      getDocs(projectsQ),
      getDocs(tasksQ),
      getDocs(teamQ),
    ]);

    empty.projects = projSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ProjectItem, 'id'>),
    }));
    empty.tasks = taskSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<DailyTaskItem, 'id'>),
    }));
    empty.teamMembers = teamSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<TeamMemberItem, 'id'>),
    }));

    if (isAdmin) {
      const [clientSnap, campSnap, invSnap] = await Promise.all([
        getDocs(query(collection(db, 'clients'), limit(50))),
        getDocs(query(collection(db, 'campaigns'), limit(50))),
        getDocs(query(collection(db, 'onboardingInvites'), limit(50))),
      ]);
      empty.clients = clientSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LinkedInClientItem, 'id'>),
      }));
      empty.campaigns = campSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MarketingCampaignItem, 'id'>),
      }));
      empty.invites = invSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<OnboardingInviteItem, 'id'>),
      }));
    }

    return empty;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'workspace');
  }
}

export function subscribeWorkspaceRealtime(
  uid: string,
  isAdmin: boolean,
  onPatch: (patch: Partial<WorkspaceState>) => void
): () => void {
  const unsubs: Array<() => void> = [];

  const projectsQ = isAdmin
    ? query(collection(db, 'projects'), limit(50))
    : query(collection(db, 'projects'), where('assignedUserIds', 'array-contains', uid), limit(50));
  const tasksQ = isAdmin
    ? query(collection(db, 'tasks'), limit(50))
    : query(collection(db, 'tasks'), where('assigneeId', '==', uid), limit(50));
  const teamQ = isAdmin
    ? query(collection(db, 'teamMembers'), limit(50))
    : query(collection(db, 'teamMembers'), where('userId', '==', uid), limit(10));

  unsubs.push(
    onSnapshot(
      projectsQ,
      (snap) => {
        onPatch({
          projects: snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ProjectItem, 'id'>),
          })),
        });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'projects')
    )
  );

  unsubs.push(
    onSnapshot(
      tasksQ,
      (snap) => {
        onPatch({
          tasks: snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<DailyTaskItem, 'id'>),
          })),
        });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'tasks')
    )
  );

  unsubs.push(
    onSnapshot(
      teamQ,
      (snap) => {
        onPatch({
          teamMembers: snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<TeamMemberItem, 'id'>),
          })),
        });
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'teamMembers')
    )
  );

  if (isAdmin) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'clients'), limit(50)),
        (snap) => {
          onPatch({
            clients: snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<LinkedInClientItem, 'id'>),
            })),
          });
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'clients')
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'campaigns'), limit(50)),
        (snap) => {
          onPatch({
            campaigns: snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<MarketingCampaignItem, 'id'>),
            })),
          });
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'campaigns')
      )
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'onboardingInvites'), limit(50)),
        (snap) => {
          onPatch({
            invites: snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<OnboardingInviteItem, 'id'>),
            })),
          });
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'onboardingInvites')
      )
    );
  }

  return () => {
    for (const unsub of unsubs) {
      unsub();
    }
  };
}

export async function seedSampleDataToFirestore(ownerId: string): Promise<WorkspaceState> {
  const seed = createInitialSeedWorkspace(ownerId);
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  for (const member of seed.teamMembers) {
    const { id, ...rest } = member;
    batch.set(doc(db, 'teamMembers', id), {
      ...rest,
      createdAt: ts,
      updatedAt: ts,
    });
  }
  for (const inv of seed.invites) {
    const { id, ...rest } = inv;
    batch.set(doc(db, 'onboardingInvites', id), {
      ...rest,
      createdAt: ts,
      updatedAt: ts,
    });
  }
  for (const proj of seed.projects) {
    const { id, ...rest } = proj;
    batch.set(doc(db, 'projects', id), {
      ...rest,
      ownerId,
      createdAt: ts,
      updatedAt: ts,
    });
  }
  for (const client of seed.clients) {
    const { id, ...rest } = client;
    batch.set(doc(db, 'clients', id), {
      ...rest,
      ownerId,
      createdAt: ts,
      updatedAt: ts,
    });
  }
  for (const camp of seed.campaigns) {
    const { id, ...rest } = camp;
    batch.set(doc(db, 'campaigns', id), {
      ...rest,
      ownerId,
      createdAt: ts,
      updatedAt: ts,
    });
  }

  try {
    await batch.commit();
    // Create tasks in a second batch so exists(/projects/{projectId}) passes cleanly
    const taskBatch = writeBatch(db);
    for (const task of seed.tasks) {
      const { id, ...rest } = task;
      taskBatch.set(doc(db, 'tasks', id), {
        ...rest,
        ownerId,
        createdAt: ts,
        updatedAt: ts,
      });
    }
    await taskBatch.commit();
    return seed;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed_workspace');
  }
}

export async function createProjectDoc(project: ProjectItem): Promise<void> {
  const { id, ...rest } = project;
  try {
    await setDoc(doc(db, 'projects', id), {
      ...rest,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `projects/${id}`);
  }
}

export async function updateProjectSopSteps(projectId: string, sopSteps: SopStep[]): Promise<void> {
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      sopSteps,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${projectId}`);
  }
}

export async function updateProjectMilestones(
  projectId: string,
  milestones: ProjectMilestone[]
): Promise<void> {
  const sanitized = milestones.slice(0, 30).map((m) => ({
    id: m.id,
    title: m.title,
    dueDate: m.dueDate,
    status: m.status,
    ...(m.ownerName ? { ownerName: m.ownerName } : {}),
    ...(m.notes ? { notes: m.notes } : {}),
  }));
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      milestones: sanitized,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${projectId}`);
  }
}

export async function updateProjectStatus(
  projectId: string,
  status: ProjectItem['status']
): Promise<void> {
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${projectId}`);
  }
}

export async function updateProjectFields(
  projectId: string,
  updates: Partial<
    Pick<
      ProjectItem,
      | 'name'
      | 'clientName'
      | 'category'
      | 'status'
      | 'leadName'
      | 'budget'
      | 'deadline'
      | 'description'
      | 'assignedUserIds'
    >
  >
): Promise<void> {
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `projects/${projectId}`);
  }
}

export async function deleteProjectDoc(projectId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `projects/${projectId}`);
  }
}

export async function createTaskDoc(task: DailyTaskItem): Promise<void> {
  const { id, ...rest } = task;
  const payload: Record<string, unknown> = {
    title: rest.title,
    projectId: rest.projectId,
    projectName: rest.projectName,
    assigneeId: rest.assigneeId,
    assigneeName: rest.assigneeName,
    assigneePhone: rest.assigneePhone,
    priority: rest.priority,
    status: rest.status,
    dueDate: rest.dueDate,
    workNotes: rest.workNotes,
    ownerId: rest.ownerId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (rest.guidance) payload.guidance = rest.guidance;
  if (rest.guidanceUrl) payload.guidanceUrl = rest.guidanceUrl;
  if (rest.completionNotes) payload.completionNotes = rest.completionNotes;
  if (rest.deliverableUrl) payload.deliverableUrl = rest.deliverableUrl;
  if (rest.completedBy) payload.completedBy = rest.completedBy;
  if (rest.completedAt) payload.completedAt = rest.completedAt;
  if (typeof rest.followupCount === 'number') payload.followupCount = rest.followupCount;
  if (rest.whatsappSentAt) payload.whatsappSentAt = rest.whatsappSentAt;
  try {
    await setDoc(doc(db, 'tasks', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `tasks/${id}`);
  }
}

export async function updateTaskFields(
  taskId: string,
  fields: Partial<
    Pick<
      DailyTaskItem,
      | 'title'
      | 'projectName'
      | 'assigneeId'
      | 'assigneeName'
      | 'assigneePhone'
      | 'priority'
      | 'dueDate'
      | 'status'
      | 'workNotes'
      | 'guidance'
      | 'guidanceUrl'
      | 'completionNotes'
      | 'deliverableUrl'
      | 'completedBy'
      | 'completedAt'
      | 'followupCount'
      | 'whatsappSentAt'
    >
  >
): Promise<void> {
  const sanitized: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined) {
      sanitized[k] = v;
    }
  }
  try {
    await updateDoc(doc(db, 'tasks', taskId), sanitized);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tasks/${taskId}`);
  }
}

export async function deleteTaskDoc(taskId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tasks/${taskId}`);
  }
}

export async function createClientDoc(client: LinkedInClientItem): Promise<void> {
  const { id, ...rest } = client;
  try {
    await setDoc(doc(db, 'clients', id), {
      ...rest,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `clients/${id}`);
  }
}

export async function updateClientStage(
  clientId: string,
  stage: LinkedInClientItem['stage']
): Promise<void> {
  try {
    await updateDoc(doc(db, 'clients', clientId), {
      stage,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `clients/${clientId}`);
  }
}

export async function updateClientFields(
  clientId: string,
  updates: Partial<
    Pick<
      LinkedInClientItem,
      | 'name'
      | 'company'
      | 'linkedinUrl'
      | 'whatsappPhone'
      | 'email'
      | 'stage'
      | 'monthlyValue'
      | 'nextFollowUp'
      | 'notes'
    >
  >
): Promise<void> {
  try {
    await updateDoc(doc(db, 'clients', clientId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `clients/${clientId}`);
  }
}

export async function deleteClientDoc(clientId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'clients', clientId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `clients/${clientId}`);
  }
}

export async function createCampaignDoc(campaign: MarketingCampaignItem): Promise<void> {
  const { id, ...rest } = campaign;
  try {
    await setDoc(doc(db, 'campaigns', id), {
      ...rest,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `campaigns/${id}`);
  }
}

export async function updateCampaignFields(
  campaignId: string,
  updates: Partial<
    Pick<MarketingCampaignItem, 'name' | 'channel' | 'status' | 'budget' | 'leadsGenerated' | 'ownerName'>
  >
): Promise<void> {
  try {
    await updateDoc(doc(db, 'campaigns', campaignId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `campaigns/${campaignId}`);
  }
}

export async function deleteCampaignDoc(campaignId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'campaigns', campaignId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `campaigns/${campaignId}`);
  }
}

export async function createTeamMemberDoc(member: TeamMemberItem): Promise<void> {
  const { id, ...rest } = member;
  const payload: Record<string, unknown> = {
    userId: rest.userId,
    fullName: rest.fullName,
    email: rest.email,
    whatsappPhone: rest.whatsappPhone,
    role: rest.role,
    department: rest.department,
    engagementType: rest.engagementType,
    skills: rest.skills,
    rateLabel: rest.rateLabel,
    linkedinOrPortfolio: rest.linkedinOrPortfolio,
    status: rest.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (rest.inviteId) {
    payload.inviteId = rest.inviteId;
  }
  try {
    await setDoc(doc(db, 'teamMembers', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `teamMembers/${id}`);
  }
}

export async function updateTeamMemberRoleAndStatus(
  memberId: string,
  updates: Partial<
    Pick<
      TeamMemberItem,
      | 'fullName'
      | 'email'
      | 'whatsappPhone'
      | 'role'
      | 'status'
      | 'department'
      | 'engagementType'
      | 'skills'
      | 'rateLabel'
      | 'linkedinOrPortfolio'
    >
  >
): Promise<void> {
  try {
    await updateDoc(doc(db, 'teamMembers', memberId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `teamMembers/${memberId}`);
  }
}

export async function createInviteDoc(invite: OnboardingInviteItem): Promise<void> {
  const { id, ...rest } = invite;
  try {
    await setDoc(doc(db, 'onboardingInvites', id), {
      token: rest.token,
      role: rest.role,
      department: rest.department,
      engagementType: rest.engagementType,
      status: 'open',
      createdBy: rest.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `onboardingInvites/${id}`);
  }
}

export async function revokeInviteDoc(inviteId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'onboardingInvites', inviteId), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `onboardingInvites/${inviteId}`);
  }
}

export async function fetchOpenInviteById(inviteId: string): Promise<OnboardingInviteItem | null> {
  try {
    const snap = await getDoc(doc(db, 'onboardingInvites', inviteId));
    if (!snap.exists()) return null;
    return {
      id: snap.id,
      ...(snap.data() as Omit<OnboardingInviteItem, 'id'>),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `onboardingInvites/${inviteId}`);
  }
}

export async function redeemInviteAtomically(
  inviteId: string,
  uid: string,
  member: Omit<TeamMemberItem, 'id'>
): Promise<void> {
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  batch.set(doc(db, 'teamMembers', uid), {
    userId: uid,
    fullName: member.fullName,
    email: member.email,
    whatsappPhone: member.whatsappPhone,
    role: member.role,
    department: member.department,
    engagementType: member.engagementType,
    skills: member.skills,
    rateLabel: member.rateLabel,
    linkedinOrPortfolio: member.linkedinOrPortfolio,
    status: 'active',
    inviteId,
    createdAt: ts,
    updatedAt: ts,
  });

  batch.update(doc(db, 'onboardingInvites', inviteId), {
    status: 'redeemed',
    candidateName: member.fullName,
    candidateEmail: member.email,
    redeemedByUid: uid,
    updatedAt: ts,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `onboardingInvites/${inviteId}`);
  }
}

export async function loadWorkspaceSettingsDoc(): Promise<WorkspaceSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'workspaceSettings', 'default'));
    if (!snap.exists()) return null;
    return normalizeWorkspaceSettings(snap.data() as Partial<WorkspaceSettings>);
  } catch {
    return null;
  }
}

export async function saveWorkspaceSettingsDoc(
  ownerId: string,
  settings: WorkspaceSettings
): Promise<void> {
  const ref = doc(db, 'workspaceSettings', 'default');
  const normalized = normalizeWorkspaceSettings(settings);
  const cleanPayload = {
    businessName: normalized.businessName,
    currencyCode: normalized.currencyCode,
    adminWhatsappPhone: normalized.adminWhatsappPhone,
    workspaceMode: normalized.workspaceMode,
    visibleModules: normalized.visibleModules,
    whatsappGreeting: normalized.whatsappGreeting,
    whatsappFooter: normalized.whatsappFooter,
    workTemplates: normalized.workTemplates.map((t) => ({
      id: t.id,
      name: t.name,
      titlePrefix: t.titlePrefix,
      defaultPriority: t.defaultPriority,
      guidance: t.guidance,
      ...(t.guidanceUrl ? { guidanceUrl: t.guidanceUrl } : {}),
    })),
  };

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        ...cleanPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...cleanPayload,
        ownerId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'workspaceSettings/default');
  }
}

function serializeClientPortalPayload(record: ClientPortalRecord): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    token: record.token,
    projectId: record.projectId,
    businessName: record.businessName,
    projectName: record.projectName,
    clientName: record.clientName,
    projectStatus: record.projectStatus,
    leadName: record.leadName,
    deadline: record.deadline,
    description: record.description,
    milestones: record.milestones.slice(0, 30),
    sopCompleted: record.sopCompleted,
    sopTotal: record.sopTotal,
    completedDeliverables: record.completedDeliverables.slice(0, 40),
    showTeamNames: record.showTeamNames,
    active: record.active,
    label: record.label,
    ownerId: record.ownerId,
    createdAtIso: record.createdAtIso,
    updatedAtIso: record.updatedAtIso,
  };
  if (record.expiresAtIso) {
    payload.expiresAtIso = record.expiresAtIso;
  }
  return payload;
}

export async function listClientPortalsForAdmin(): Promise<ClientPortalRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'clientPortals'), limit(50)));
    return snap.docs.map((d) => d.data() as ClientPortalRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'clientPortals');
  }
}

export async function createClientPortalDoc(record: ClientPortalRecord): Promise<void> {
  try {
    await setDoc(doc(db, 'clientPortals', record.token), {
      ...serializeClientPortalPayload(record),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `clientPortals/${record.token}`);
  }
}

export async function updateClientPortalDoc(record: ClientPortalRecord): Promise<void> {
  const payload = serializeClientPortalPayload(record);
  delete payload.token;
  delete payload.projectId;
  delete payload.ownerId;
  delete payload.createdAtIso;
  try {
    await updateDoc(doc(db, 'clientPortals', record.token), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `clientPortals/${record.token}`);
  }
}

export async function revokeClientPortalDoc(token: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'clientPortals', token), {
      active: false,
      updatedAtIso: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `clientPortals/${token}`);
  }
}

export function subscribeClientPortalByToken(
  token: string,
  onData: (record: ClientPortalRecord | null) => void,
  onError?: (err: unknown) => void
): () => void {
  return onSnapshot(
    doc(db, 'clientPortals', token),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as ClientPortalRecord);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

