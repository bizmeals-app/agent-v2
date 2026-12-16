import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderPlus,
  HardDrive,
  Layers,
  Mail,
  Presentation,
  RefreshCw,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { CurrencyCode, LinkedInClientItem, WorkspaceState } from '../types';
import { formatCurrency } from '../utils/erpLogic';
import { getTodayIsoDate, shiftIsoDate } from '../utils/milestoneLogic';
import { buildFilterTransitionKey, getStaggerClass } from '../utils/motionHelpers';
import {
  buildCalendarEventPayloadsFromProject,
  buildExecutiveDeckSlides,
  buildMarketingCampaignBriefDocContent,
  buildProjectCharterDocContent,
  classifyDriveFile,
  computeErpMarketingReadiness,
  validateEmailDraftInput,
} from '../utils/workspaceBuilders';
import {
  createCalendarEvent,
  createDriveFolder,
  createGmailDraft,
  createGoogleDoc,
  createGoogleSlidesDeck,
  deleteCalendarEvent,
  DriveFileItem,
  GoogleCalendarEventItem,
  GoogleDocSummary,
  listDriveFiles,
  listUpcomingCalendarEvents,
  provisionProjectDriveFolderKit,
  readGoogleDocSummary,
  sendGmailMessage,
  trashDriveFile,
  WorkspaceApiError,
} from '../services/googleWorkspaceApi';
import { GoogleSignInButton } from './GoogleSignInButton';
import { SheetsSyncView } from './SheetsSyncView';
import { WorkspaceConfirmDialog, WorkspaceConfirmRequest } from './WorkspaceConfirmDialog';

export type WorkspaceSuiteTab =
  | 'hub'
  | 'drive'
  | 'docs'
  | 'slides'
  | 'sheets'
  | 'calendar_gmail';

export interface WorkspaceLaunchTarget {
  tab?: WorkspaceSuiteTab;
  projectId?: string;
  campaignId?: string;
  clientId?: string;
}

interface GoogleWorkspaceSuiteViewProps {
  workspace: WorkspaceState;
  ownerId: string;
  businessName: string;
  currencyCode: CurrencyCode;
  accessToken: string | null;
  launchTarget?: WorkspaceLaunchTarget | null;
  onConsumedLaunchTarget?: () => void;
  onConnectGoogle: () => Promise<void>;
  onImportClients: (clients: LinkedInClientItem[]) => Promise<void>;
}

interface CreatedAssetLogItem {
  id: string;
  service: 'Drive' | 'Docs' | 'Slides' | 'Calendar' | 'Gmail';
  title: string;
  url?: string;
  createdAt: string;
}

const SUITE_TABS: Array<{ id: WorkspaceSuiteTab; label: string; icon: typeof HardDrive }> = [
  { id: 'hub', label: 'Workspace Hub', icon: Layers },
  { id: 'drive', label: 'Google Drive', icon: HardDrive },
  { id: 'docs', label: 'Docs Studio', icon: FileText },
  { id: 'slides', label: 'Slides Studio', icon: Presentation },
  { id: 'sheets', label: 'Sheets Sync', icon: FileSpreadsheet },
  { id: 'calendar_gmail', label: 'Calendar & Gmail', icon: Calendar },
];

export function GoogleWorkspaceSuiteView({
  workspace,
  ownerId,
  businessName,
  currencyCode,
  accessToken,
  launchTarget,
  onConsumedLaunchTarget,
  onConnectGoogle,
  onImportClients,
}: GoogleWorkspaceSuiteViewProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceSuiteTab>(launchTarget?.tab || 'hub');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [needsReauth, setNeedsReauth] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<WorkspaceConfirmRequest | null>(null);
  const [createdAssets, setCreatedAssets] = useState<CreatedAssetLogItem[]>([]);

  // Shared context selectors
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    launchTarget?.projectId || workspace.projects[0]?.id || ''
  );
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(
    launchTarget?.campaignId || workspace.campaigns[0]?.id || ''
  );

  // Drive state (live API only — never mocked)
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveLoadedOnce, setDriveLoadedOnce] = useState(false);
  const [driveSearch, setDriveSearch] = useState('');
  const [driveTypeFilter, setDriveTypeFilter] = useState<'all' | 'folder' | 'doc' | 'slides' | 'sheet'>('all');
  const [newFolderName, setNewFolderName] = useState('');

  // Docs Studio state
  const [docMode, setDocMode] = useState<'project_charter' | 'marketing_brief'>('project_charter');
  const [inspectDocInput, setInspectDocInput] = useState('');
  const [inspectedDoc, setInspectedDoc] = useState<GoogleDocSummary | null>(null);

  // Slides Studio state
  const [deckMode, setDeckMode] = useState<'project_review' | 'marketing_pitch' | 'executive_board'>('project_review');

  // Calendar & Gmail state
  const [calendarEvents, setCalendarEvents] = useState<GoogleCalendarEventItem[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarLoadedOnce, setCalendarLoadedOnce] = useState(false);
  const [campaignEventDate, setCampaignEventDate] = useState(shiftIsoDate(getTodayIsoDate(), 2));
  const [emailClientId, setEmailClientId] = useState(
    launchTarget?.clientId || workspace.clients[0]?.id || ''
  );
  const [emailTo, setEmailTo] = useState(workspace.clients[0]?.email || '');
  const [emailSubject, setEmailSubject] = useState(
    workspace.clients[0]
      ? `${workspace.clients[0].company} — Weekly Progress & Growth Update`
      : `${businessName} — Project & Marketing Update`
  );
  const [emailBody, setEmailBody] = useState(
    workspace.clients[0]
      ? `Hi ${workspace.clients[0].name},\n\nSharing a quick update on your deliverables, active milestones, and next growth sprint from ${businessName}.\n\nBest regards,\n${businessName} Operations Team`
      : `Hi,\n\nSharing our latest project milestone and marketing campaign update from ${businessName}.\n\nBest regards,\n${businessName} Team`
  );

  // Apply deep-link context from Projects or Clients & Marketing
  useEffect(() => {
    if (!launchTarget) return;
    if (launchTarget.tab) setActiveTab(launchTarget.tab);
    if (launchTarget.projectId) {
      setSelectedProjectId(launchTarget.projectId);
      setDocMode('project_charter');
      setDeckMode('project_review');
    }
    if (launchTarget.campaignId) {
      setSelectedCampaignId(launchTarget.campaignId);
      setDocMode('marketing_brief');
      setDeckMode('marketing_pitch');
    }
    if (launchTarget.clientId) {
      const cli = workspace.clients.find((c) => c.id === launchTarget.clientId);
      if (cli) {
        setEmailClientId(cli.id);
        setEmailTo(cli.email);
        setEmailSubject(`${cli.company} — Executive Update & Next Steps`);
        setEmailBody(
          `Hi ${cli.name},\n\nFollowing up on ${cli.company} (${cli.stage.replace('_', ' ')}). Here is our latest milestone & campaign update from ${businessName}.\n\nNotes: ${cli.notes || 'Ready to review next steps together.'}\n\nBest regards,\n${businessName} Team`
        );
      }
    }
    onConsumedLaunchTarget?.();
  }, [launchTarget, workspace.clients, businessName, onConsumedLaunchTarget]);

  const activeProject =
    workspace.projects.find((p) => p.id === selectedProjectId) || workspace.projects[0] || null;
  const activeCampaign =
    workspace.campaigns.find((c) => c.id === selectedCampaignId) || workspace.campaigns[0] || null;
  const readiness = computeErpMarketingReadiness(workspace);

  const docPreview =
    docMode === 'project_charter' && activeProject
      ? buildProjectCharterDocContent(activeProject, workspace.tasks, businessName, currencyCode)
      : activeCampaign
      ? buildMarketingCampaignBriefDocContent(
          activeCampaign,
          workspace.clients,
          businessName,
          currencyCode
        )
      : {
          title: `${businessName} — Operations & Marketing Brief`,
          body: 'Add a project or marketing campaign in BizMeals ERP to generate a structured Google Doc brief.',
        };

  const slidesPreview = buildExecutiveDeckSlides(deckMode, {
    workspace,
    project: activeProject,
    campaign: activeCampaign,
    businessName,
    currencyCode,
  });

  const recordAsset = (
    service: CreatedAssetLogItem['service'],
    title: string,
    url?: string
  ) => {
    setCreatedAssets((prev) =>
      [
        {
          id: `${service}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          service,
          title,
          url,
          createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        ...prev,
      ].slice(0, 12)
    );
  };

  const handleApiError = (err: unknown, fallback: string) => {
    if (err instanceof WorkspaceApiError) {
      setErrorMessage(err.message);
      setNeedsReauth(err.requiresReauth);
    } else {
      setErrorMessage(err instanceof Error ? err.message : fallback);
    }
  };

  const refreshDriveFiles = useCallback(async () => {
    if (!accessToken) return;
    setDriveLoading(true);
    setErrorMessage('');
    setNeedsReauth(false);
    try {
      const files = await listDriveFiles(accessToken, {
        search: driveSearch,
        mimeFilter: driveTypeFilter,
        pageSize: 24,
      });
      setDriveFiles(files);
      setDriveLoadedOnce(true);
    } catch (err) {
      handleApiError(err, 'Unable to load Google Drive files.');
    } finally {
      setDriveLoading(false);
    }
  }, [accessToken, driveSearch, driveTypeFilter]);

  const refreshCalendarEvents = useCallback(async () => {
    if (!accessToken) return;
    setCalendarLoading(true);
    setErrorMessage('');
    setNeedsReauth(false);
    try {
      const events = await listUpcomingCalendarEvents(accessToken, 12);
      setCalendarEvents(events);
      setCalendarLoadedOnce(true);
    } catch (err) {
      handleApiError(err, 'Unable to load upcoming Google Calendar events.');
    } finally {
      setCalendarLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken) {
      setDriveFiles([]);
      setCalendarEvents([]);
      setDriveLoadedOnce(false);
      setCalendarLoadedOnce(false);
      return;
    }
    if (activeTab === 'drive' && !driveLoadedOnce) {
      void refreshDriveFiles();
    }
    if (activeTab === 'calendar_gmail' && !calendarLoadedOnce) {
      void refreshCalendarEvents();
    }
  }, [
    accessToken,
    activeTab,
    driveLoadedOnce,
    calendarLoadedOnce,
    refreshDriveFiles,
    refreshCalendarEvents,
  ]);

  /* --- Action Request Handlers (ALL mutating calls require explicit confirmation dialog) --- */

  const requireAuthOrWarn = (actionText: string): boolean => {
    if (!accessToken) {
      setErrorMessage(`Sign in with Google Workspace first to ${actionText}.`);
      setStatusMessage('');
      return false;
    }
    return true;
  };

  const requestProvisionFullProjectKit = () => {
    if (!activeProject) return;
    if (!requireAuthOrWarn('provision a live Google Workspace project kit')) return;

    const charter = buildProjectCharterDocContent(
      activeProject,
      workspace.tasks,
      businessName,
      currencyCode
    );
    const deck = buildExecutiveDeckSlides('project_review', {
      workspace,
      project: activeProject,
      businessName,
      currencyCode,
    });
    const events = buildCalendarEventPayloadsFromProject(activeProject, businessName);

    setPendingConfirm({
      title: `Launch Full Google Workspace Kit for "${activeProject.name}"?`,
      description:
        'This will create a structured Drive folder hub, generate a live Charter Google Doc, build an Executive Google Slides deck inside that folder, and add open milestones to your Google Calendar.',
      items: [
        `Google Drive Folder: ${activeProject.clientName} — ${activeProject.name} (ERP Hub) + 3 subfolders`,
        `Google Doc: ${charter.title}`,
        `Google Slides: ${deck.title} (${deck.slides.length} slides)`,
        `Google Calendar: ${events.length} milestone event(s)`,
      ],
      actionLabel: 'Provision Full Workspace Kit',
      onConfirm: async () => {
        setBusy(true);
        setErrorMessage('');
        setStatusMessage('');
        setNeedsReauth(false);
        try {
          const kit = await provisionProjectDriveFolderKit(
            accessToken!,
            activeProject.name,
            activeProject.clientName
          );
          recordAsset('Drive', kit.rootFolder.name, kit.rootFolder.webViewLink);

          const doc = await createGoogleDoc(
            accessToken!,
            charter.title,
            charter.body,
            kit.subfolders[0]?.id || kit.rootFolder.id
          );
          recordAsset('Docs', doc.title, doc.webViewLink);

          const slides = await createGoogleSlidesDeck(
            accessToken!,
            deck.title,
            deck.slides,
            kit.subfolders[2]?.id || kit.rootFolder.id
          );
          recordAsset('Slides', slides.title, slides.webViewLink);

          for (const ev of events) {
            const createdEv = await createCalendarEvent(accessToken!, ev);
            recordAsset('Calendar', createdEv.summary, createdEv.htmlLink);
          }

          setStatusMessage(
            `Provisioned full Google Workspace kit for "${activeProject.name}": Drive hub, Charter Doc, ${slides.slideCount}-slide Deck, and ${events.length} Calendar milestone(s).`
          );
          if (driveLoadedOnce) void refreshDriveFiles();
          if (calendarLoadedOnce) void refreshCalendarEvents();
        } catch (err) {
          handleApiError(err, 'Failed to provision the full project Workspace kit.');
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const requestCreateDriveFolder = () => {
    if (!requireAuthOrWarn('create a Google Drive folder')) return;
    const cleanName = newFolderName.trim();
    if (cleanName.length < 2) {
      setErrorMessage('Enter a folder name of at least 2 characters.');
      return;
    }
    setPendingConfirm({
      title: `Create Google Drive Folder "${cleanName}"?`,
      description: 'This will create a new folder in your Google Drive root directory.',
      actionLabel: 'Create Folder',
      onConfirm: async () => {
        setBusy(true);
        setErrorMessage('');
        try {
          const folder = await createDriveFolder(accessToken!, cleanName);
          recordAsset('Drive', folder.name, folder.webViewLink);
          setNewFolderName('');
          setStatusMessage(`Created Drive folder "${folder.name}".`);
          await refreshDriveFiles();
        } catch (err) {
          handleApiError(err, 'Failed to create Drive folder.');
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const requestProvisionProjectFolders = () => {
    if (!activeProject) return;
    if (!requireAuthOrWarn('create project folders in Google Drive')) return;
    setPendingConfirm({
      title: `Create 3-Folder Project Hub in Google Drive?`,
      description: `Creates "${activeProject.clientName} — ${activeProject.name} (ERP Hub)" with standardized subfolders for SOPs, Marketing Assets, and Client Decks.`,
      items: ['01_Charters_&_SOPs', '02_Marketing_&_Creative_Assets', '03_Client_Decks_&_Reports'],
      actionLabel: 'Create Project Folder Hub',
      onConfirm: async () => {
        setBusy(true);
        setErrorMessage('');
        try {
          const kit = await provisionProjectDriveFolderKit(
            accessToken!,
            activeProject.name,
            activeProject.clientName
          );
          recordAsset('Drive', kit.rootFolder.name, kit.rootFolder.webViewLink);
          setStatusMessage(`Created Drive hub "${kit.rootFolder.name}" with 3 subfolders.`);
          await refreshDriveFiles();
        } catch (err) {
          handleApiError(err, 'Failed to create project Drive folder kit.');
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const requestTrashDriveFile = (file: DriveFileItem) => {
    if (!requireAuthOrWarn('move a file to Google Drive Trash')) return;
    setPendingConfirm({
      title: `Move "${file.name}" to Google Drive Trash?`,
      description:
        'This moves the selected item to your Google Drive Trash. You can restore it from Google Drive Trash if needed.',
      actionLabel: 'Move to Trash',
      tone: 'danger',
      onConfirm: async () => {
        setBusy(true);
        setErrorMessage('');
        try {
          await trashDriveFile(accessToken!, file.id);
          setDriveFiles((prev) => prev.filter((f) => f.id !== file.id));
          setStatusMessage(`Moved "${file.name}" to Google Drive Trash.`);
        } catch (err) {
          handleApiError(err, 'Failed to move file to Trash.');
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const requestCreateGoogleDoc = () => {
    if (!requireAuthOrWarn('create a live Google Doc')) return;
    setPendingConfirm({
      title: `Create Google Doc "${docPreview.title}"?`,
      description:
        'This will create a new formatted document in your Google Docs account populated with your live BizMeals ERP content.',
      actionLabel: 'Create Google Doc',
      onConfirm: async () => {
        setBusy(true);
        setErrorMessage('');
        try {
          const created = await createGoogleDoc(accessToken!, docPreview.title, docPreview.body);
          recordAsset('Docs', created.title, created.webViewLink);
          setStatusMessage(`Created Google Doc "${created.title}".`);
          if (driveLoadedOnce) void refreshDriveFiles();
        } catch (err) {
          handleApiError(err, 'Failed to create Google Doc.');
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleInspectExistingDoc = async () => {
    if (!requireAuthOrWarn('read a Google Doc')) return;
    if (!inspectDocInput.trim()) {
      setErrorMessage('Paste a Google Docs URL or Document ID to inspect.');
      return;
    }
    setBusy(true);
    setErrorMessage('');
    try {
      const summary = await readGoogleDocSummary(accessToken!, inspectDocInput);
      setInspectedDoc(summary);
      setStatusMessage(`Loaded Google Doc "${summary.title}".`);
    } catch (err) {
      handleApiError(err, 'Could not read that Google Doc.');
    } finally {
      setBusy(false);
    }
  };

  const requestCreateSlidesDeck = () => {
    if (!requireAuthOrWarn('create a live Google Slides deck')) return;
    setPendingConfirm({
      title: `Create Google Slides Presentation "${slidesPreview.title}"?`,
      description: `This will create a new ${slidesPreview.slides.length}-slide presentation in your Google Slides account using your live ERP and marketing metrics.`,
      items: slidesPreview.slides.map((s, idx) => `Slide ${idx + 1}: ${s.title}`),
      actionLabel: 'Create Google Slides Deck',
      onConfirm: async () => {
        setBusy(true);
        setErrorMessage('');
        try {
          const deck = await createGoogleSlidesDeck(
            accessToken!,
            slidesPreview.title,
            slidesPreview.slides
          );
          recordAsset('Slides', deck.title, deck.webViewLink);
          setStatusMessage(`Created ${deck.slideCount}-slide deck "${deck.title}" in Google Slides.`);
          if (driveLoadedOnce) void refreshDriveFiles();
        } catch (err) {
          handleApiError(err, 'Failed to create Google Slides presentation.');
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const requestSyncProjectMilestonesToCalendar = () => {
    if (!activeProject) return;
    if (!requireAuthOrWarn('sync milestones to Google Calendar')) return;
    const events = buildCalendarEventPayloadsFromProject(activeProject, businessName);
    setPendingConfirm({
      title: `Sync ${events.length} Milestone Event(s) to Google Calendar?`,
      description: `Adds open milestones for "${activeProject.name}" as all-day reminders on your primary Google Calendar.`,
      items: events.map((ev) => `${ev.startDate} — ${ev.summary}`),
      actionLabel: 'Sync to Google Calendar',
      onConfirm: async () => {
        setBusy(true);
        setErrorMessage('');
        try {
          for (const ev of events) {
            const created = await createCalendarEvent(accessToken!, ev);
            recordAsset('Calendar', created.summary, created.htmlLink);
          }
          setStatusMessage(
            `Added ${events.length} milestone event(s) for "${activeProject.name}" to Google Calendar.`
          );
          await refreshCalendarEvents();
        } catch (err) {
          handleApiError(err, 'Failed to create Google Calendar events.');
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const requestScheduleCampaignLaunch = () => {
    if (!activeCampaign) return;
    if (!requireAuthOrWarn('schedule a marketing launch on Google Calendar')) return;
    const ev = {
      summary: `[Marketing Launch] ${activeCampaign.name}`,
      description: `Channel: ${activeCampaign.channel.replace('_', ' ')}\nOwner: ${activeCampaign.ownerName}\nBudget: ${formatCurrency(activeCampaign.budget, currencyCode)}\nWorkspace: ${businessName}`,
      startDate: campaignEventDate,
      endDate: shiftIsoDate(campaignEventDate, 1),
    };
    setPendingConfirm({
      title: `Schedule "${activeCampaign.name}" on Google Calendar?`,
      description: `Creates an all-day marketing campaign launch milestone on ${ev.startDate} in your primary Google Calendar.`,
      items: [`${ev.startDate} — ${ev.summary}`],
      actionLabel: 'Add Calendar Event',
      onConfirm: async () => {
        setBusy(true);
        setErrorMessage('');
        try {
          const created = await createCalendarEvent(accessToken!, ev);
          recordAsset('Calendar', created.summary, created.htmlLink);
          setStatusMessage(`Scheduled "${activeCampaign.name}" on ${ev.startDate}.`);
          await refreshCalendarEvents();
        } catch (err) {
          handleApiError(err, 'Failed to schedule campaign event.');
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const requestDeleteCalendarEvent = (ev: GoogleCalendarEventItem) => {
    if (!requireAuthOrWarn('delete a Google Calendar event')) return;
    setPendingConfirm({
      title: `Delete Calendar Event "${ev.summary}"?`,
      description: `This permanently deletes the event scheduled for ${ev.startLabel} from your primary Google Calendar.`,
      actionLabel: 'Delete Event',
      tone: 'danger',
      onConfirm: async () => {
        setBusy(true);
        setErrorMessage('');
        try {
          await deleteCalendarEvent(accessToken!, ev.id);
          setCalendarEvents((prev) => prev.filter((item) => item.id !== ev.id));
          setStatusMessage(`Deleted calendar event "${ev.summary}".`);
        } catch (err) {
          handleApiError(err, 'Failed to delete calendar event.');
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const requestGmailAction = (mode: 'draft' | 'send') => {
    if (!requireAuthOrWarn(mode === 'send' ? 'send an email via Gmail' : 'save a Gmail draft')) {
      return;
    }
    const check = validateEmailDraftInput({ to: emailTo, subject: emailSubject, body: emailBody });
    if (!check.ok) {
      setErrorMessage(check.error || 'Complete the recipient email, subject, and message.');
      return;
    }
    setPendingConfirm({
      title:
        mode === 'send'
          ? `Send Email via Gmail to ${emailTo.trim()}?`
          : `Save Gmail Draft for ${emailTo.trim()}?`,
      description:
        mode === 'send'
          ? 'This will immediately send this message from your connected Gmail account.'
          : 'This will create a saved draft in your Gmail Drafts folder without sending it yet.',
      items: [
        `To: ${emailTo.trim()}`,
        `Subject: ${emailSubject.trim()}`,
        `Preview: ${emailBody.trim().slice(0, 140)}${emailBody.trim().length > 140 ? '...' : ''}`,
      ],
      actionLabel: mode === 'send' ? 'Send Email Now' : 'Save Draft to Gmail',
      tone: mode === 'send' ? 'primary' : 'primary',
      onConfirm: async () => {
        setBusy(true);
        setErrorMessage('');
        try {
          const result =
            mode === 'send'
              ? await sendGmailMessage(accessToken!, {
                  to: emailTo,
                  subject: emailSubject,
                  body: emailBody,
                })
              : await createGmailDraft(accessToken!, {
                  to: emailTo,
                  subject: emailSubject,
                  body: emailBody,
                });
          recordAsset(
            'Gmail',
            `${result.mode === 'sent' ? 'Sent' : 'Draft'}: ${result.subject} (${result.to})`,
            'https://mail.google.com'
          );
          setStatusMessage(
            result.mode === 'sent'
              ? `Email sent via Gmail to ${result.to}.`
              : `Saved Gmail draft "${result.subject}".`
          );
        } catch (err) {
          handleApiError(err, 'Gmail request failed.');
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleSelectEmailClient = (clientId: string) => {
    setEmailClientId(clientId);
    const cli = workspace.clients.find((c) => c.id === clientId);
    if (!cli) return;
    setEmailTo(cli.email);
    setEmailSubject(`${cli.company} — Executive Progress & Growth Update`);
    setEmailBody(
      `Hi ${cli.name},\n\nSharing a quick update on ${cli.company} from ${businessName}. Your account is currently in the "${cli.stage.replace(
        '_',
        ' '
      )}" stage with next scheduled follow-up on ${cli.nextFollowUp}.\n\nContext: ${
        cli.notes || 'Ready to align on upcoming deliverables and campaign priorities.'
      }\n\nBest regards,\n${businessName} Team`
    );
  };

  const renderSignedOutConnectPanel = (serviceName: string, capabilityText: string) => (
    <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-4">
      <div className="max-w-md mx-auto space-y-2">
        <h3 className="text-base font-semibold text-slate-900">Connect {serviceName}</h3>
        <p className="text-xs text-slate-600 leading-relaxed">{capabilityText}</p>
      </div>
      <div className="flex justify-center">
        <GoogleSignInButton
          onClick={() => void onConnectGoogle()}
          label="Sign in with Google Workspace"
        />
      </div>
      <p className="text-xs text-slate-500">
        Live data only — no placeholder files or mock events are displayed before you connect.
      </p>
    </div>
  );

  return (
    <div className="space-y-6" data-testid="google-workspace-suite">
      {/* Top Navigation & Connection Header */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <h2 className="text-base font-bold text-slate-900">
              Google Workspace Suite for ERP &amp; Marketing
            </h2>
            <p className="text-xs text-slate-500">
              Drive project folders · Docs charters &amp; campaign briefs · Slides executive decks · Sheets ERP sync · Calendar milestones · Gmail client outreach
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            {!accessToken ? (
              <GoogleSignInButton
                onClick={() => void onConnectGoogle()}
                label="Sign in with Google Workspace"
              />
            ) : (
              <button
                type="button"
                onClick={() => void onConnectGoogle()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5 text-blue-700" />
                Refresh Google Session
              </button>
            )}
          </div>
        </div>

        {/* Workspace Module Tabs */}
        <div
          role="tablist"
          aria-label="Google Workspace tools"
          className="flex sm:inline-flex items-center gap-1 p-1 pr-2 sm:pr-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full"
        >
          {SUITE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setErrorMessage('');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Status & Error Banners */}
        {statusMessage && (
          <div
            role="status"
            className="erp-card-enter flex items-center gap-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 rounded-lg"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="erp-card-enter flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs font-medium text-red-800 bg-red-50 border border-red-200 px-3.5 py-2.5 rounded-lg"
          >
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {errorMessage}
            </span>
            {needsReauth && (
              <button
                type="button"
                onClick={() => void onConnectGoogle()}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md whitespace-nowrap self-start sm:self-auto"
              >
                Reconnect Google
              </button>
            )}
          </div>
        )}
      </section>

      {/* Active Workspace Tool Content */}
      <div key={activeTab} className="erp-view-enter space-y-6">
        {/* TAB 1: WORKSPACE HUB & MARKETING READINESS */}
        {activeTab === 'hub' && (
          <div className="space-y-6">
            {/* Live ERP & Marketing Readiness KPIs (100% grounded in real workspace records) */}
            <section
              aria-label="ERP and marketing workflow metrics"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
            >
              <div className="erp-card-enter erp-stagger-0 bg-white border border-slate-200 rounded-lg p-4 space-y-1">
                <p className="text-xs font-medium text-slate-500">Project Delivery &amp; Milestones</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {readiness.milestoneCompletionPct}%
                </p>
                <p className="text-xs text-slate-500">
                  {readiness.activeProjects}/{readiness.totalProjects} active ·{' '}
                  <span className={readiness.overdueMilestones > 0 ? 'text-red-700 font-medium' : ''}>
                    {readiness.overdueMilestones} overdue
                  </span>
                </p>
              </div>
              <div className="erp-card-enter erp-stagger-1 bg-white border border-slate-200 rounded-lg p-4 space-y-1">
                <p className="text-xs font-medium text-slate-500">SOP Governance Compliance</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {readiness.sopCompliancePct}%
                </p>
                <p className="text-xs text-slate-500">
                  {readiness.openTasksCount} open daily deliverable(s)
                </p>
              </div>
              <div className="erp-card-enter erp-stagger-2 bg-white border border-slate-200 rounded-lg p-4 space-y-1">
                <p className="text-xs font-medium text-slate-500">Marketing Blended CPL</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {readiness.blendedCostPerLead > 0
                    ? formatCurrency(readiness.blendedCostPerLead, currencyCode)
                    : '—'}
                </p>
                <p className="text-xs text-slate-500 tabular-nums">
                  {readiness.totalCampaignLeads} leads · {formatCurrency(readiness.totalCampaignBudget, currencyCode)} spend
                </p>
              </div>
              <div className="erp-card-enter erp-stagger-3 bg-white border border-slate-200 rounded-lg p-4 space-y-1">
                <p className="text-xs font-medium text-slate-500">Active Retainer Run-Rate</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {formatCurrency(readiness.retainerMonthlyValue, currencyCode)}
                </p>
                <p className="text-xs text-slate-500 tabular-nums">
                  Pipeline total: {formatCurrency(readiness.pipelineMonthlyValue, currencyCode)}/mo
                </p>
              </div>
            </section>

            {/* 1-Click Executive Project Workspace Kit Provisioner */}
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    1-Click Project &amp; Marketing Workspace Kit
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Automatically create a structured Drive folder hub, Charter Google Doc, Executive Slides deck, and Calendar milestone reminders for any project—after your confirmation.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <label htmlFor="hub-project-select" className="sr-only">
                    Select project for Workspace kit
                  </label>
                  <select
                    id="hub-project-select"
                    value={activeProject?.id || ''}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800"
                  >
                    {workspace.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy || !activeProject}
                    onClick={requestProvisionFullProjectKit}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    Provision Full Kit
                  </button>
                </div>
              </div>

              {/* 6-Tool Capability Matrix */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {[
                  {
                    tab: 'drive' as WorkspaceSuiteTab,
                    title: 'Google Drive Hub',
                    detail: 'Browse live Drive files, search client folders, and spin up 3-tier ERP folder kits.',
                    cta: 'Open Drive',
                  },
                  {
                    tab: 'docs' as WorkspaceSuiteTab,
                    title: 'Google Docs Studio',
                    detail: 'Publish Project Charters, Field SOP Manuals, and Marketing Campaign Briefs straight to Docs.',
                    cta: 'Open Docs Studio',
                  },
                  {
                    tab: 'slides' as WorkspaceSuiteTab,
                    title: 'Google Slides Studio',
                    detail: 'Generate Client Pitch Decks, Campaign Strategy Decks, and Boardroom Reviews in one click.',
                    cta: 'Open Slides Studio',
                  },
                  {
                    tab: 'sheets' as WorkspaceSuiteTab,
                    title: 'Google Sheets Sync',
                    detail: 'Push 4-tab ERP workbooks (Projects, Tasks, LinkedIn CRM, HR Roster) or pull client rows.',
                    cta: 'Open Sheets Sync',
                  },
                  {
                    tab: 'calendar_gmail' as WorkspaceSuiteTab,
                    title: 'Google Calendar Milestones',
                    detail: 'Sync open project milestones and marketing campaign launch dates onto your calendar.',
                    cta: 'Open Calendar',
                  },
                  {
                    tab: 'calendar_gmail' as WorkspaceSuiteTab,
                    title: 'Gmail Client & CMO Dispatch',
                    detail: 'Pre-fill client progress updates and campaign follow-ups as Gmail drafts or live emails.',
                    cta: 'Open Gmail Studio',
                  },
                ].map((tool, idx) => (
                  <div
                    key={tool.title}
                    className={`erp-list-item ${getStaggerClass(idx)} border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-3`}
                  >
                    <div className="space-y-1">
                      <h4 className="text-sm font-semibold text-slate-900">{tool.title}</h4>
                      <p className="text-xs text-slate-600 leading-relaxed">{tool.detail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab(tool.tab)}
                      className="self-start text-xs font-semibold text-blue-700 hover:text-blue-900 transition-colors"
                    >
                      {tool.cta} →
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Recently Created Live Workspace Assets (Session Log — only populated by real API calls) */}
            {createdAssets.length > 0 && (
              <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Created in This Session ({createdAssets.length})
                </h3>
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {createdAssets.map((item) => (
                    <li
                      key={item.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-800">{item.service}</span>{' '}
                        <span aria-hidden="true">·</span>{' '}
                        <span className="text-slate-700">{item.title}</span>{' '}
                        <span aria-hidden="true">·</span>{' '}
                        <span className="font-mono text-slate-400">{item.createdAt}</span>
                      </div>
                      {item.url && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-900 font-medium whitespace-nowrap shrink-0"
                        >
                          Open
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}

        {/* TAB 2: GOOGLE DRIVE EXPLORER */}
        {activeTab === 'drive' && (
          !accessToken ? (
            renderSignedOutConnectPanel(
              'Google Drive',
              'Sign in with Google Workspace to browse your live Drive files, search project documents, create structured 3-folder ERP hubs, and organize marketing assets.'
            )
          ) : (
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <label htmlFor="drive-search" className="sr-only">
                      Search Google Drive files
                    </label>
                    <input
                      id="drive-search"
                      type="text"
                      value={driveSearch}
                      onChange={(e) => setDriveSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void refreshDriveFiles();
                      }}
                      placeholder="Search Drive files..."
                      className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                  <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'folder', label: 'Folders' },
                        { id: 'doc', label: 'Docs' },
                        { id: 'slides', label: 'Slides' },
                        { id: 'sheet', label: 'Sheets' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setDriveTypeFilter(f.id)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                          driveTypeFilter === f.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={driveLoading}
                    onClick={() => void refreshDriveFiles()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${driveLoading ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="new-drive-folder" className="sr-only">
                    New folder name
                  </label>
                  <input
                    id="new-drive-folder"
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="New folder name..."
                    className="px-3 py-1.5 text-xs border border-slate-300 rounded-md w-44"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={requestCreateDriveFolder}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
                  >
                    <FolderPlus className="w-3.5 h-3.5 text-blue-700" />
                    New Folder
                  </button>
                  <button
                    type="button"
                    disabled={busy || !activeProject}
                    onClick={requestProvisionProjectFolders}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap disabled:opacity-50"
                  >
                    <Folder className="w-3.5 h-3.5" />
                    Project Folder Hub
                  </button>
                </div>
              </div>

              {driveLoading ? (
                <div className="space-y-2">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="h-11 bg-slate-100 rounded-md animate-pulse" />
                  ))}
                </div>
              ) : driveFiles.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No Google Drive files matched your current filter. Create a folder or click Refresh.
                </div>
              ) : (
                <ul
                  key={buildFilterTransitionKey(
                    `drive-${driveTypeFilter}`,
                    driveFiles.map((f) => f.id)
                  )}
                  className="divide-y divide-slate-100 border border-slate-200 rounded-lg"
                >
                  {driveFiles.map((file, idx) => {
                    const meta = classifyDriveFile(file.mimeType);
                    return (
                      <li
                        key={file.id}
                        className={`erp-list-item ${getStaggerClass(idx)} px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{file.name}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {meta.label}
                            {file.modifiedTime ? (
                              <>
                                {' '}
                                <span aria-hidden="true">·</span> Updated{' '}
                                <span className="font-mono tabular-nums">
                                  {file.modifiedTime.slice(0, 10)}
                                </span>
                              </>
                            ) : null}
                            {file.ownerName ? (
                              <>
                                {' '}
                                <span aria-hidden="true">·</span> {file.ownerName}
                              </>
                            ) : null}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {file.webViewLink && (
                            <a
                              href={file.webViewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md"
                            >
                              Open
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => requestTrashDriveFile(file)}
                            aria-label={`Move ${file.name} to Trash`}
                            className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )
        )}

        {/* TAB 3: GOOGLE DOCS STUDIO */}
        {activeTab === 'docs' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Google Docs Publisher (Charters, SOPs &amp; Marketing Briefs)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Preview live ERP data and publish directly to Google Docs in one click.
                  </p>
                </div>
                <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg self-start">
                  <button
                    type="button"
                    onClick={() => setDocMode('project_charter')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                      docMode === 'project_charter'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Project Charter &amp; SOP
                  </button>
                  <button
                    type="button"
                    onClick={() => setDocMode('marketing_brief')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                      docMode === 'marketing_brief'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Marketing Brief
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                {docMode === 'project_charter' ? (
                  <div className="flex-1">
                    <label htmlFor="docs-project-select" className="block text-xs font-medium text-slate-700 mb-1">
                      Source Project
                    </label>
                    <select
                      id="docs-project-select"
                      value={activeProject?.id || ''}
                      onChange={(e) => setSelectedProjectId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {workspace.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.clientName})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="flex-1">
                    <label htmlFor="docs-campaign-select" className="block text-xs font-medium text-slate-700 mb-1">
                      Source Marketing Campaign
                    </label>
                    <select
                      id="docs-campaign-select"
                      value={activeCampaign?.id || ''}
                      onChange={(e) => setSelectedCampaignId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {workspace.campaigns.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.channel.replace('_', ' ')})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={requestCreateGoogleDoc}
                  className="sm:mt-5 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Create Live Google Doc
                </button>
              </div>

              <div
                key={`${docMode}-${activeProject?.id}-${activeCampaign?.id}`}
                className="erp-panel-enter border border-slate-200 rounded-lg bg-slate-50/70 p-4 space-y-2"
              >
                <p className="text-xs font-bold text-slate-900">{docPreview.title}</p>
                <pre className="text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed max-h-80 overflow-y-auto">
                  {docPreview.body}
                </pre>
              </div>
            </section>

            {/* Inspect Any Existing Google Doc */}
            <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-900">Inspect Existing Google Doc</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Paste any Google Doc URL or ID to read SOPs, client contracts, or campaign briefs directly inside BizMeals ERP.
                </p>
              </div>

              {!accessToken ? (
                <div className="space-y-3 py-4 text-center">
                  <p className="text-xs text-slate-600">
                    Connect Google Workspace to read live Google Docs content.
                  </p>
                  <div className="flex justify-center">
                    <GoogleSignInButton
                      onClick={() => void onConnectGoogle()}
                      label="Sign in with Google"
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <label htmlFor="inspect-doc-url" className="block text-xs font-medium text-slate-700">
                      Google Doc URL or Document ID
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="inspect-doc-url"
                        type="text"
                        value={inspectDocInput}
                        onChange={(e) => setInspectDocInput(e.target.value)}
                        placeholder="https://docs.google.com/document/d/..."
                        className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleInspectExistingDoc()}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap disabled:opacity-50"
                      >
                        Read Doc
                      </button>
                    </div>
                  </div>

                  {inspectedDoc && (
                    <div className="erp-card-enter border border-slate-200 rounded-lg p-4 space-y-2 bg-slate-50/60">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold text-slate-900 truncate">
                          {inspectedDoc.title}
                        </h4>
                        <a
                          href={inspectedDoc.webViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline shrink-0"
                        >
                          Open
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                      <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
                        {inspectedDoc.textPreview}
                      </p>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}

        {/* TAB 4: GOOGLE SLIDES STUDIO */}
        {activeTab === 'slides' && (
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
            <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900">
                  Google Slides Presentation Generator
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 max-w-lg">
                  Build structured executive review decks, marketing strategy presentations, or boardroom updates directly in Google Slides.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: 'project_review', label: 'Project Review' },
                      { id: 'marketing_pitch', label: 'Marketing Pitch' },
                      { id: 'executive_board', label: 'Boardroom ERP' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setDeckMode(item.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                        deckMode === item.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={requestCreateSlidesDeck}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  <Presentation className="w-3.5 h-3.5" />
                  Create Live Google Slides Deck
                </button>
              </div>
            </div>

            {deckMode !== 'executive_board' && (
              <div className="max-w-md">
                {deckMode === 'project_review' ? (
                  <>
                    <label htmlFor="slides-project-select" className="block text-xs font-medium text-slate-700 mb-1">
                      Target Project
                    </label>
                    <select
                      id="slides-project-select"
                      value={activeProject?.id || ''}
                      onChange={(e) => setSelectedProjectId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {workspace.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <>
                    <label htmlFor="slides-campaign-select" className="block text-xs font-medium text-slate-700 mb-1">
                      Target Marketing Campaign
                    </label>
                    <select
                      id="slides-campaign-select"
                      value={activeCampaign?.id || ''}
                      onChange={(e) => setSelectedCampaignId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {workspace.campaigns.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </>
                )}
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Deck Outline Preview: {slidesPreview.title} ({slidesPreview.slides.length} slides)
              </p>
              <div
                key={`${deckMode}-${activeProject?.id}-${activeCampaign?.id}`}
                className="grid grid-cols-1 md:grid-cols-2 gap-4"
              >
                {slidesPreview.slides.map((slide, idx) => (
                  <div
                    key={slide.title}
                    className={`erp-card-enter ${getStaggerClass(idx)} border border-slate-200 rounded-lg p-4 bg-slate-50/60 space-y-2`}
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-2">
                      <span className="text-xs font-bold text-slate-900">
                        {String(idx + 1).padStart(2, '0')}. {slide.title}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                        Slide {idx + 1}/{slidesPreview.slides.length}
                      </span>
                    </div>
                    {slide.subtitle && (
                      <p className="text-xs text-slate-600">{slide.subtitle}</p>
                    )}
                    <ul className="space-y-1 text-xs text-slate-700">
                      {slide.bullets.map((bullet, bIdx) => (
                        <li key={bIdx} className="leading-relaxed">
                          · {bullet}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* TAB 5: GOOGLE SHEETS SYNC (Preserved Full Implementation) */}
        {activeTab === 'sheets' && (
          <SheetsSyncView
            workspace={workspace}
            ownerId={ownerId}
            accessToken={accessToken}
            onConnectGoogle={onConnectGoogle}
            onImportClients={onImportClients}
          />
        )}

        {/* TAB 6: GOOGLE CALENDAR & GMAIL */}
        {activeTab === 'calendar_gmail' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Google Calendar Milestone & Campaign Scheduler */}
            <section className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Google Calendar — Milestones &amp; Launches
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Sync open project milestones or marketing campaign launches to your calendar.
                  </p>
                </div>
                {accessToken && (
                  <button
                    type="button"
                    disabled={calendarLoading}
                    onClick={() => void refreshCalendarEvents()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${calendarLoading ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                )}
              </div>

              {/* Project Milestone Sync Bar */}
              <div className="border border-slate-200 rounded-lg p-3.5 space-y-2.5 bg-slate-50/60">
                <p className="text-xs font-semibold text-slate-800">
                  Sync Project Milestones to Calendar
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <label htmlFor="cal-project-select" className="sr-only">
                    Select project to sync to calendar
                  </label>
                  <select
                    id="cal-project-select"
                    value={activeProject?.id || ''}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    {workspace.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy || !activeProject}
                    onClick={requestSyncProjectMilestonesToCalendar}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap disabled:opacity-50"
                  >
                    Sync Milestones
                  </button>
                </div>
              </div>

              {/* Marketing Campaign Launch Event */}
              <div className="border border-slate-200 rounded-lg p-3.5 space-y-2.5 bg-slate-50/60">
                <p className="text-xs font-semibold text-slate-800">
                  Schedule Marketing Campaign Launch
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <label htmlFor="cal-campaign-select" className="sr-only">
                    Select marketing campaign
                  </label>
                  <select
                    id="cal-campaign-select"
                    value={activeCampaign?.id || ''}
                    onChange={(e) => setSelectedCampaignId(e.target.value)}
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    {workspace.campaigns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <label htmlFor="cal-campaign-date" className="sr-only">
                    Campaign launch date
                  </label>
                  <input
                    id="cal-campaign-date"
                    type="date"
                    value={campaignEventDate}
                    onChange={(e) => setCampaignEventDate(e.target.value)}
                    className="w-full sm:w-36 shrink-0 px-2 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-white"
                  />
                  <button
                    type="button"
                    disabled={busy || !activeCampaign}
                    onClick={requestScheduleCampaignLaunch}
                    className="shrink-0 px-3.5 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-md whitespace-nowrap disabled:opacity-50"
                  >
                    Schedule
                  </button>
                </div>
              </div>

              {/* Upcoming Live Google Calendar Events */}
              {!accessToken ? (
                <div className="border border-dashed border-slate-200 rounded-lg p-5 text-center space-y-2.5">
                  <p className="text-xs text-slate-600">
                    Sign in with Google Workspace to view upcoming events from your live Google Calendar.
                  </p>
                  <div className="flex justify-center">
                    <GoogleSignInButton
                      onClick={() => void onConnectGoogle()}
                      label="Connect Google Calendar"
                    />
                  </div>
                </div>
              ) : calendarLoading ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="h-11 bg-slate-100 rounded-md animate-pulse" />
                  ))}
                </div>
              ) : calendarEvents.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center border border-slate-200 rounded-lg">
                  No upcoming events found on your primary Google Calendar.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {calendarEvents.map((ev, idx) => (
                    <li
                      key={ev.id}
                      className={`erp-list-item ${getStaggerClass(idx)} px-3.5 py-2.5 flex items-center justify-between gap-2`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">{ev.summary}</p>
                        <p className="text-[11px] font-mono tabular-nums text-slate-500">
                          {ev.startLabel}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {ev.htmlLink && (
                          <a
                            href={ev.htmlLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${ev.summary} in Google Calendar`}
                            className="p-1.5 text-slate-500 hover:text-blue-700 rounded"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => requestDeleteCalendarEvent(ev)}
                          aria-label={`Delete calendar event ${ev.summary}`}
                          className="p-1.5 text-slate-400 hover:text-red-700 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Gmail Client & Marketing Outreach Composer */}
            <section className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Gmail — Client Updates &amp; Campaign Follow-Ups
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Compose from any CRM client record and save a Gmail draft or send directly with confirmation.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="gmail-client-prefill" className="block text-xs font-medium text-slate-700 mb-1">
                    Pre-fill from CRM Client
                  </label>
                  <select
                    id="gmail-client-prefill"
                    value={emailClientId}
                    onChange={(e) => handleSelectEmailClient(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {workspace.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} — {c.company} ({c.email})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="gmail-to" className="block text-xs font-medium text-slate-700 mb-1">
                    Recipient Email *
                  </label>
                  <input
                    id="gmail-to"
                    type="email"
                    value={emailTo}
                    onChange={(e) => setEmailTo(e.target.value)}
                    placeholder="client@company.com"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label htmlFor="gmail-subject" className="block text-xs font-medium text-slate-700 mb-1">
                    Subject *
                  </label>
                  <input
                    id="gmail-subject"
                    type="text"
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label htmlFor="gmail-body" className="block text-xs font-medium text-slate-700 mb-1">
                    Message *
                  </label>
                  <textarea
                    id="gmail-body"
                    rows={6}
                    value={emailBody}
                    onChange={(e) => setEmailBody(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg leading-relaxed"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => requestGmailAction('draft')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors disabled:opacity-50"
                  >
                    <Mail className="w-3.5 h-3.5 text-blue-700" />
                    Save Gmail Draft
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => requestGmailAction('send')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send via Gmail
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>

      {/* Explicit Confirmation Modal for EVERY mutating Google Workspace API call */}
      <WorkspaceConfirmDialog
        request={pendingConfirm}
        busy={busy}
        onClose={() => setPendingConfirm(null)}
      />
    </div>
  );
}
