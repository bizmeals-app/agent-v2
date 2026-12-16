import { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Bot,
  Briefcase,
  ClipboardCheck,
  FolderKanban,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  Settings,
  UserCheck,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import {
  auth,
  signInWithGoogleWorkspace,
  signOutWorkspace,
  subscribeAuth,
} from './firebase';
import {
  checkIsUserAdmin,
  createCampaignDoc,
  createClientDoc,
  createClientPortalDoc,
  createInviteDoc,
  createProjectDoc,
  createTaskDoc,
  createTeamMemberDoc,
  deleteCampaignDoc,
  deleteClientDoc,
  deleteProjectDoc,
  deleteTaskDoc,
  fetchOpenInviteById,
  listClientPortalsForAdmin,
  loadWorkspaceFromFirestore,
  loadWorkspaceSettingsDoc,
  redeemInviteAtomically,
  revokeClientPortalDoc,
  revokeInviteDoc,
  saveWorkspaceSettingsDoc,
  seedSampleDataToFirestore,
  subscribeWorkspaceRealtime,
  updateCampaignFields,
  updateClientFields,
  updateClientPortalDoc,
  updateClientStage,
  updateProjectFields,
  updateProjectMilestones,
  updateProjectSopSteps,
  updateProjectStatus,
  updateTaskFields,
  updateTeamMemberRoleAndStatus,
} from './services/firestoreService';
import {
  AdminModule,
  AutomationFlow,
  AutomationRunLog,
  AutomationTriggerType,
  ClientPortalRecord,
  DailyTaskItem,
  InboundN8nEvent,
  LinkedInClientItem,
  MarketingCampaignItem,
  OnboardingInviteItem,
  PortalMode,
  ProjectItem,
  ProjectMilestone,
  SopStep,
  TeamMemberItem,
  WorkspaceSettings,
  WorkspaceState,
} from './types';
import {
  createDefaultWorkspaceSettings,
  generateSafeId,
  isModuleVisibleInNav,
  normalizeWorkspaceSettings,
} from './utils/erpLogic';
import {
  buildClientPortalSnapshot,
  computeExpiryIso,
  evaluatePortalAccess,
  generateSecurePortalToken,
  PortalExpiryOption,
} from './utils/clientPortalLogic';
import {
  AgentActionExecutionResult,
  buildFullWorkspaceContextForAgent,
  detectUnrecordedActionIntent,
  normalizeAndPlanAgentActions,
  PlannedAgentBundle,
  RawAgentToolCall,
} from './utils/aiAgentExecutor';
import {
  buildEventPayload,
  createDefaultAutomationFlows,
  findMatchingActiveFlows,
} from './utils/n8nAutomation';
import {
  AgentInstructionDoc,
  buildAgentSystemOverlay,
  createDefaultExecutiveTeamState,
  ExecutiveAgentId,
  ExecutiveAgentProfile,
  ExecutiveTeamState,
  getAgentById,
  normalizeExecutiveTeamState,
} from './utils/aiExecutiveTeam';
import { buildBizMealsStartupBlueprint } from './utils/bizmealsBlueprint';
import { BroadcastBatchRecord } from './utils/whatsappBroadcast';
import { createInitialSeedWorkspace } from './utils/seedData';
import { AiAgentDrawer, SplitPaneSide, SplitPaneWidth } from './components/AiAgentDrawer';
import { AiAssistantView } from './components/AiAssistantView';
import {
  AgentChatMessage,
  SharedAiAgentController,
} from './components/AiProjectManagerPanel';
import { AutomationsN8nView } from './components/AutomationsN8nView';
import { CandidateOnboardingPortal } from './components/CandidateOnboardingPortal';
import { ClientMilestonePortalView } from './components/ClientMilestonePortalView';
import { ClientReportModal } from './components/ClientReportModal';
import { ClientsMarketingView } from './components/ClientsMarketingView';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { DailyWorkWhatsAppView } from './components/DailyWorkWhatsAppView';
import { EmployeePortalView } from './components/EmployeePortalView';
import { ErrorBoundary, GoogleSignInButton } from './components/GoogleSignInButton';
import { HrOnboardingView } from './components/HrOnboardingView';
import { LoginGateView, OperatorSessionUser } from './components/LoginGateView';
import {
  GoogleWorkspaceSuiteView,
  WorkspaceLaunchTarget,
} from './components/GoogleWorkspaceSuiteView';
import { OverviewView } from './components/OverviewView';
import { ProjectsSopView } from './components/ProjectsSopView';
import { WorkspaceSettingsView } from './components/WorkspaceSettingsView';
import {
  apiFetch,
  parseJsonResponse,
  registerFirebaseTokenProvider,
  setOperatorSessionToken,
} from './utils/apiClient';

const SETTINGS_STORAGE_KEY = 'opspulse_workspace_settings_v1';
const WORKSPACE_STORAGE_KEY = 'opspulse_workspace_state_v1';
const AUTOMATIONS_FLOWS_KEY = 'opspulse_automations_flows_v1';
const AUTOMATIONS_LOGS_KEY = 'opspulse_automations_logs_v1';
const AI_SPLIT_LAYOUT_KEY = 'opspulse_ai_split_layout_v1';
const EXECUTIVE_TEAM_STORAGE_KEY = 'opspulse_executive_team_v1';
const CLIENT_PORTALS_STORAGE_KEY = 'opspulse_client_portals_v1';

function loadInitialClientPortals(): ClientPortalRecord[] {
  try {
    const raw = window.localStorage.getItem(CLIENT_PORTALS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as ClientPortalRecord[];
    }
  } catch {
    // ignore corrupted local storage
  }
  return [];
}

function loadInitialExecutiveTeam(): ExecutiveTeamState {
  try {
    const raw = window.localStorage.getItem(EXECUTIVE_TEAM_STORAGE_KEY);
    if (raw) {
      return normalizeExecutiveTeamState(JSON.parse(raw) as Partial<ExecutiveTeamState>);
    }
  } catch {
    // ignore corrupted local storage
  }
  return createDefaultExecutiveTeamState();
}

interface SplitLayoutPrefs {
  open: boolean;
  side: SplitPaneSide;
  width: SplitPaneWidth;
}

function loadInitialSplitLayout(): SplitLayoutPrefs {
  try {
    const raw = window.localStorage.getItem(AI_SPLIT_LAYOUT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SplitLayoutPrefs>;
      return {
        open: Boolean(parsed.open),
        side: parsed.side === 'left' ? 'left' : 'right',
        width:
          parsed.width === 'compact' || parsed.width === 'wide' ? parsed.width : 'balanced',
      };
    }
  } catch {
    // ignore storage errors
  }
  return { open: false, side: 'right', width: 'balanced' };
}

function loadInitialAutomationFlows(): AutomationFlow[] {
  const defaults = createDefaultAutomationFlows();
  try {
    const raw = window.localStorage.getItem(AUTOMATIONS_FLOWS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        const stored = parsed as AutomationFlow[];
        const socialDefault = defaults.find((d) => d.id === 'auto_social_30day_publisher');
        if (
          socialDefault &&
          !window.localStorage.getItem('opspulse_social_flow_seeded_v1') &&
          !stored.some((f) => f.id === socialDefault.id)
        ) {
          window.localStorage.setItem('opspulse_social_flow_seeded_v1', '1');
          return [socialDefault, ...stored];
        }
        return stored;
      }
    }
  } catch {
    // ignore storage errors
  }
  return defaults;
}

function loadInitialAutomationLogs(): AutomationRunLog[] {
  try {
    const raw = window.localStorage.getItem(AUTOMATIONS_LOGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return (parsed as AutomationRunLog[]).slice(0, 40);
      }
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function loadInitialLocalWorkspace(): WorkspaceState {
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
      if (
        parsed &&
        Array.isArray(parsed.projects) &&
        Array.isArray(parsed.tasks) &&
        Array.isArray(parsed.teamMembers) &&
        Array.isArray(parsed.clients)
      ) {
        const seedDefaults = createInitialSeedWorkspace('demo_admin');
        const hydratedProjects = parsed.projects.map((proj) => {
          if (proj.milestones !== undefined) return proj;
          const seedMatch = seedDefaults.projects.find((sp) => sp.id === proj.id);
          return seedMatch?.milestones ? { ...proj, milestones: seedMatch.milestones } : proj;
        });
        return {
          projects: hydratedProjects,
          tasks: parsed.tasks,
          teamMembers: parsed.teamMembers,
          clients: parsed.clients,
          campaigns: Array.isArray(parsed.campaigns) ? parsed.campaigns : [],
          invites: Array.isArray(parsed.invites) ? parsed.invites : [],
        };
      }
    }
  } catch {
    // ignore corrupted local storage and fall back to seed data
  }
  return createInitialSeedWorkspace('demo_admin');
}

const ADMIN_NAV_ITEMS: Array<{
  id: AdminModule;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Command Overview', icon: LayoutDashboard },
  { id: 'projects', label: 'Projects & SOPs', icon: FolderKanban },
  { id: 'daily_work', label: 'Work & Follow-Up', icon: MessageSquare },
  { id: 'clients', label: 'Clients & Marketing', icon: Briefcase },
  { id: 'hr', label: 'HR & Onboarding', icon: Users },
  { id: 'sheets', label: 'Google Workspace', icon: Layers },
  { id: 'automations', label: 'Automations (n8n)', icon: Workflow },
  { id: 'ai', label: 'AI Assistant', icon: Bot },
  { id: 'settings', label: 'Customize & Settings', icon: Settings },
];

function OpsPulseApp() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [operatorUser, setOperatorUser] = useState<OperatorSessionUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isAdminAccount, setIsAdminAccount] = useState<boolean>(true);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [cloudLoading, setCloudLoading] = useState<boolean>(false);
  const [seedingSample, setSeedingSample] = useState<boolean>(false);
  const [toast, setToast] = useState<string>('');

  // Workspace state (persists to localStorage in preview mode so reloads never wipe created
  // projects/tasks; switches seamlessly to live Firebase Firestore when signed in with Google)
  const [workspace, setWorkspace] = useState<WorkspaceState>(() => loadInitialLocalWorkspace());
  const [settings, setSettings] = useState<WorkspaceSettings>(() => {
    try {
      const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const normalized = normalizeWorkspaceSettings(JSON.parse(raw) as Partial<WorkspaceSettings>);
        if (!window.localStorage.getItem('opspulse_automations_nav_v1')) {
          window.localStorage.setItem('opspulse_automations_nav_v1', '1');
          if (!normalized.visibleModules.includes('automations')) {
            normalized.visibleModules = [...normalized.visibleModules, 'automations'];
          }
        }
        return normalized;
      }
    } catch {
      // ignore storage errors
    }
    return createDefaultWorkspaceSettings();
  });
  const [automationFlows, setAutomationFlows] = useState<AutomationFlow[]>(() =>
    loadInitialAutomationFlows()
  );
  const [automationLogs, setAutomationLogs] = useState<AutomationRunLog[]>(() =>
    loadInitialAutomationLogs()
  );
  const [isLiveCloud, setIsLiveCloud] = useState<boolean>(false);

  // Navigation & portal state
  const [portalMode, setPortalMode] = useState<PortalMode>('admin');
  const [activeModule, setActiveModule] = useState<AdminModule>('overview');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [workspaceLaunchTarget, setWorkspaceLaunchTarget] =
    useState<WorkspaceLaunchTarget | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [activeEmployeeUserId, setActiveEmployeeUserId] = useState<string>('usr_rahul_03');
  const [quickWhatsAppMemberId, setQuickWhatsAppMemberId] = useState<string | null>(null);
  const [reportProjectId, setReportProjectId] = useState<string | null>(null);
  const [commandOpen, setCommandOpen] = useState<boolean>(false);
  const [agentDrawerOpen, setAgentDrawerOpen] = useState<boolean>(
    () => loadInitialSplitLayout().open
  );
  const [agentDockSide, setAgentDockSide] = useState<SplitPaneSide>(
    () => loadInitialSplitLayout().side
  );
  const [agentPaneWidth, setAgentPaneWidth] = useState<SplitPaneWidth>(
    () => loadInitialSplitLayout().width
  );
  const [activeOnboardingInvite, setActiveOnboardingInvite] =
    useState<OnboardingInviteItem | null>(null);
  const [clientPortals, setClientPortals] = useState<ClientPortalRecord[]>(() =>
    loadInitialClientPortals()
  );
  const [activeClientPortalToken, setActiveClientPortalToken] = useState<string | null>(null);
  const [clientPortalIsPreview, setClientPortalIsPreview] = useState<boolean>(false);

  // Lifted AI Project Manager Agent & Executive Board state (survives tab switches and drawer close)
  const [agentMessages, setAgentMessages] = useState<AgentChatMessage[]>([]);
  const [agentAutoExecute, setAgentAutoExecute] = useState<boolean>(true);
  const [agentLoading, setAgentLoading] = useState<boolean>(false);
  const [agentApplyingId, setAgentApplyingId] = useState<string | null>(null);
  const [agentError, setAgentError] = useState<string>('');
  const [agentLastFailedPrompt, setAgentLastFailedPrompt] = useState<string>('');
  const [executiveTeam, setExecutiveTeam] = useState<ExecutiveTeamState>(() =>
    loadInitialExecutiveTeam()
  );
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string>('');
  const [launchingBizMeals, setLaunchingBizMeals] = useState<boolean>(false);
  const [aiInitialTab, setAiInitialTab] = useState<'agent' | 'playbooks' | undefined>(undefined);

  const workspaceRef = useRef(workspace);
  const settingsRef = useRef(settings);
  const agentMessagesRef = useRef(agentMessages);
  const automationFlowsRef = useRef(automationFlows);
  const executiveTeamRef = useRef(executiveTeam);
  const clientPortalsRef = useRef(clientPortals);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    workspaceRef.current = workspace;
  }, [workspace]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    agentMessagesRef.current = agentMessages;
  }, [agentMessages]);
  useEffect(() => {
    clientPortalsRef.current = clientPortals;
    try {
      window.localStorage.setItem(CLIENT_PORTALS_STORAGE_KEY, JSON.stringify(clientPortals));
    } catch {
      // ignore storage errors
    }
  }, [clientPortals]);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === CLIENT_PORTALS_STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            setClientPortals(parsed as ClientPortalRecord[]);
          }
        } catch {
          // ignore malformed storage sync
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  useEffect(() => {
    executiveTeamRef.current = executiveTeam;
    try {
      window.localStorage.setItem(EXECUTIVE_TEAM_STORAGE_KEY, JSON.stringify(executiveTeam));
    } catch {
      // ignore storage errors
    }
  }, [executiveTeam]);
  useEffect(() => {
    return () => {
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
        activeAudioRef.current = null;
      }
    };
  }, []);
  useEffect(() => {
    automationFlowsRef.current = automationFlows;
    try {
      window.localStorage.setItem(AUTOMATIONS_FLOWS_KEY, JSON.stringify(automationFlows));
    } catch {
      // ignore storage errors
    }
  }, [automationFlows]);
  useEffect(() => {
    try {
      window.localStorage.setItem(
        AUTOMATIONS_LOGS_KEY,
        JSON.stringify(automationLogs.slice(0, 40))
      );
    } catch {
      // ignore storage errors
    }
  }, [automationLogs]);

  // Persist local workspace state automatically when not in live cloud mode
  useEffect(() => {
    if (isLiveCloud) return;
    try {
      window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspace));
    } catch {
      // ignore storage quota errors
    }
  }, [workspace, isLiveCloud]);

  // Persist AI Split Workspace layout (open state, left/right dock side, width preset)
  useEffect(() => {
    try {
      window.localStorage.setItem(
        AI_SPLIT_LAYOUT_KEY,
        JSON.stringify({
          open: agentDrawerOpen,
          side: agentDockSide,
          width: agentPaneWidth,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [agentDrawerOpen, agentDockSide, agentPaneWidth]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 3200);
  };

  // Detect ?invite=<id> or ?clientPortal=<token> query parameters on load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const portalParam = params.get('clientPortal');
    if (portalParam) {
      setActiveClientPortalToken(portalParam.trim());
      setClientPortalIsPreview(false);
      return;
    }
    const inviteParam = params.get('invite');
    if (inviteParam) {
      const localMatch = workspace.invites.find((i) => i.id === inviteParam);
      if (localMatch) {
        setActiveOnboardingInvite(localMatch);
      } else {
        setActiveOnboardingInvite({
          id: inviteParam,
          token: inviteParam.slice(0, 16).toUpperCase(),
          role: 'freelancer',
          department: 'Operations',
          engagementType: 'freelancer',
          status: 'open',
          createdBy: 'admin',
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Subscribe to Firebase Auth and register API Bearer token provider
  useEffect(() => {
    registerFirebaseTokenProvider(async () => {
      if (!auth.currentUser) return null;
      return auth.currentUser.getIdToken();
    });

    const unsub = subscribeAuth(async ({ user, accessToken: token, ready }) => {
      setAuthUser(user);
      setAccessToken(token);
      setAuthReady(ready);
      if (!user) {
        setIsLiveCloud(false);
        setIsAdminAccount(true);
        return;
      }

      setCloudLoading(true);
      try {
        const adminFlag = await checkIsUserAdmin(user.uid, user.email);
        setIsAdminAccount(adminFlag);
        const [remote, remoteSettings, remotePortals] = await Promise.all([
          loadWorkspaceFromFirestore(user.uid, adminFlag),
          loadWorkspaceSettingsDoc(),
          adminFlag ? listClientPortalsForAdmin().catch(() => []) : Promise.resolve([]),
        ]);
        setWorkspace(remote);
        if (remoteSettings) {
          setSettings(remoteSettings);
        }
        if (adminFlag && remotePortals.length > 0) {
          setClientPortals(remotePortals);
        }
        setIsLiveCloud(true);

        const params = new URLSearchParams(window.location.search);
        const inviteParam = params.get('invite');
        if (inviteParam) {
          const remoteInvite = await fetchOpenInviteById(inviteParam).catch(() => null);
          if (remoteInvite && remoteInvite.status === 'open') {
            setActiveOnboardingInvite(remoteInvite);
          }
        }

        if (!adminFlag) {
          setPortalMode('employee');
          setActiveEmployeeUserId(user.uid);
        }
      } catch (err) {
        console.error(err);
        showToast('Signed in, but could not load cloud records. Check Firestore rules.');
      } finally {
        setCloudLoading(false);
      }
    });
    return () => {
      registerFirebaseTokenProvider(null);
      unsub();
    };
  }, []);

  // Global Cmd+K / Ctrl+K (Search) and Alt+A (AI Project Manager Drawer) shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      } else if (e.altKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setAgentDrawerOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Real-time Firestore sync for authenticated cloud workspace
  useEffect(() => {
    if (!isLiveCloud || !authUser) return;
    const unsubscribe = subscribeWorkspaceRealtime(authUser.uid, isAdminAccount, (patch) => {
      setWorkspace((prev) => ({ ...prev, ...patch }));
    });
    return unsubscribe;
  }, [isLiveCloud, authUser, isAdminAccount]);

  const ownerId = authUser?.uid || 'demo_admin';
  const currentRole = isAdminAccount
    ? 'admin'
    : workspace.teamMembers.find((m) => m.userId === authUser?.uid)?.role || 'freelancer';

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    try {
      const { user, accessToken: token } = await signInWithGoogleWorkspace();
      setAuthUser(user);
      setAccessToken(token);
      const adminFlag = await checkIsUserAdmin(user.uid, user.email);
      setIsAdminAccount(adminFlag);
      const remote = await loadWorkspaceFromFirestore(user.uid, adminFlag);
      setWorkspace(remote);
      setIsLiveCloud(true);
      if (!adminFlag) {
        setPortalMode('employee');
        setActiveEmployeeUserId(user.uid);
      }
      showToast(`Signed in as ${user.email || user.displayName}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      showToast(msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    setOperatorSessionToken(null);
    setOperatorUser(null);
    if (authUser) {
      await signOutWorkspace().catch(() => undefined);
    }
    setAuthUser(null);
    setAccessToken(null);
    setIsLiveCloud(false);
    setIsAdminAccount(true);
    setWorkspace(loadInitialLocalWorkspace());
    setPortalMode('admin');
    showToast('Signed out of workspace.');
  };

  const handleLoadSampleData = async () => {
    if (!authUser) return;
    setSeedingSample(true);
    try {
      const seeded = await seedSampleDataToFirestore(authUser.uid);
      setWorkspace(seeded);
      showToast('Starter business data loaded into your cloud database.');
    } finally {
      setSeedingSample(false);
    }
  };

  // --- n8n Automation Execution Engine ---
  const executeSingleAutomationFlow = async (
    flow: AutomationFlow,
    eventData?: Record<string, unknown>,
    isManualTest = false
  ) => {
    const payload = buildEventPayload(flow.trigger, workspaceRef.current, eventData);
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const webhookUrl = flow.n8nWebhookUrl.trim();

    let log: AutomationRunLog;
    if (webhookUrl) {
      try {
        const res = await apiFetch('/api/n8n/dispatch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            webhookUrl,
            event: flow.trigger,
            payload,
          }),
        });
        const data = await parseJsonResponse<{
          ok?: boolean;
          status?: number;
          statusText?: string;
          responsePreview?: string;
          error?: string;
        }>(res, '/api/n8n/dispatch');
        if (!res.ok || data.error) {
          log = {
            id: generateSafeId('run'),
            flowId: flow.id,
            flowName: flow.name,
            trigger: flow.trigger,
            timestamp: nowTime,
            mode: 'live_n8n',
            status: 'error',
            httpStatus: data.status || res.status,
            message: data.error || data.statusText || 'Webhook dispatch failed.',
            payloadPreview: JSON.stringify(payload).slice(0, 260),
          };
        } else {
          log = {
            id: generateSafeId('run'),
            flowId: flow.id,
            flowName: flow.name,
            trigger: flow.trigger,
            timestamp: nowTime,
            mode: 'live_n8n',
            status: data.ok ? 'success' : 'error',
            httpStatus: data.status,
            message: data.ok
              ? `Delivered to n8n (${data.responsePreview?.slice(0, 80) || 'OK'})`
              : `n8n returned ${data.status} ${data.statusText || ''}`,
            payloadPreview: JSON.stringify(payload).slice(0, 260),
          };
        }
      } catch {
        log = {
          id: generateSafeId('run'),
          flowId: flow.id,
          flowName: flow.name,
          trigger: flow.trigger,
          timestamp: nowTime,
          mode: 'live_n8n',
          status: 'error',
          message: 'Network error dispatching webhook through server proxy.',
          payloadPreview: JSON.stringify(payload).slice(0, 260),
        };
      }
    } else {
      log = {
        id: generateSafeId('run'),
        flowId: flow.id,
        flowName: flow.name,
        trigger: flow.trigger,
        timestamp: nowTime,
        mode: 'local_dry_run',
        status: 'success',
        message: `Verified ${flow.steps.length} workflow step(s) locally (add n8n Webhook URL for live HTTP delivery).`,
        payloadPreview: JSON.stringify(payload).slice(0, 260),
      };
    }

    setAutomationFlows((prev) =>
      prev.map((item) =>
        item.id === flow.id
          ? { ...item, runCount: (item.runCount || 0) + 1, lastRunAt: `Today, ${nowTime}` }
          : item
      )
    );
    setAutomationLogs((prev) => [log, ...prev].slice(0, 40));
    if (isManualTest) {
      showToast(
        log.status === 'success'
          ? `Automation "${flow.name}" ran cleanly (${log.mode === 'live_n8n' ? 'Live n8n' : 'Dry-Run'}).`
          : `Automation "${flow.name}": ${log.message}`
      );
    }
  };

  const triggerAutomationsForEvent = (
    trigger: AutomationTriggerType,
    eventData: Record<string, unknown>
  ) => {
    const matching = findMatchingActiveFlows(automationFlowsRef.current, trigger);
    for (const flow of matching) {
      void executeSingleAutomationFlow(flow, eventData, false);
    }
  };

  const handleApplyInboundN8nEvent = async (ev: InboundN8nEvent) => {
    const currentWs = workspaceRef.current;
    if (ev.eventType === 'add_client') {
      const client: LinkedInClientItem = {
        id: generateSafeId('cli'),
        name: ev.title,
        company: ev.clientName || 'Inbound n8n Lead',
        linkedinUrl: 'https://linkedin.com',
        whatsappPhone: '+14155550199',
        email: `contact@${(ev.clientName || 'lead').toLowerCase().replace(/[^a-z0-9]/g, '') || 'client'}.com`,
        stage: 'outreach',
        monthlyValue: 2500,
        nextFollowUp: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
        notes: ev.notes || `Added from inbound n8n workflow (${ev.source}).`,
        ownerId,
      };
      await handleCreateClient(client);
      return;
    }

    if (ev.eventType === 'create_project') {
      const proj: ProjectItem = {
        id: generateSafeId('prj'),
        name: ev.title,
        clientName: ev.clientName || 'Inbound n8n Client',
        category: 'client_delivery',
        status: 'active',
        leadName: ev.assigneeName || currentWs.teamMembers[0]?.fullName || 'Operations Lead',
        budget: 5000,
        deadline: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
        description: ev.notes || `Created from inbound n8n automation (${ev.source}).`,
        ownerId,
        assignedUserIds: [ownerId],
        sopSteps: [],
      };
      await handleCreateProject(proj);
      return;
    }

    // Default: create_task
    let targetProject = currentWs.projects[0];
    if (!targetProject) {
      targetProject = {
        id: generateSafeId('prj'),
        name: ev.clientName ? `${ev.clientName} Operations` : 'Inbound n8n Tasks',
        clientName: ev.clientName || 'Internal Operations',
        category: 'client_delivery',
        status: 'active',
        leadName: 'Operations Lead',
        budget: 0,
        deadline: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
        description: 'Auto-created project container for inbound n8n tasks.',
        ownerId,
        assignedUserIds: [ownerId],
        sopSteps: [],
      };
      await handleCreateProject(targetProject);
    }

    const assignee =
      currentWs.teamMembers.find(
        (m) =>
          ev.assigneeName && m.fullName.toLowerCase().includes(ev.assigneeName.toLowerCase())
      ) ||
      currentWs.teamMembers.find((m) => m.role !== 'admin') ||
      currentWs.teamMembers[0];

    const task: DailyTaskItem = {
      id: generateSafeId('tsk'),
      title: ev.title,
      projectId: targetProject.id,
      projectName: targetProject.name,
      assigneeId: assignee?.userId || ownerId,
      assigneeName: assignee?.fullName || ev.assigneeName || 'Team Member',
      assigneePhone: assignee?.whatsappPhone || '+14155550101',
      priority: ev.priority || 'high',
      status: 'assigned',
      dueDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
      workNotes: ev.notes || `Queued via ${ev.source}.`,
      guidance: ev.notes || 'Created automatically from inbound n8n workflow.',
      followupCount: 0,
      ownerId,
    };
    await handleCreateTask(task);
  };

  // --- CRUD Handlers (optimistic local state + live Firestore when authenticated) ---
  const handleCreateProject = async (project: ProjectItem) => {
    if (isLiveCloud) await createProjectDoc(project);
    setWorkspace((prev) => ({ ...prev, projects: [project, ...prev.projects] }));
    showToast(`Project "${project.name}" created.`);
    triggerAutomationsForEvent('project.created', {
      id: project.id,
      name: project.name,
      clientName: project.clientName,
      budget: project.budget,
      deadline: project.deadline,
      leadName: project.leadName,
      sopCount: project.sopSteps.length,
    });
  };

  const syncActivePortalsForProject = async (
    updatedProject: ProjectItem,
    tasksSnapshot: DailyTaskItem[] = workspaceRef.current.tasks
  ) => {
    const matchingActive = clientPortalsRef.current.filter(
      (p) => p.projectId === updatedProject.id && evaluatePortalAccess(p).allowed
    );
    if (matchingActive.length === 0) return;

    const nowIso = new Date().toISOString();
    const refreshedByToken = new Map<string, ClientPortalRecord>();
    for (const portal of matchingActive) {
      const refreshed = buildClientPortalSnapshot({
        project: updatedProject,
        tasks: tasksSnapshot,
        businessName: settingsRef.current.businessName,
        token: portal.token,
        ownerId: portal.ownerId,
        label: portal.label,
        showTeamNames: portal.showTeamNames,
        active: portal.active,
        expiresAtIso: portal.expiresAtIso,
        createdAtIso: portal.createdAtIso,
        nowIso,
      });
      refreshedByToken.set(portal.token, refreshed);
    }

    setClientPortals((prev) => prev.map((p) => refreshedByToken.get(p.token) || p));

    if (isLiveCloud) {
      await Promise.all(
        Array.from(refreshedByToken.values()).map((rec) =>
          updateClientPortalDoc(rec).catch(() => undefined)
        )
      );
    }
  };

  const handleGeneratePortalLink = async (params: {
    projectId: string;
    label: string;
    expiryDays: PortalExpiryOption;
    showTeamNames: boolean;
  }): Promise<ClientPortalRecord | null> => {
    const project = workspaceRef.current.projects.find((p) => p.id === params.projectId);
    if (!project) return null;

    const token = generateSecurePortalToken();
    const now = new Date();
    const record = buildClientPortalSnapshot({
      project,
      tasks: workspaceRef.current.tasks,
      businessName: settingsRef.current.businessName,
      token,
      ownerId: authUser?.uid || project.ownerId || 'usr_admin_01',
      label: params.label,
      showTeamNames: params.showTeamNames,
      active: true,
      expiresAtIso: computeExpiryIso(params.expiryDays, now),
      createdAtIso: now.toISOString(),
      nowIso: now.toISOString(),
    });

    if (isLiveCloud) {
      await createClientPortalDoc(record);
    }
    setClientPortals((prev) => [record, ...prev]);
    showToast('Secure client portal link generated.');
    return record;
  };

  const handleRevokePortalLink = async (token: string) => {
    if (isLiveCloud) {
      await revokeClientPortalDoc(token);
    }
    const nowIso = new Date().toISOString();
    setClientPortals((prev) =>
      prev.map((p) => (p.token === token ? { ...p, active: false, updatedAtIso: nowIso } : p))
    );
    showToast('Client portal access token revoked.');
  };

  const handleRotatePortalLink = async (oldToken: string): Promise<ClientPortalRecord | null> => {
    const existing = clientPortalsRef.current.find((p) => p.token === oldToken);
    if (!existing) return null;
    const project = workspaceRef.current.projects.find((p) => p.id === existing.projectId);
    if (!project) return null;

    const newToken = generateSecurePortalToken();
    const nowIso = new Date().toISOString();
    const replacement = buildClientPortalSnapshot({
      project,
      tasks: workspaceRef.current.tasks,
      businessName: settingsRef.current.businessName,
      token: newToken,
      ownerId: authUser?.uid || existing.ownerId || 'usr_admin_01',
      label: existing.label,
      showTeamNames: existing.showTeamNames,
      active: true,
      expiresAtIso: existing.expiresAtIso,
      createdAtIso: nowIso,
      nowIso,
    });

    if (isLiveCloud) {
      await createClientPortalDoc(replacement);
      await revokeClientPortalDoc(oldToken);
    }

    setClientPortals((prev) => [
      replacement,
      ...prev.map((p) =>
        p.token === oldToken ? { ...p, active: false, updatedAtIso: nowIso } : p
      ),
    ]);
    showToast('Access token rotated — previous link revoked.');
    return replacement;
  };

  const handleToggleSopStep = async (projectId: string, stepId: string) => {
    const proj = workspace.projects.find((p) => p.id === projectId);
    if (!proj) return;
    const nextSteps = proj.sopSteps.map((s) =>
      s.id === stepId ? { ...s, completed: !s.completed } : s
    );
    if (isLiveCloud) await updateProjectSopSteps(projectId, nextSteps);
    const updatedProj: ProjectItem = { ...proj, sopSteps: nextSteps };
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === projectId ? updatedProj : p)),
    }));
    void syncActivePortalsForProject(updatedProj);
  };

  const handleAddSopStep = async (projectId: string, title: string, ownerRole: string) => {
    const proj = workspace.projects.find((p) => p.id === projectId);
    if (!proj || proj.sopSteps.length >= 30) return;
    const nextSteps: SopStep[] = [
      ...proj.sopSteps,
      { id: generateSafeId('sop'), title, ownerRole, completed: false },
    ];
    if (isLiveCloud) await updateProjectSopSteps(projectId, nextSteps);
    const updatedProj: ProjectItem = { ...proj, sopSteps: nextSteps };
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === projectId ? updatedProj : p)),
    }));
    void syncActivePortalsForProject(updatedProj);
    showToast('SOP step added.');
  };

  const handleApplyAiSopSteps = async (projectId: string, steps: SopStep[]) => {
    const proj = workspace.projects.find((p) => p.id === projectId);
    if (!proj) return;
    const merged = [...proj.sopSteps, ...steps].slice(0, 30);
    if (isLiveCloud) await updateProjectSopSteps(projectId, merged);
    const updatedProj: ProjectItem = { ...proj, sopSteps: merged };
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === projectId ? updatedProj : p)),
    }));
    void syncActivePortalsForProject(updatedProj);
    showToast(`Added ${steps.length} AI-generated SOP steps to ${proj.name}.`);
  };

  const handleUpdateProjectStatus = async (projectId: string, status: ProjectItem['status']) => {
    if (isLiveCloud) await updateProjectStatus(projectId, status);
    const proj = workspaceRef.current.projects.find((p) => p.id === projectId);
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === projectId ? { ...p, status } : p)),
    }));
    if (proj) {
      void syncActivePortalsForProject({ ...proj, status });
    }
  };

  const handleUpdateProject = async (
    projectId: string,
    updates: Partial<
      Pick<
        ProjectItem,
        | 'name'
        | 'clientName'
        | 'category'
        | 'leadName'
        | 'budget'
        | 'deadline'
        | 'description'
        | 'assignedUserIds'
      >
    >
  ) => {
    if (isLiveCloud) await updateProjectFields(projectId, updates);
    const proj = workspaceRef.current.projects.find((p) => p.id === projectId);
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === projectId ? { ...p, ...updates } : p)),
    }));
    if (proj) {
      void syncActivePortalsForProject({ ...proj, ...updates });
    }
    showToast('Project details updated.');
  };

  const handleDeleteProject = async (projectId: string) => {
    const target = workspaceRef.current.projects.find((p) => p.id === projectId);
    if (isLiveCloud) await deleteProjectDoc(projectId);
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.filter((p) => p.id !== projectId),
    }));
    if (selectedProjectId === projectId) setSelectedProjectId(null);
    showToast(`Deleted project "${target?.name || 'Project'}".`);
  };

  const handleDeleteSopStep = async (projectId: string, stepId: string) => {
    const proj = workspaceRef.current.projects.find((p) => p.id === projectId);
    if (!proj) return;
    const updatedSteps = proj.sopSteps.filter((s) => s.id !== stepId);
    if (isLiveCloud) await updateProjectSopSteps(projectId, updatedSteps);
    const updatedProj: ProjectItem = { ...proj, sopSteps: updatedSteps };
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === projectId ? updatedProj : p)),
    }));
    void syncActivePortalsForProject(updatedProj);
    showToast('SOP step removed.');
  };

  const handleUpdateProjectMilestones = async (
    projectId: string,
    milestones: ProjectMilestone[]
  ) => {
    const cleanMilestones = milestones.slice(0, 30);
    if (isLiveCloud) await updateProjectMilestones(projectId, cleanMilestones);
    const proj = workspaceRef.current.projects.find((p) => p.id === projectId);
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId ? { ...p, milestones: cleanMilestones } : p
      ),
    }));
    if (proj) {
      void syncActivePortalsForProject({ ...proj, milestones: cleanMilestones });
    }
    showToast('Project milestone timeline updated.');
  };

  const handleCreateTask = async (task: DailyTaskItem) => {
    if (isLiveCloud) await createTaskDoc(task);
    setWorkspace((prev) => ({ ...prev, tasks: [task, ...prev.tasks] }));
    showToast(`Assigned "${task.title}" to ${task.assigneeName}.`);
    triggerAutomationsForEvent('task.assigned', {
      id: task.id,
      title: task.title,
      projectName: task.projectName,
      assigneeName: task.assigneeName,
      assigneePhone: task.assigneePhone,
      priority: task.priority,
      dueDate: task.dueDate,
      guidance: task.guidance || '',
    });
  };

  const handleUpdateTask = async (
    taskId: string,
    updates: Partial<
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
  ) => {
    if (isLiveCloud) await updateTaskFields(taskId, updates);
    const existingTask = workspaceRef.current.tasks.find((t) => t.id === taskId);
    const nextTasks = workspaceRef.current.tasks.map((t) =>
      t.id === taskId ? { ...t, ...updates } : t
    );
    setWorkspace((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, ...updates } : t)),
    }));
    if (existingTask) {
      const parentProj = workspaceRef.current.projects.find(
        (p) => p.id === existingTask.projectId
      );
      if (parentProj) {
        void syncActivePortalsForProject(parentProj, nextTasks);
      }
    }
    if (updates.status === 'completed') {
      showToast('Completed work & finish proof automatically recorded.');
      triggerAutomationsForEvent('task.completed', {
        id: taskId,
        title: updates.title || existingTask?.title || 'Deliverable',
        projectName: updates.projectName || existingTask?.projectName || '',
        completedBy: updates.completedBy || existingTask?.assigneeName || '',
        completionNotes: updates.completionNotes || existingTask?.completionNotes || '',
        deliverableUrl: updates.deliverableUrl || existingTask?.deliverableUrl || '',
      });
    } else if (updates.status === 'submitted') {
      triggerAutomationsForEvent('task.submitted', {
        id: taskId,
        title: updates.title || existingTask?.title || 'Deliverable',
        assigneeName: updates.assigneeName || existingTask?.assigneeName || '',
        completionNotes: updates.completionNotes || '',
        deliverableUrl: updates.deliverableUrl || '',
      });
    } else if (updates.title) {
      showToast('Deliverable updated.');
    }
  };

  const handleSaveSettings = async (next: WorkspaceSettings) => {
    const normalized = normalizeWorkspaceSettings(next);
    setSettings(normalized);
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // ignore storage errors
    }
    if (isLiveCloud && authUser) {
      await saveWorkspaceSettingsDoc(authUser.uid, normalized);
    }
    showToast(`Workspace settings saved for ${normalized.businessName}.`);
  };

  const handleDeleteTask = async (taskId: string) => {
    if (isLiveCloud) await deleteTaskDoc(taskId);
    setWorkspace((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
    }));
    showToast('Task removed.');
  };

  const handleCreateClient = async (client: LinkedInClientItem) => {
    if (isLiveCloud) await createClientDoc(client);
    setWorkspace((prev) => ({ ...prev, clients: [client, ...prev.clients] }));
    showToast(`Added ${client.name} (${client.company}) to LinkedIn CRM.`);
    triggerAutomationsForEvent('client.added', {
      id: client.id,
      name: client.name,
      company: client.company,
      stage: client.stage,
      monthlyValue: client.monthlyValue,
      linkedinUrl: client.linkedinUrl,
      nextFollowUp: client.nextFollowUp,
    });
  };

  const handlePitchNextProject = async (project: ProjectItem) => {
    const existing = workspace.clients.find(
      (c) => c.company.toLowerCase() === project.clientName.toLowerCase()
    );
    const proposalClient: LinkedInClientItem = {
      id: generateSafeId('cli'),
      name: existing ? `${existing.name} (Phase 2)` : `${project.clientName} Decision Maker`,
      company: project.clientName,
      linkedinUrl: existing?.linkedinUrl || 'https://linkedin.com',
      whatsappPhone: existing?.whatsappPhone || '+14155550199',
      email:
        existing?.email ||
        `contact@${project.clientName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'client'}.com`,
      stage: 'proposal',
      monthlyValue: Math.max(1500, Math.round(project.budget * 0.35)),
      nextFollowUp: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
      notes: `Follow-up retainer / Phase 2 pitch generated from delivery report for "${project.name}".`,
      ownerId,
    };
    await handleCreateClient(proposalClient);
  };

  const handleImportClients = async (clients: LinkedInClientItem[]) => {
    if (isLiveCloud) {
      await Promise.all(clients.map((c) => createClientDoc(c)));
    }
    setWorkspace((prev) => ({
      ...prev,
      clients: [...clients, ...prev.clients],
    }));
    showToast(`Imported ${clients.length} client(s) from Google Sheets.`);
  };

  const handleUpdateClientStage = async (
    clientId: string,
    stage: LinkedInClientItem['stage']
  ) => {
    if (isLiveCloud) await updateClientStage(clientId, stage);
    setWorkspace((prev) => ({
      ...prev,
      clients: prev.clients.map((c) => (c.id === clientId ? { ...c, stage } : c)),
    }));
  };

  const handleUpdateClient = async (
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
  ) => {
    if (isLiveCloud) await updateClientFields(clientId, updates);
    setWorkspace((prev) => ({
      ...prev,
      clients: prev.clients.map((c) => (c.id === clientId ? { ...c, ...updates } : c)),
    }));
    showToast('Client record updated.');
  };

  const handleDeleteClient = async (clientId: string) => {
    const target = workspaceRef.current.clients.find((c) => c.id === clientId);
    if (isLiveCloud) await deleteClientDoc(clientId);
    setWorkspace((prev) => ({
      ...prev,
      clients: prev.clients.filter((c) => c.id !== clientId),
    }));
    showToast(`Removed client "${target?.name || 'Client'}".`);
  };

  const handleConvertClientToProject = async (client: LinkedInClientItem) => {
    const leadMember =
      workspaceRef.current.teamMembers.find((m) => m.role === 'admin') ||
      workspaceRef.current.teamMembers[0];
    const deadlineDate = new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10);
    const newProject: ProjectItem = {
      id: generateSafeId('proj'),
      name: `${client.company} — Delivery Sprint`,
      clientName: client.company,
      category: 'client_delivery',
      leadName: leadMember?.fullName || 'Operations Lead',
      status: 'active',
      budget: Math.max(1000, client.monthlyValue || 2500),
      deadline: deadlineDate,
      description:
        client.notes ||
        `Converted from CRM account ${client.name} (${client.company}).`,
      assignedUserIds: leadMember ? [leadMember.userId] : [],
      sopSteps: [
        {
          id: generateSafeId('sop'),
          title: 'Confirm client brief, scope & asset access',
          ownerRole: 'Operations Lead',
          completed: false,
        },
        {
          id: generateSafeId('sop'),
          title: 'Assign daily deliverables & dispatch WhatsApp brief',
          ownerRole: 'Project Manager',
          completed: false,
        },
        {
          id: generateSafeId('sop'),
          title: 'Final QA review & send Client Delivery Report',
          ownerRole: 'Operations Lead',
          completed: false,
        },
      ],
      ownerId,
    };

    await handleCreateProject(newProject);
    if (client.stage !== 'active_client' && client.stage !== 'retainer') {
      await handleUpdateClientStage(client.id, 'active_client');
    }
    setSelectedProjectId(newProject.id);
    setActiveModule('projects');
    showToast(`Converted ${client.company} into active project "${newProject.name}".`);
  };

  const handleCreateCampaign = async (campaign: MarketingCampaignItem) => {
    if (isLiveCloud) await createCampaignDoc(campaign);
    setWorkspace((prev) => ({ ...prev, campaigns: [campaign, ...prev.campaigns] }));
    showToast(`Campaign "${campaign.name}" added.`);
  };

  const handleUpdateCampaign = async (
    campaignId: string,
    updates: Partial<Pick<MarketingCampaignItem, 'status' | 'leadsGenerated' | 'budget'>>
  ) => {
    if (isLiveCloud) await updateCampaignFields(campaignId, updates);
    setWorkspace((prev) => ({
      ...prev,
      campaigns: prev.campaigns.map((c) => (c.id === campaignId ? { ...c, ...updates } : c)),
    }));
  };

  const handleDeleteCampaign = async (campaignId: string) => {
    const target = workspaceRef.current.campaigns.find((c) => c.id === campaignId);
    if (isLiveCloud) await deleteCampaignDoc(campaignId);
    setWorkspace((prev) => ({
      ...prev,
      campaigns: prev.campaigns.filter((c) => c.id !== campaignId),
    }));
    showToast(`Removed campaign "${target?.name || 'Campaign'}".`);
  };

  const handleCreateMember = async (member: TeamMemberItem) => {
    if (isLiveCloud) await createTeamMemberDoc(member);
    setWorkspace((prev) => ({ ...prev, teamMembers: [...prev.teamMembers, member] }));
    showToast(`${member.fullName} added to team roster.`);
  };

  const handleUpdateMemberRole = async (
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
      >
    >
  ) => {
    if (isLiveCloud) await updateTeamMemberRoleAndStatus(memberId, updates);
    setWorkspace((prev) => ({
      ...prev,
      teamMembers: prev.teamMembers.map((m) => (m.id === memberId ? { ...m, ...updates } : m)),
    }));
    if (updates.fullName || updates.rateLabel || updates.whatsappPhone) {
      showToast('Team member profile updated.');
    }
  };

  const handleCreateInvite = async (invite: OnboardingInviteItem) => {
    if (isLiveCloud) await createInviteDoc(invite);
    setWorkspace((prev) => ({ ...prev, invites: [invite, ...prev.invites] }));
    showToast(`Onboarding invite ${invite.token} generated.`);
  };

  const handleRevokeInvite = async (inviteId: string) => {
    if (isLiveCloud) await revokeInviteDoc(inviteId);
    setWorkspace((prev) => ({
      ...prev,
      invites: prev.invites.map((inv) =>
        inv.id === inviteId ? { ...inv, status: 'revoked' } : inv
      ),
    }));
    showToast('Onboarding invite revoked.');
  };

  const handleCompleteCandidateOnboarding = async (inviteId: string, member: TeamMemberItem) => {
    if (isLiveCloud && authUser) {
      const { id: _id, ...rest } = member;
      await redeemInviteAtomically(inviteId, authUser.uid, rest);
    }
    setWorkspace((prev) => ({
      ...prev,
      teamMembers: [...prev.teamMembers, member],
      invites: prev.invites.map((inv) =>
        inv.id === inviteId
          ? {
              ...inv,
              status: 'redeemed',
              candidateName: member.fullName,
              candidateEmail: member.email,
              redeemedByUid: member.userId,
            }
          : inv
      ),
    }));
    showToast(`Account automatically created for ${member.fullName}.`);
    triggerAutomationsForEvent('candidate.onboarded', {
      id: member.id,
      fullName: member.fullName,
      email: member.email,
      role: member.role,
      department: member.department,
      engagementType: member.engagementType,
    });
  };

  // Full-App Autonomous AI Project Manager Executor (Admin-only)
  const handleExecuteAgentBundle = async (
    bundle: PlannedAgentBundle
  ): Promise<AgentActionExecutionResult[]> => {
    if (!isAdminAccount) return [];
    const results: AgentActionExecutionResult[] = [];
    let currentSettings = settingsRef.current;

    for (const action of bundle.actions) {
      try {
        const p = action.payload;
        let detailNote = action.details;

        switch (p.kind) {
          case 'create_project_with_setup': {
            // 1. Record project first so a single task save error can never roll back the project
            if (isLiveCloud) {
              await createProjectDoc(p.project);
            }
            setWorkspace((prev) => ({
              ...prev,
              projects: prev.projects.some((item) => item.id === p.project.id)
                ? prev.projects
                : [p.project, ...prev.projects],
            }));
            setSelectedProjectId(p.project.id);

            // 2. Save each linked task individually with isolated error tracking
            const savedTasks: DailyTaskItem[] = [];
            let failedTaskCount = 0;
            for (const task of p.tasks) {
              try {
                if (isLiveCloud) {
                  await createTaskDoc(task);
                }
                savedTasks.push(task);
              } catch (taskErr) {
                console.error('Failed to record AI-generated task:', task.title, taskErr);
                failedTaskCount += 1;
              }
            }
            if (savedTasks.length > 0) {
              setWorkspace((prev) => ({
                ...prev,
                tasks: [
                  ...savedTasks.filter(
                    (st) => !prev.tasks.some((existing) => existing.id === st.id)
                  ),
                  ...prev.tasks,
                ],
              }));
            }
            if (failedTaskCount > 0) {
              detailNote = `${action.details} (${savedTasks.length}/${p.tasks.length} tasks synced)`;
            }
            triggerAutomationsForEvent('project.created', {
              id: p.project.id,
              name: p.project.name,
              clientName: p.project.clientName,
              budget: p.project.budget,
              deadline: p.project.deadline,
              leadName: p.project.leadName,
              taskCount: savedTasks.length,
              source: 'AI Project Manager',
            });
            break;
          }
          case 'assign_work_task':
            await handleCreateTask(p.task);
            break;
          case 'update_work_task':
            await handleUpdateTask(p.taskId, p.updates);
            break;
          case 'delete_work_task':
            await handleDeleteTask(p.taskId);
            break;
          case 'add_project_sop_steps':
            await handleApplyAiSopSteps(p.projectId, p.steps);
            break;
          case 'update_project_status':
            await handleUpdateProjectStatus(p.projectId, p.status);
            break;
          case 'add_linkedin_client':
            await handleCreateClient(p.client);
            break;
          case 'update_client_stage':
            await handleUpdateClientStage(p.clientId, p.stage);
            break;
          case 'create_marketing_campaign':
            await handleCreateCampaign(p.campaign);
            break;
          case 'add_team_member':
            await handleCreateMember(p.member);
            break;
          case 'create_candidate_invite_link':
            await handleCreateInvite(p.invite);
            break;
          case 'update_workspace_customization': {
            const nextSettings: WorkspaceSettings = {
              ...currentSettings,
              ...p.patch,
              workTemplates: p.newTemplate
                ? [...currentSettings.workTemplates, p.newTemplate].slice(0, 20)
                : currentSettings.workTemplates,
            };
            currentSettings = nextSettings;
            await handleSaveSettings(nextSettings);
            break;
          }
          case 'navigate_admin_view': {
            if (p.module) {
              setPortalMode('admin');
              setActiveModule(p.module);
            }
            if (p.openReportProjectId) {
              setReportProjectId(p.openReportProjectId);
            }
            break;
          }
          case 'create_automation_flow': {
            setAutomationFlows((prev) =>
              prev.some((existing) => existing.id === p.flow.id) ? prev : [p.flow, ...prev]
            );
            break;
          }
          case 'launch_30day_social_plan': {
            if (isLiveCloud) {
              await createProjectDoc(p.project);
            }
            setWorkspace((prev) => ({
              ...prev,
              projects: prev.projects.some((item) => item.id === p.project.id)
                ? prev.projects
                : [p.project, ...prev.projects],
            }));
            setSelectedProjectId(p.project.id);

            const savedTasks: DailyTaskItem[] = [];
            for (const task of p.tasks) {
              try {
                if (isLiveCloud) {
                  await createTaskDoc(task);
                }
                savedTasks.push(task);
              } catch (taskErr) {
                console.error('Failed to record 30-day social task:', task.title, taskErr);
              }
            }
            if (savedTasks.length > 0) {
              setWorkspace((prev) => ({
                ...prev,
                tasks: [
                  ...savedTasks.filter(
                    (st) => !prev.tasks.some((existing) => existing.id === st.id)
                  ),
                  ...prev.tasks,
                ],
              }));
            }
            await handleCreateCampaign(p.campaign);
            if (p.flow) {
              const newFlow = p.flow;
              setAutomationFlows((prev) =>
                prev.some((existing) => existing.id === newFlow.id) ? prev : [newFlow, ...prev]
              );
            }
            triggerAutomationsForEvent('project.created', {
              id: p.project.id,
              name: p.project.name,
              clientName: p.project.clientName,
              budget: p.project.budget,
              deadline: p.project.deadline,
              leadName: p.project.leadName,
              taskCount: savedTasks.length,
              source: '30-Day Social Media Orchestrator',
            });
            break;
          }
          case 'triage_linkedin_inbox_lead': {
            await handleCreateClient(p.client);
            for (const task of p.tasks) {
              await handleCreateTask(task);
            }
            break;
          }
        }
        results.push({
          actionId: action.id,
          toolName: action.toolName,
          summary: action.summary,
          details: detailNote,
          status: 'executed',
          targetModule: action.targetModule,
          focusProjectId: action.focusProjectId,
          whatsappMemberId: action.whatsappMemberId,
          reportProjectId: action.reportProjectId,
        });
      } catch (err) {
        console.error('AI Agent action failed:', action.toolName, err);
        results.push({
          actionId: action.id,
          toolName: action.toolName,
          summary: action.summary,
          details: err instanceof Error ? err.message : 'Action failed to save.',
          status: 'failed',
          targetModule: action.targetModule,
        });
      }
    }

    const executedCount = results.filter((r) => r.status === 'executed').length;
    const failedCount = results.filter((r) => r.status === 'failed').length;
    if (executedCount > 0 && failedCount === 0) {
      showToast(`AI Project Manager recorded ${executedCount} workspace action(s).`);
    } else if (executedCount > 0 && failedCount > 0) {
      showToast(
        `Recorded ${executedCount} action(s); ${failedCount} action(s) failed to save. Check the ledger.`
      );
    } else if (failedCount > 0) {
      showToast(`Could not record ${failedCount} action(s). Check the error in the AI Agent ledger.`);
    }
    return results;
  };

  // --- Executive AI Board, SOP Vault, Natural Voice TTS & BizMeals Launchpad ---
  const bizMealsProjectCount = workspace.projects.filter((p) =>
    p.name.toLowerCase().includes('bizmeals')
  ).length;

  const handleStopSpeaking = () => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current.src = '';
      activeAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore speech synthesis cancellation errors
      }
    }
    setSpeakingMessageId(null);
  };

  const speakWithBrowserFallback = (id: string, cleanText: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeakingMessageId((prev) => (prev === id ? null : prev));
      return false;
    }
    try {
      const utterance = new SpeechSynthesisUtterance(cleanText.slice(0, 900));
      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => /en/i.test(v.lang) && /female|samantha|victoria|google us english|zira/i.test(v.name)) ||
        voices.find((v) => /en/i.test(v.lang));
      if (preferred) utterance.voice = preferred;
      utterance.rate = 0.98;
      utterance.onend = () => {
        setSpeakingMessageId((prev) => (prev === id ? null : prev));
      };
      utterance.onerror = () => {
        setSpeakingMessageId((prev) => (prev === id ? null : prev));
      };
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      setSpeakingMessageId((prev) => (prev === id ? null : prev));
      return false;
    }
  };

  const handleSpeakMessage = async (
    id: string,
    text: string,
    profileOverride?: ExecutiveAgentProfile
  ) => {
    const clean = text.trim();
    if (!clean) return;
    handleStopSpeaking();
    setVoiceError('');
    setSpeakingMessageId(id);

    const team = executiveTeamRef.current;
    const prof = profileOverride || getAgentById(team.profiles, team.activeAgentId);

    try {
      const res = await apiFetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          voice: prof.voiceName,
          style: prof.voiceStyle,
          speakerName: prof.name,
        }),
      });
      const data = await parseJsonResponse<{
        audioBase64?: string;
        mimeType?: string;
        error?: string;
        fallbackToBrowserSpeech?: boolean;
      }>(res, '/api/ai/tts');
      if (data.fallbackToBrowserSpeech) {
        if (speakWithBrowserFallback(id, clean)) {
          return;
        }
      }
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || `Voice synthesis failed (${res.status})`);
      }

      const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
      activeAudioRef.current = audio;
      audio.onended = () => {
        if (activeAudioRef.current === audio) {
          activeAudioRef.current = null;
        }
        setSpeakingMessageId((prev) => (prev === id ? null : prev));
      };
      audio.onerror = () => {
        if (activeAudioRef.current === audio) {
          activeAudioRef.current = null;
        }
        setSpeakingMessageId((prev) => (prev === id ? null : prev));
        setVoiceError('Audio playback could not start in this browser.');
      };
      await audio.play();
    } catch (err) {
      setSpeakingMessageId((prev) => (prev === id ? null : prev));
      setVoiceError(
        err instanceof Error ? err.message : 'Unable to generate natural speaking voice right now.'
      );
    }
  };

  const handleSetActiveAgent = (agentId: ExecutiveAgentId) => {
    setExecutiveTeam((prev) => ({ ...prev, activeAgentId: agentId }));
  };

  const handleSetAutoSpeak = (enabled: boolean) => {
    setExecutiveTeam((prev) => ({ ...prev, autoSpeak: enabled }));
    if (!enabled) {
      handleStopSpeaking();
    }
  };

  const handleUpdateAgentProfile = (
    agentId: ExecutiveAgentId,
    updates: Partial<ExecutiveAgentProfile>
  ) => {
    setExecutiveTeam((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) => (p.id === agentId ? { ...p, ...updates } : p)),
    }));
    const target = getAgentById(executiveTeamRef.current.profiles, agentId);
    showToast(`Updated ${target.name}'s profile, voice & standing strategy.`);
  };

  const handleAddInstructionDoc = (doc: AgentInstructionDoc) => {
    setExecutiveTeam((prev) => ({
      ...prev,
      docs: [doc, ...prev.docs].slice(0, 60),
    }));
    showToast(`Saved "${doc.title}" into Agent SOP & Knowledge Vault.`);
  };

  const handleToggleInstructionDoc = (docId: string) => {
    setExecutiveTeam((prev) => ({
      ...prev,
      docs: prev.docs.map((d) => (d.id === docId ? { ...d, active: !d.active } : d)),
    }));
  };

  const handleDeleteInstructionDoc = (docId: string) => {
    setExecutiveTeam((prev) => ({
      ...prev,
      docs: prev.docs.filter((d) => d.id !== docId),
    }));
    showToast('Removed document from Agent Knowledge Vault.');
  };

  const handleSaveLearningFromReply = (msg: AgentChatMessage) => {
    const targetAgentId = msg.agentId || executiveTeamRef.current.activeAgentId;
    const prof = getAgentById(executiveTeamRef.current.profiles, targetAgentId);
    const snippet = msg.text.replace(/\s+/g, ' ').trim().slice(0, 900);
    if (!snippet) return;

    const newDoc: AgentInstructionDoc = {
      id: generateSafeId('doc'),
      title: `${prof.name} Learning · ${new Date().toLocaleDateString()}`,
      category: 'learning',
      targetAgentId,
      content: snippet,
      active: true,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    setExecutiveTeam((prev) => ({
      ...prev,
      docs: [newDoc, ...prev.docs].slice(0, 60),
    }));
    showToast(`Upgraded ${prof.name}'s permanent playbook memory.`);
  };

  const handleLaunchBizMealsBlueprint = async () => {
    if (launchingBizMeals) return;
    setLaunchingBizMeals(true);
    try {
      const plan = buildBizMealsStartupBlueprint(workspaceRef.current, ownerId);
      if (
        plan.projects.length === 0 &&
        plan.tasks.length === 0 &&
        plan.clients.length === 0 &&
        plan.campaigns.length === 0
      ) {
        showToast('BizMeals Startup Master Blueprint (6 workstreams) is already active in your ERP.');
        return;
      }

      if (isLiveCloud) {
        await Promise.all([
          ...plan.projects.map((p) => createProjectDoc(p)),
          ...plan.tasks.map((t) => createTaskDoc(t)),
          ...plan.clients.map((c) => createClientDoc(c)),
          ...plan.campaigns.map((cm) => createCampaignDoc(cm)),
        ]);
      }

      setWorkspace((prev) => ({
        ...prev,
        projects: [...plan.projects, ...prev.projects],
        tasks: [...plan.tasks, ...prev.tasks],
        clients: [...plan.clients, ...prev.clients],
        campaigns: [...plan.campaigns, ...prev.campaigns],
      }));

      if (plan.projects[0]) {
        setSelectedProjectId(plan.projects[0].id);
      }

      showToast(
        `BizMeals launched: ${plan.projects.length} project(s), ${plan.tasks.length} C-Suite task(s), ${plan.clients.length} corporate client(s), ${plan.campaigns.length} campaign(s).`
      );
    } catch (err) {
      console.error('Failed to launch BizMeals blueprint:', err);
      showToast('Could not finish launching BizMeals blueprint. Please try again.');
    } finally {
      setLaunchingBizMeals(false);
    }
  };

  // Lifted AI Agent command runner so switching tabs never drops an active run
  const handleRunAgentCommand = async (
    rawText: string,
    options?: { speakReply?: boolean }
  ) => {
    const clean = rawText.trim();
    if (!clean || agentLoading) return;

    setAgentError('');
    setAgentLastFailedPrompt('');
    const team = executiveTeamRef.current;
    const activeProf = getAgentById(team.profiles, team.activeAgentId);
    const agentSystemOverlay = buildAgentSystemOverlay(activeProf.id, team.profiles, team.docs);

    const userMsg: AgentChatMessage = {
      id: generateSafeId('u'),
      role: 'user',
      text: clean,
    };
    const nextHistory = [...agentMessagesRef.current, userMsg].slice(-8).map((m) => ({
      role: m.role,
      text: m.text,
    }));
    setAgentMessages((prev) => [...prev, userMsg]);
    setAgentLoading(true);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 55000);

    try {
      const latestWorkspace = workspaceRef.current;
      const latestSettings = settingsRef.current;

      const res = await apiFetch('/api/ai/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: clean,
          history: nextHistory.slice(0, -1),
          workspaceContext: buildFullWorkspaceContextForAgent(latestWorkspace, latestSettings),
          agentSystemOverlay,
          agentName: activeProf.name,
        }),
      });
      const data = await parseJsonResponse<{
        reply?: string;
        toolCalls?: RawAgentToolCall[];
        error?: string;
      }>(res, '/api/ai/agent');
      if (!res.ok) {
        throw new Error(data.error || `AI Project Manager request failed (${res.status})`);
      }

      const rawCalls = Array.isArray(data.toolCalls) ? data.toolCalls : [];
      // Re-read the freshest workspace right before planning & executing
      const bundle = normalizeAndPlanAgentActions(rawCalls, workspaceRef.current, ownerId);

      let executionResults: AgentActionExecutionResult[] = [];
      let applied = false;

      if (bundle.actions.length > 0 && agentAutoExecute) {
        executionResults = await handleExecuteAgentBundle(bundle);
        applied = true;
      } else if (bundle.actions.length > 0) {
        executionResults = bundle.actions.map((act) => ({
          actionId: act.id,
          toolName: act.toolName,
          summary: act.summary,
          details: act.details,
          status: 'planned',
          targetModule: act.targetModule,
          focusProjectId: act.focusProjectId,
          whatsappMemberId: act.whatsappMemberId,
          reportProjectId: act.reportProjectId,
        }));
      }

      const unrecordedActionNotice = detectUnrecordedActionIntent(clean, bundle.actions.length);

      const aiMsg: AgentChatMessage = {
        id: generateSafeId('a'),
        role: 'assistant',
        agentId: activeProf.id,
        agentName: activeProf.name,
        agentRole: activeProf.roleTitle,
        text: data.reply || 'Done.',
        sourcePrompt: clean,
        plannedBundle: bundle.actions.length > 0 ? bundle : undefined,
        executionResults,
        applied,
        warnings: bundle.warnings,
        unrecordedActionNotice,
      };
      setAgentMessages((prev) => [...prev, aiMsg]);

      if (executiveTeamRef.current.autoSpeak || options?.speakReply) {
        void handleSpeakMessage(aiMsg.id, aiMsg.text, activeProf);
      }
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      setAgentError(
        isTimeout
          ? `${activeProf.name} took too long to respond due to temporary AI traffic. Tap Retry to send again.`
          : err instanceof Error
            ? err.message
            : 'Unable to reach AI Project Manager Agent.'
      );
      setAgentLastFailedPrompt(clean);
    } finally {
      window.clearTimeout(timeoutId);
      setAgentLoading(false);
    }
  };

  const handleApplyPlannedAgentMessage = async (msgId: string, bundle: PlannedAgentBundle) => {
    setAgentApplyingId(msgId);
    try {
      const results = await handleExecuteAgentBundle(bundle);
      setAgentMessages((prev) =>
        prev.map((m) =>
          m.id === msgId ? { ...m, executionResults: results, applied: true } : m
        )
      );
    } finally {
      setAgentApplyingId(null);
    }
  };

  const handleClearAgentChat = () => {
    handleStopSpeaking();
    setAgentMessages([]);
    setAgentError('');
    setAgentLastFailedPrompt('');
    setVoiceError('');
  };

  const sharedAgentController: SharedAiAgentController = {
    messages: agentMessages,
    autoExecute: agentAutoExecute,
    loading: agentLoading,
    applyingId: agentApplyingId,
    error: agentError,
    lastFailedPrompt: agentLastFailedPrompt,
    isLiveCloud,
    executiveTeam,
    speakingMessageId,
    voiceError,
    bizMealsProjectCount,
    launchingBizMeals,
    setAutoExecute: setAgentAutoExecute,
    setActiveAgent: handleSetActiveAgent,
    setAutoSpeak: handleSetAutoSpeak,
    updateAgentProfile: handleUpdateAgentProfile,
    addInstructionDoc: handleAddInstructionDoc,
    toggleInstructionDoc: handleToggleInstructionDoc,
    deleteInstructionDoc: handleDeleteInstructionDoc,
    speakMessage: handleSpeakMessage,
    stopSpeaking: handleStopSpeaking,
    saveLearningFromReply: handleSaveLearningFromReply,
    launchBizMealsBlueprint: handleLaunchBizMealsBlueprint,
    runCommand: handleRunAgentCommand,
    applyPlannedMessage: handleApplyPlannedAgentMessage,
    clearMessages: handleClearAgentChat,
  };

  const handleNavigateFromAgent = (mod: AdminModule, focusProjectId?: string) => {
    if (focusProjectId) {
      setSelectedProjectId(focusProjectId);
    }
    setPortalMode('admin');
    setActiveModule(mod);
  };

  const openGoogleWorkspace = (target: WorkspaceLaunchTarget) => {
    setPortalMode('admin');
    setWorkspaceLaunchTarget(target);
    setActiveModule('sheets');
  };

  // Standalone Tokenized Client Milestone Portal View
  if (activeClientPortalToken) {
    const localPortalRecord =
      clientPortals.find((p) => p.token === activeClientPortalToken) || null;
    return (
      <ClientMilestonePortalView
        token={activeClientPortalToken}
        localRecord={localPortalRecord}
        isAdminPreview={clientPortalIsPreview}
        onExitPortal={() => {
          setActiveClientPortalToken(null);
          setClientPortalIsPreview(false);
          if (window.location.search.includes('clientPortal=')) {
            window.history.replaceState({}, '', window.location.pathname);
          }
        }}
      />
    );
  }

  // Standalone Candidate Self-Onboarding Route View
  if (activeOnboardingInvite) {
    return (
      <CandidateOnboardingPortal
        invite={activeOnboardingInvite}
        onCompleteOnboarding={handleCompleteCandidateOnboarding}
        onCancel={() => {
          setActiveOnboardingInvite(null);
          if (window.location.search.includes('invite=')) {
            window.history.replaceState({}, '', window.location.pathname);
          }
        }}
        onEnterEmployeePortal={(memberUserId) => {
          setActiveOnboardingInvite(null);
          if (window.location.search.includes('invite=')) {
            window.history.replaceState({}, '', window.location.pathname);
          }
          setActiveEmployeeUserId(memberUserId);
          setPortalMode('employee');
        }}
      />
    );
  }

  // Require Operator or Google sign-in before revealing the ERP dashboard
  if (!authReady && !operatorUser) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-blue-700 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-slate-500">Checking workspace authentication...</p>
        </div>
      </div>
    );
  }

  if (!authUser && !operatorUser) {
    return (
      <LoginGateView
        businessName={settings.businessName}
        authLoading={authLoading}
        onGoogleSignIn={handleGoogleSignIn}
        onOperatorAuthenticated={(user) => {
          setOperatorUser(user);
          setIsAdminAccount(true);
          setPortalMode('admin');
          showToast(`Signed in as ${user.username}`);
        }}
      />
    );
  }

  const activeNavMeta = ADMIN_NAV_ITEMS.find((n) => n.id === activeModule) || ADMIN_NAV_ITEMS[0];
  const adminMember = workspace.teamMembers.find((m) => m.role === 'admin');
  const activeEmployeeMember =
    workspace.teamMembers.find((m) => m.userId === activeEmployeeUserId) ||
    workspace.teamMembers.find((m) => m.role !== 'admin') ||
    workspace.teamMembers[0] ||
    null;

  const primaryTopAction = () => {
    if (portalMode === 'employee') {
      return {
        label: 'Admin View',
        onClick: () => setPortalMode('admin'),
        show: isAdminAccount,
      };
    }
    if (activeModule === 'daily_work') {
      return {
        label: 'Employee View',
        onClick: () => setPortalMode('employee'),
        show: true,
      };
    }
    return {
      label: 'Work Hub',
      onClick: () => setActiveModule('daily_work'),
      show: true,
    };
  };

  const topCta = primaryTopAction();
  const showSplitAiPane =
    agentDrawerOpen && portalMode === 'admin' && activeModule !== 'ai';
  const splitAiPaneEl = showSplitAiPane ? (
    <AiAgentDrawer
      agent={sharedAgentController}
      activeModule={activeModule}
      activeModuleLabel={activeNavMeta.label}
      dockSide={agentDockSide}
      paneWidth={agentPaneWidth}
      onToggleSide={() =>
        setAgentDockSide((prev) => (prev === 'right' ? 'left' : 'right'))
      }
      onChangeWidth={(width) => setAgentPaneWidth(width)}
      onClose={() => setAgentDrawerOpen(false)}
      onNavigateModule={handleNavigateFromAgent}
      onQuickWhatsApp={(memberId) => {
        setQuickWhatsAppMemberId(memberId);
        setActiveModule('daily_work');
      }}
      onOpenClientReport={(pid) => setReportProjectId(pid)}
      onOpenPlaybooks={() => {
        setAiInitialTab('playbooks');
        setPortalMode('admin');
        setActiveModule('ai');
      }}
    />
  ) : null;

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation (256px desktop, collapsible mobile drawer) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-150 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex flex-col min-h-0 overflow-y-auto">
          {/* Brand Wordmark */}
          <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
            <span className="text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap truncate">
              {settings.businessName}
            </span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Separate Admin vs Employee Portal Switcher + Quick Search */}
          <div className="p-3 border-b border-slate-100 space-y-2.5">
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                disabled={!isAdminAccount}
                onClick={() => {
                  setPortalMode('admin');
                  setMobileMenuOpen(false);
                }}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap disabled:opacity-40 ${
                  portalMode === 'admin'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Admin ERP
              </button>
              <button
                type="button"
                onClick={() => {
                  setPortalMode('employee');
                  setMobileMenuOpen(false);
                }}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  portalMode === 'employee'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Employee Portal
              </button>
            </div>

            {portalMode === 'admin' && (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setCommandOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-xs text-slate-500 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <Search className="w-3.5 h-3.5 shrink-0" />
                    <span>Quick Search...</span>
                  </span>
                  <kbd className="font-mono text-[10px] text-slate-400">Ctrl K</kbd>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (activeModule === 'ai') {
                      setActiveModule('overview');
                      setAgentDrawerOpen(true);
                    } else {
                      setAgentDrawerOpen((prev) => !prev);
                    }
                    setMobileMenuOpen(false);
                  }}
                  aria-pressed={showSplitAiPane}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 text-xs font-medium border rounded-md transition-colors ${
                    showSplitAiPane
                      ? 'bg-blue-700 text-white border-blue-700 hover:bg-blue-800'
                      : 'text-blue-800 bg-blue-50/80 hover:bg-blue-100/80 border-blue-200'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <Bot className="w-3.5 h-3.5 shrink-0" />
                    <span>{showSplitAiPane ? 'Split AI: On' : 'Split AI View'}</span>
                  </span>
                  <kbd
                    className={`font-mono text-[10px] ${
                      showSplitAiPane ? 'text-blue-100' : 'text-blue-700'
                    }`}
                  >
                    Alt A
                  </kbd>
                </button>
              </div>
            )}
          </div>

          {/* Navigation Links */}
          <nav aria-label="Main workspace navigation" className="p-3 space-y-1">
            {portalMode === 'admin' ? (
              ADMIN_NAV_ITEMS.filter((item) =>
                isModuleVisibleInNav(currentRole, item.id, settings)
              ).map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveModule(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-blue-50 text-blue-800'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })
            ) : (
              <div className="space-y-1">
                <div className="px-3 py-2 text-sm font-medium rounded-lg bg-blue-50 text-blue-800 flex items-center gap-2.5">
                  <ClipboardCheck className="w-4 h-4 shrink-0" />
                  <span>My Tasks & Field SOPs</span>
                </div>
                <p className="px-3 pt-2 text-xs text-slate-500 leading-relaxed">
                  Scoped workspace for employees, freelancers, part-timers, and field crew. Only assigned tasks and SOPs appear here.
                </p>
              </div>
            )}
          </nav>
        </div>

        {/* Account & Google Workspace Footer */}
        <div className="p-3 border-t border-slate-200 space-y-2.5 bg-slate-50/70">
          {authUser ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-blue-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {(authUser.displayName || authUser.email || 'U').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {authUser.displayName || 'Workspace User'}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">{authUser.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          ) : operatorUser ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {operatorUser.username.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {operatorUser.username}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">Operator Session</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={authLoading}
                className="w-full px-3 py-1.5 text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md transition-colors disabled:opacity-60"
              >
                {authLoading ? 'Connecting...' : 'Connect Google Sync'}
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <GoogleSignInButton
                onClick={() => void handleGoogleSignIn()}
                disabled={authLoading}
                label={authLoading ? 'Signing in...' : 'Sign in with Google'}
                fullWidth
              />
            </div>
          )}
        </div>
      </aside>

      {/* Side-by-Side AI Split Pane (Left Docked) */}
      {agentDockSide === 'left' && splitAiPaneEl}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 whitespace-nowrap hidden sm:inline">
                {portalMode === 'admin' ? 'Admin ERP' : 'Employee Portal'}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <h1 className="font-semibold text-slate-900 truncate">
                {portalMode === 'admin' ? activeNavMeta.label : 'My Tasks & Field SOPs'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {topCta.show && (
              <button
                type="button"
                onClick={topCta.onClick}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {topCta.label}
              </button>
            )}
          </div>
        </header>

        {/* Subtle Non-Intrusive Feedback Banner */}
        {toast && (
          <div
            role="status"
            className="erp-card-enter mx-4 sm:mx-6 mt-4 px-4 py-2.5 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-lg flex items-center justify-between gap-3"
          >
            <span className="inline-flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              {toast}
            </span>
            <button
              type="button"
              onClick={() => setToast('')}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <main className="@container flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto">
          {cloudLoading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-28 bg-white border border-slate-200 rounded-lg animate-pulse"
                  />
                ))}
              </div>
              <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />
            </div>
          ) : (
            <div
              key={portalMode === 'employee' ? 'portal-employee' : `module-${activeModule}`}
              data-testid="erp-active-view"
              className="erp-view-enter"
            >
              {portalMode === 'employee' ? (
                <EmployeePortalView
                  activeMember={activeEmployeeMember}
                  allMembers={workspace.teamMembers}
                  canSwitchMember={isAdminAccount}
                  onSelectMember={setActiveEmployeeUserId}
                  projects={workspace.projects}
                  tasks={workspace.tasks}
                  adminPhone={settings.adminWhatsappPhone || adminMember?.whatsappPhone || '+14155550101'}
                  onUpdateTask={handleUpdateTask}
                  onToggleSopStep={handleToggleSopStep}
                />
              ) : (
                <>
              {activeModule === 'overview' && (
                <OverviewView
                  workspace={workspace}
                  currencyCode={settings.currencyCode}
                  onNavigate={setActiveModule}
                  onQuickWhatsApp={(memberId) => {
                    setQuickWhatsAppMemberId(memberId);
                    setActiveModule('daily_work');
                  }}
                  isLiveCloud={isLiveCloud}
                  onLoadSampleData={handleLoadSampleData}
                  loadingSample={seedingSample}
                />
              )}

              {activeModule === 'projects' && (
                <ProjectsSopView
                  projects={workspace.projects}
                  tasks={workspace.tasks}
                  teamMembers={workspace.teamMembers}
                  ownerId={ownerId}
                  currencyCode={settings.currencyCode}
                  initialSelectedProjectId={selectedProjectId}
                  onCreateProject={handleCreateProject}
                  onUpdateProject={handleUpdateProject}
                  onDeleteProject={handleDeleteProject}
                  onToggleSopStep={handleToggleSopStep}
                  onAddSopStep={handleAddSopStep}
                  onDeleteSopStep={handleDeleteSopStep}
                  onUpdateProjectMilestones={handleUpdateProjectMilestones}
                  onUpdateProjectStatus={handleUpdateProjectStatus}
                  onOpenClientReport={(pid) => setReportProjectId(pid)}
                  onOpenWorkHub={() => setActiveModule('daily_work')}
                  onOpenGoogleWorkspace={openGoogleWorkspace}
                />
              )}

              {activeModule === 'daily_work' && (
                <DailyWorkWhatsAppView
                  tasks={workspace.tasks}
                  projects={workspace.projects}
                  teamMembers={workspace.teamMembers}
                  settings={settings}
                  ownerId={ownerId}
                  initialWhatsAppMemberId={quickWhatsAppMemberId}
                  onClearInitialWhatsApp={() => setQuickWhatsAppMemberId(null)}
                  onCreateTask={handleCreateTask}
                  onUpdateTask={handleUpdateTask}
                  onDeleteTask={handleDeleteTask}
                  onOpenClientReport={(pid) =>
                    setReportProjectId(pid || workspace.projects[0]?.id || null)
                  }
                  hasActiveN8nWorkflows={automationFlows.some((f) => f.active)}
                  onDispatchBulkN8n={(batch: BroadcastBatchRecord) => {
                    triggerAutomationsForEvent('task.assigned', {
                      broadcastBatchId: batch.id,
                      broadcastLabel: batch.label,
                      recipientCount: batch.totalRecipients,
                      recipients: batch.recipients.map((r) => ({
                        fullName: r.fullName,
                        whatsappPhone: r.whatsappPhone,
                        openTaskCount: r.openTaskCount,
                        message: r.message,
                      })),
                    });
                    showToast(
                      `Bulk WhatsApp batch (${batch.totalRecipients} team members) logged and sent to active n8n workflows.`
                    );
                  }}
                />
              )}

              {activeModule === 'clients' && (
                <ClientsMarketingView
                  clients={workspace.clients}
                  campaigns={workspace.campaigns}
                  projects={workspace.projects}
                  teamMembers={workspace.teamMembers}
                  ownerId={ownerId}
                  currencyCode={settings.currencyCode}
                  onCreateClient={handleCreateClient}
                  onCreateTask={handleCreateTask}
                  onUpdateClientStage={handleUpdateClientStage}
                  onUpdateClient={handleUpdateClient}
                  onDeleteClient={handleDeleteClient}
                  onConvertClientToProject={handleConvertClientToProject}
                  onCreateCampaign={handleCreateCampaign}
                  onUpdateCampaign={handleUpdateCampaign}
                  onDeleteCampaign={handleDeleteCampaign}
                  onOpenGoogleWorkspace={openGoogleWorkspace}
                />
              )}

              {activeModule === 'hr' && (
                <HrOnboardingView
                  teamMembers={workspace.teamMembers}
                  invites={workspace.invites}
                  ownerId={ownerId}
                  onCreateInvite={handleCreateInvite}
                  onRevokeInvite={handleRevokeInvite}
                  onOpenOnboardingPreview={(inv) => setActiveOnboardingInvite(inv)}
                  onUpdateMemberRole={handleUpdateMemberRole}
                  onCreateMember={handleCreateMember}
                />
              )}

              {activeModule === 'sheets' && (
                <GoogleWorkspaceSuiteView
                  workspace={workspace}
                  ownerId={ownerId}
                  businessName={settings.businessName}
                  currencyCode={settings.currencyCode}
                  accessToken={accessToken}
                  launchTarget={workspaceLaunchTarget}
                  onConsumedLaunchTarget={() => setWorkspaceLaunchTarget(null)}
                  onConnectGoogle={handleGoogleSignIn}
                  onImportClients={handleImportClients}
                />
              )}

              {activeModule === 'automations' && (
                <AutomationsN8nView
                  workspace={workspace}
                  flows={automationFlows}
                  runLogs={automationLogs}
                  onCreateFlow={(flow) => {
                    setAutomationFlows((prev) => [flow, ...prev]);
                    showToast(`Automation "${flow.name}" created.`);
                  }}
                  onUpdateFlow={(flowId, updates) => {
                    setAutomationFlows((prev) =>
                      prev.map((f) => (f.id === flowId ? { ...f, ...updates } : f))
                    );
                  }}
                  onDeleteFlow={(flowId) => {
                    setAutomationFlows((prev) => prev.filter((f) => f.id !== flowId));
                    showToast('Automation flow removed.');
                  }}
                  onTestRunFlow={(flow) => executeSingleAutomationFlow(flow, undefined, true)}
                  onApplyInboundEvent={handleApplyInboundN8nEvent}
                  onOpenAiPrompt={() => setAgentDrawerOpen(true)}
                />
              )}

              {activeModule === 'ai' && (
                <AiAssistantView
                  workspace={workspace}
                  settings={settings}
                  agent={sharedAgentController}
                  onApplySopStepsToProject={handleApplyAiSopSteps}
                  onNavigateModule={handleNavigateFromAgent}
                  onQuickWhatsApp={(memberId) => {
                    setQuickWhatsAppMemberId(memberId);
                    setActiveModule('daily_work');
                  }}
                  onOpenClientReport={(pid) => setReportProjectId(pid)}
                  initialTab={aiInitialTab}
                  onConsumedInitialTab={() => setAiInitialTab(undefined)}
                />
              )}

              {activeModule === 'settings' && (
                <WorkspaceSettingsView
                  settings={settings}
                  workspace={workspace}
                  onSaveSettings={handleSaveSettings}
                />
              )}
                </>
              )}
            </div>
          )}
        </main>

        {/* Quiet Footer */}
        <footer className="px-6 py-3 border-t border-slate-200 bg-white text-xs text-slate-500 flex items-center justify-between gap-2">
          <span>{settings.businessName} · Operations, HR, Marketing, Clients &amp; AI</span>
          <span>© {new Date().getFullYear()} {settings.businessName}</span>
        </footer>
      </div>

      {/* Side-by-Side AI Split Pane (Right Docked) */}
      {agentDockSide === 'right' && splitAiPaneEl}

      {/* Client Delivery & Completion Report Modal */}
      {reportProjectId && (
        <ClientReportModal
          projects={workspace.projects}
          initialProjectId={reportProjectId}
          tasks={workspace.tasks}
          clients={workspace.clients}
          clientPortals={clientPortals}
          businessName={settings.businessName}
          currencyCode={settings.currencyCode}
          onClose={() => setReportProjectId(null)}
          onPitchNextProject={handlePitchNextProject}
          onGeneratePortalLink={handleGeneratePortalLink}
          onRevokePortalLink={handleRevokePortalLink}
          onRotatePortalLink={handleRotatePortalLink}
          onPreviewPortal={(token) => {
            setReportProjectId(null);
            setActiveClientPortalToken(token);
            setClientPortalIsPreview(true);
          }}
        />
      )}

      {/* Global Command Search Palette (Ctrl+K / ⌘K) */}
      {commandOpen && (
        <CommandPaletteModal
          workspace={workspace}
          onClose={() => setCommandOpen(false)}
          onNavigateModule={(mod) => {
            setPortalMode('admin');
            setActiveModule(mod);
          }}
          onSwitchEmployeePortal={() => setPortalMode('employee')}
          onOpenClientReport={() =>
            setReportProjectId(workspace.projects[0]?.id || null)
          }
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <OpsPulseApp />
    </ErrorBoundary>
  );
}
