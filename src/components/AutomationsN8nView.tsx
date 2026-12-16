import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Webhook,
} from 'lucide-react';
import {
  AutomationActionType,
  AutomationFlow,
  AutomationRunLog,
  AutomationStep,
  AutomationTriggerType,
  InboundN8nEvent,
  WorkspaceState,
} from '../types';
import { apiFetch, parseJsonResponse } from '../utils/apiClient';
import { generateSafeId } from '../utils/erpLogic';
import { getStaggerClass } from '../utils/motionHelpers';
import {
  ACTION_META,
  buildMakeBlueprintJson,
  buildN8nWorkflowJson,
  formatRunLogsToCsv,
  MAKE_DOCS_URL,
  N8N_DOCS_URL,
  N8N_GITHUB_URL,
  TRIGGER_META,
  validateWebhookUrlClient,
} from '../utils/n8nAutomation';

interface AutomationsN8nViewProps {
  workspace: WorkspaceState;
  flows: AutomationFlow[];
  runLogs: AutomationRunLog[];
  onCreateFlow: (flow: AutomationFlow) => void;
  onUpdateFlow: (flowId: string, updates: Partial<AutomationFlow>) => void;
  onDeleteFlow: (flowId: string) => void;
  onTestRunFlow: (flow: AutomationFlow) => Promise<void>;
  onApplyInboundEvent: (event: InboundN8nEvent) => Promise<void>;
  onOpenAiPrompt?: () => void;
}

type StudioTab = 'builder' | 'export' | 'webhooks';

function downloadJsonFile(filename: string, obj: unknown) {
  const content = JSON.stringify(obj, null, 2);
  const blob = new Blob([content], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function downloadCsvFile(filename: string, csvContent: string) {
  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function AutomationsN8nView({
  flows,
  runLogs,
  onCreateFlow,
  onUpdateFlow,
  onDeleteFlow,
  onTestRunFlow,
  onApplyInboundEvent,
  onOpenAiPrompt,
}: AutomationsN8nViewProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>('builder');
  const [exportPlatform, setExportPlatform] = useState<'make' | 'n8n'>('make');
  const [selectedFlowId, setSelectedFlowId] = useState<string>(flows[0]?.id || '');
  const [showNewForm, setShowNewForm] = useState<boolean>(false);

  // New Automation form state
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newTrigger, setNewTrigger] = useState<AutomationTriggerType>('project.created');
  const [newCondition, setNewCondition] = useState('All matching events');
  const [newWebhookUrl, setNewWebhookUrl] = useState('');
  const [newActionTypes, setNewActionTypes] = useState<AutomationActionType[]>([
    'n8n_webhook',
    'whatsapp_followup',
    'google_sheets_row',
  ]);
  const [formError, setFormError] = useState('');

  // Inline webhook edit + step builder on selected flow
  const [webhookDraft, setWebhookDraft] = useState('');
  const [webhookError, setWebhookError] = useState('');
  const [webhookSaved, setWebhookSaved] = useState(false);
  const [newStepType, setNewStepType] = useState<AutomationActionType>('google_sheets_row');
  const [newStepLabel, setNewStepLabel] = useState('');
  const [runningFlowId, setRunningFlowId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [exportedLogsCsv, setExportedLogsCsv] = useState<boolean>(false);

  // Inbound n8n server status & queue
  const [n8nStatus, setN8nStatus] = useState<{
    inboundSecretConfigured: boolean;
    outboundSigningConfigured: boolean;
    appUrl: string;
  }>({
    inboundSecretConfigured: false,
    outboundSigningConfigured: false,
    appUrl: '',
  });
  const [inboundEvents, setInboundEvents] = useState<InboundN8nEvent[]>([]);
  const [loadingInbound, setLoadingInbound] = useState(false);
  const [simulatingInbound, setSimulatingInbound] = useState(false);
  const [inboundError, setInboundError] = useState('');

  const activeFlow = flows.find((f) => f.id === selectedFlowId) || flows[0] || null;

  useEffect(() => {
    if (activeFlow) {
      setWebhookDraft(activeFlow.n8nWebhookUrl || '');
      setWebhookError('');
      setWebhookSaved(false);
    }
  }, [activeFlow?.id, activeFlow?.n8nWebhookUrl]);

  const fetchInboundState = async () => {
    setLoadingInbound(true);
    setInboundError('');
    try {
      const [statusRes, eventsRes] = await Promise.all([
        apiFetch('/api/n8n/status'),
        apiFetch('/api/n8n/incoming'),
      ]);
      if (statusRes.ok) {
        const sData = await parseJsonResponse<{
          inboundSecretConfigured?: boolean;
          outboundSigningConfigured?: boolean;
          appUrl?: string;
        }>(statusRes, '/api/n8n/status');
        setN8nStatus({
          inboundSecretConfigured: Boolean(sData.inboundSecretConfigured),
          outboundSigningConfigured: Boolean(sData.outboundSigningConfigured),
          appUrl: sData.appUrl || '',
        });
      }
      if (eventsRes.ok) {
        const eData = await parseJsonResponse<{ events?: InboundN8nEvent[] }>(
          eventsRes,
          '/api/n8n/incoming'
        );
        setInboundEvents(Array.isArray(eData.events) ? eData.events : []);
      }
    } catch {
      setInboundError('Unable to reach local n8n bridge status endpoint.');
    } finally {
      setLoadingInbound(false);
    }
  };

  useEffect(() => {
    void fetchInboundState();
  }, []);

  const appOrigin =
    n8nStatus.appUrl || (typeof window !== 'undefined' ? window.location.origin : 'https://your-app.run.app');
  const inboundEndpointUrl = `${appOrigin.replace(/\/$/, '')}/api/n8n/incoming`;

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Clipboard blocked in headless context
    }
  };

  const handleExportRunLogsCsv = () => {
    if (runLogs.length === 0) return;
    const dateStamp = new Date().toISOString().slice(0, 10);
    const csv = formatRunLogsToCsv(runLogs);
    downloadCsvFile(`bizmeals-automation-run-logs-${dateStamp}.csv`, csv);
    setExportedLogsCsv(true);
    setTimeout(() => setExportedLogsCsv(false), 1800);
  };

  const toggleNewActionType = (actionType: AutomationActionType) => {
    setNewActionTypes((prev) =>
      prev.includes(actionType)
        ? prev.filter((item) => item !== actionType)
        : [...prev, actionType]
    );
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (newName.trim().length < 2) {
      setFormError('Automation name must be at least 2 characters.');
      return;
    }
    const urlErr = validateWebhookUrlClient(newWebhookUrl);
    if (urlErr) {
      setFormError(urlErr);
      return;
    }
    if (newActionTypes.length === 0) {
      setFormError('Select at least one action step for this automation.');
      return;
    }

    const steps: AutomationStep[] = newActionTypes.map((type) => ({
      id: generateSafeId('stp'),
      type,
      label: ACTION_META[type].label,
      configSummary: ACTION_META[type].defaultSummary,
    }));

    const flow: AutomationFlow = {
      id: generateSafeId('auto'),
      name: newName.trim().slice(0, 120),
      description:
        newDesc.trim().slice(0, 400) ||
        `Automated n8n workflow triggered on ${TRIGGER_META[newTrigger].label}.`,
      trigger: newTrigger,
      conditionLabel: newCondition.trim().slice(0, 120) || undefined,
      n8nWebhookUrl: newWebhookUrl.trim(),
      active: true,
      steps,
      runCount: 0,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    onCreateFlow(flow);
    setSelectedFlowId(flow.id);
    setNewName('');
    setNewDesc('');
    setNewWebhookUrl('');
    setShowNewForm(false);
    setActiveTab('builder');
  };

  const handleSaveWebhookUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFlow) return;
    setWebhookError('');
    const err = validateWebhookUrlClient(webhookDraft);
    if (err) {
      setWebhookError(err);
      return;
    }
    onUpdateFlow(activeFlow.id, { n8nWebhookUrl: webhookDraft.trim() });
    setWebhookSaved(true);
    setTimeout(() => setWebhookSaved(false), 2000);
  };

  const handleAddStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFlow) return;
    const step: AutomationStep = {
      id: generateSafeId('stp'),
      type: newStepType,
      label: newStepLabel.trim().slice(0, 80) || ACTION_META[newStepType].label,
      configSummary: ACTION_META[newStepType].defaultSummary,
    };
    onUpdateFlow(activeFlow.id, { steps: [...activeFlow.steps, step].slice(0, 8) });
    setNewStepLabel('');
  };

  const handleRemoveStep = (stepId: string) => {
    if (!activeFlow || activeFlow.steps.length <= 1) return;
    onUpdateFlow(activeFlow.id, {
      steps: activeFlow.steps.filter((s) => s.id !== stepId),
    });
  };

  const handleRunTest = async (flow: AutomationFlow) => {
    setRunningFlowId(flow.id);
    try {
      await onTestRunFlow(flow);
    } finally {
      setRunningFlowId(null);
    }
  };

  const handleSimulateInbound = async () => {
    setSimulatingInbound(true);
    setInboundError('');
    try {
      const res = await apiFetch('/api/n8n/incoming', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-opspulse-preview-test': '1',
        },
        body: JSON.stringify({
          eventType: 'create_task',
          source: 'n8n WhatsApp Intake Bot',
          title: 'Follow up with inbound WhatsApp client brief',
          clientName: 'Summit Retail Partners',
          assigneeName: 'Priya Nair',
          priority: 'high',
          notes: 'Captured automatically via n8n webhook and queued into BizMeals ERP.',
        }),
      });
      const data = await parseJsonResponse<{ error?: string }>(res, '/api/n8n/incoming');
      if (!res.ok) {
        throw new Error(data.error || `Failed to send test webhook (${res.status})`);
      }
      await fetchInboundState();
    } catch (err) {
      setInboundError(err instanceof Error ? err.message : 'Unable to simulate inbound event.');
    } finally {
      setSimulatingInbound(false);
    }
  };

  const handleApplyQueuedEvent = async (ev: InboundN8nEvent) => {
    await onApplyInboundEvent(ev);
    await apiFetch(`/api/n8n/incoming/${encodeURIComponent(ev.id)}/ack`, { method: 'POST' }).catch(
      () => undefined
    );
    await fetchInboundState();
  };

  const activeCount = flows.filter((f) => f.active).length;
  const totalRuns = flows.reduce((sum, f) => sum + (f.runCount || 0), 0);
  const connectedWebhooks = flows.filter((f) => Boolean(f.n8nWebhookUrl.trim())).length;

  const selectedN8nJson = activeFlow
    ? JSON.stringify(buildN8nWorkflowJson(activeFlow, appOrigin), null, 2)
    : '';
  const selectedMakeJson = activeFlow
    ? JSON.stringify(buildMakeBlueprintJson(activeFlow, appOrigin), null, 2)
    : '';
  const selectedBlueprintJson = exportPlatform === 'make' ? selectedMakeJson : selectedN8nJson;

  return (
    <div className="space-y-6">
      {/* Summary Strip + Primary Action */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Make.com &amp; n8n Automation Studio</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Build event-driven marketing &amp; ERP pipelines, connect free Make.com or self-hosted n8n webhooks, or generate new flows from a single AI prompt.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenAiPrompt && (
              <button
                type="button"
                onClick={onOpenAiPrompt}
                data-testid="automation-ai-prompt-btn"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Build with AI Prompt
              </button>
            )}
            <a
              href={N8N_GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              n8n GitHub
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={() => {
                setShowNewForm((prev) => !prev);
                setActiveTab('builder');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {showNewForm ? 'Close Builder' : 'New Automation'}
            </button>
          </div>
        </div>

        {/* Clean Tabular Metrics + Segmented Tabs */}
        <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div
            role="tablist"
            aria-label="Make.com and n8n automation studio views"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start overflow-x-auto max-w-full"
          >
            {(
              [
                { id: 'builder', label: `Workflow Builder (${flows.length})` },
                { id: 'export', label: 'Make.com & n8n Blueprints' },
                { id: 'webhooks', label: `Webhooks & Logs (${runLogs.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <span>
              Active flows:{' '}
              <strong className="font-mono tabular-nums text-slate-900">
                {activeCount}/{flows.length}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>
              Live n8n URLs:{' '}
              <strong className="font-mono tabular-nums text-slate-900">
                {connectedWebhooks}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>
              Total runs:{' '}
              <strong className="font-mono tabular-nums text-slate-900">{totalRuns}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Create New Automation Form */}
      {showNewForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="erp-card-enter bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-base font-semibold text-slate-900">
              Create New n8n Automation Flow
            </h3>
            <span className="text-xs text-slate-500">
              Auto-triggers on live ERP events and exports directly to n8n JSON
            </span>
          </div>

          {formError && (
            <p
              role="alert"
              className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-md"
            >
              {formError}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="auto-name" className="block text-xs font-medium text-slate-700 mb-1">
                Automation Name *
              </label>
              <input
                id="auto-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Auto-Send Client Kickoff to n8n"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                required
              />
            </div>

            <div>
              <label
                htmlFor="auto-trigger"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                ERP Trigger Event *
              </label>
              <select
                id="auto-trigger"
                value={newTrigger}
                onChange={(e) => setNewTrigger(e.target.value as AutomationTriggerType)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
              >
                {(Object.keys(TRIGGER_META) as AutomationTriggerType[]).map((key) => (
                  <option key={key} value={key}>
                    {TRIGGER_META[key].label} ({key})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="auto-condition"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Optional Filter Condition
              </label>
              <input
                id="auto-condition"
                type="text"
                value={newCondition}
                onChange={(e) => setNewCondition(e.target.value)}
                placeholder="e.g. Priority is High or Urgent"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="auto-webhook"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                n8n Webhook URL (Optional — HTTPS)
              </label>
              <input
                id="auto-webhook"
                type="url"
                value={newWebhookUrl}
                onChange={(e) => setNewWebhookUrl(e.target.value)}
                placeholder="https://your-instance.app.n8n.cloud/webhook/bizmeals-trigger"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <div>
              <label htmlFor="auto-desc" className="block text-xs font-medium text-slate-700 mb-1">
                Goal &amp; Workflow Notes
              </label>
              <input
                id="auto-desc"
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Describe what n8n should automate when this event occurs..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-2">
              Workflow Action Steps (Included in n8n Blueprint)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {(Object.keys(ACTION_META) as AutomationActionType[]).map((type) => {
                const checked = newActionTypes.includes(type);
                return (
                  <label
                    key={type}
                    className={`flex items-start gap-2.5 p-2.5 border rounded-lg cursor-pointer transition-colors ${
                      checked ? 'border-blue-700 bg-blue-50/50' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleNewActionType(type)}
                      className="mt-0.5 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-slate-900">
                        {ACTION_META[type].label}
                      </span>
                      <span className="block text-[11px] text-slate-500">
                        {ACTION_META[type].defaultSummary}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
            >
              Save Automation Flow
            </button>
          </div>
        </form>
      )}

      {/* TAB 1: WORKFLOW BUILDER */}
      {activeTab === 'builder' && (
        <div key="tab-builder" className="erp-view-enter grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Directory */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-700">
              Automation Library ({flows.length})
            </div>

            {flows.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <p className="text-sm text-slate-600">No automations configured yet.</p>
                <button
                  type="button"
                  onClick={() => setShowNewForm(true)}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                >
                  Create First Automation
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {flows.map((flow, idx) => {
                  const selected = activeFlow?.id === flow.id;
                  return (
                    <li key={flow.id} className={`erp-list-item ${getStaggerClass(idx)}`}>
                      <div
                        className={`px-4 py-3.5 transition-colors flex items-start justify-between gap-2 ${
                          selected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedFlowId(flow.id)}
                          className="text-left min-w-0 flex-1"
                        >
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {flow.name}
                          </p>
                          <p className="text-xs text-slate-500 mt-1">
                            {TRIGGER_META[flow.trigger].label} <span aria-hidden="true">·</span>{' '}
                            <span className="font-mono tabular-nums">{flow.steps.length}</span>{' '}
                            steps <span aria-hidden="true">·</span>{' '}
                            <span className="font-mono tabular-nums">{flow.runCount}</span> runs
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateFlow(flow.id, { active: !flow.active })}
                          aria-label={`${flow.active ? 'Pause' : 'Activate'} ${flow.name}`}
                          className={`text-xs font-semibold px-2 py-1 rounded border transition-colors whitespace-nowrap shrink-0 ${
                            flow.active
                              ? 'text-emerald-800 border-emerald-200 bg-emerald-50 hover:bg-emerald-100'
                              : 'text-slate-600 border-slate-200 bg-white hover:bg-slate-100'
                          }`}
                        >
                          {flow.active ? 'Active' : 'Paused'}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Right Visual Pipeline & Webhook Config */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-5">
            {!activeFlow ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Select an automation flow on the left to edit its visual pipeline or export its n8n workflow JSON.
              </div>
            ) : (
              <div key={activeFlow.id} className="erp-panel-enter space-y-6">
                {/* Selected Flow Header */}
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-slate-100 pb-4">
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-base font-bold text-slate-900">{activeFlow.name}</h3>
                    <p className="text-xs text-slate-500">
                      Trigger: <span className="font-mono text-slate-700">{activeFlow.trigger}</span>{' '}
                      <span aria-hidden="true">·</span> Status:{' '}
                      <span
                        className={
                          activeFlow.active
                            ? 'font-medium text-emerald-700'
                            : 'font-medium text-slate-600'
                        }
                      >
                        {activeFlow.active ? 'Active' : 'Paused'}
                      </span>{' '}
                      <span aria-hidden="true">·</span> Runs:{' '}
                      <span className="font-mono tabular-nums">{activeFlow.runCount}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={runningFlowId === activeFlow.id}
                      onClick={() => void handleRunTest(activeFlow)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {runningFlowId === activeFlow.id ? 'Running...' : 'Run Test'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadJsonFile(
                          `${activeFlow.id}-n8n-workflow.json`,
                          buildN8nWorkflowJson(activeFlow, appOrigin)
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export n8n JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteFlow(activeFlow.id);
                        setSelectedFlowId('');
                      }}
                      aria-label={`Delete automation ${activeFlow.name}`}
                      className="p-1.5 text-slate-400 hover:text-red-700 border border-slate-200 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed">{activeFlow.description}</p>

                {/* Visual Automation Pipeline */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-slate-900">
                      Visual Workflow Pipeline (Synced with n8n Nodes)
                    </h4>
                    <button
                      type="button"
                      onClick={() => setActiveTab('export')}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                      Inspect n8n JSON
                    </button>
                  </div>

                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg overflow-x-auto">
                    <div className="flex items-stretch gap-2 min-w-max">
                      {/* Trigger Node */}
                      <div className="w-48 p-3 bg-white border border-blue-300 rounded-lg flex flex-col justify-between">
                        <div>
                          <p className="text-[11px] font-mono text-blue-700">Trigger</p>
                          <p className="text-xs font-semibold text-slate-900 mt-0.5">
                            {TRIGGER_META[activeFlow.trigger].label}
                          </p>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-2 font-mono truncate">
                          {activeFlow.trigger}
                        </p>
                      </div>

                      {activeFlow.conditionLabel && (
                        <>
                          <div className="flex items-center text-slate-400 px-0.5" aria-hidden="true">
                            <ArrowRight className="w-4 h-4" />
                          </div>
                          <div className="w-44 p-3 bg-white border border-slate-200 rounded-lg flex flex-col justify-between">
                            <div>
                              <p className="text-[11px] font-mono text-slate-500">Filter (IF)</p>
                              <p className="text-xs font-semibold text-slate-900 mt-0.5">
                                {activeFlow.conditionLabel}
                              </p>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-2">n8n-nodes-base.if</p>
                          </div>
                        </>
                      )}

                      {activeFlow.steps.map((step, idx) => (
                        <React.Fragment key={step.id}>
                          <div className="flex items-center text-slate-400 px-0.5" aria-hidden="true">
                            <ArrowRight className="w-4 h-4" />
                          </div>
                          <div className="w-52 p-3 bg-white border border-slate-200 rounded-lg flex flex-col justify-between">
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="min-w-0">
                                <p className="text-[11px] font-mono text-slate-500">
                                  Step {idx + 1}
                                </p>
                                <p className="text-xs font-semibold text-slate-900 mt-0.5">
                                  {step.label}
                                </p>
                              </div>
                              {activeFlow.steps.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveStep(step.id)}
                                  aria-label={`Remove step ${step.label}`}
                                  className="text-slate-400 hover:text-red-700 p-0.5"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 mt-2 line-clamp-2">
                              {step.configSummary}
                            </p>
                          </div>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>

                  {/* Append Step Bar */}
                  <form onSubmit={handleAddStep} className="flex flex-col sm:flex-row gap-2">
                    <label htmlFor="add-step-type" className="sr-only">
                      Action node type
                    </label>
                    <select
                      id="add-step-type"
                      value={newStepType}
                      onChange={(e) => setNewStepType(e.target.value as AutomationActionType)}
                      className="sm:w-56 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {(Object.keys(ACTION_META) as AutomationActionType[]).map((type) => (
                        <option key={type} value={type}>
                          {ACTION_META[type].label}
                        </option>
                      ))}
                    </select>
                    <label htmlFor="add-step-label" className="sr-only">
                      Step label
                    </label>
                    <input
                      id="add-step-label"
                      type="text"
                      value={newStepLabel}
                      onChange={(e) => setNewStepLabel(e.target.value)}
                      placeholder="Optional custom step name (e.g. Notify Client WhatsApp)..."
                      className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      Add Node
                    </button>
                  </form>
                </div>

                {/* Live n8n Outbound Webhook Target */}
                <form
                  onSubmit={handleSaveWebhookUrl}
                  className="pt-4 border-t border-slate-100 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-semibold text-slate-900">
                        Connected n8n Webhook Endpoint (Live Delivery)
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Paste your n8n Production or Test Webhook HTTPS URL here. Leave blank to test locally in dry-run mode.
                      </p>
                    </div>
                    <span className="text-xs text-slate-500">
                      {n8nStatus.outboundSigningConfigured
                        ? 'HMAC-SHA256 signing active'
                        : 'Server proxy verified'}
                    </span>
                  </div>

                  {webhookError && (
                    <p
                      role="alert"
                      className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-md"
                    >
                      {webhookError}
                    </p>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2">
                    <label htmlFor="selected-n8n-webhook" className="sr-only">
                      n8n Webhook URL
                    </label>
                    <input
                      id="selected-n8n-webhook"
                      type="url"
                      value={webhookDraft}
                      onChange={(e) => setWebhookDraft(e.target.value)}
                      placeholder="https://your-workspace.app.n8n.cloud/webhook/bizmeals-event"
                      className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      {webhookSaved ? <Check className="w-3.5 h-3.5" /> : <Webhook className="w-3.5 h-3.5" />}
                      {webhookSaved ? 'Saved URL' : 'Save Webhook URL'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MAKE.COM & n8n JSON BLUEPRINTS + FREE SETUP GUIDE */}
      {activeTab === 'export' && (
        <div key="tab-export" className="erp-view-enter grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Setup Steps */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-5">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {exportPlatform === 'make'
                    ? 'Connect Free Make.com in 3 Steps'
                    : 'Connect Free n8n in 3 Steps'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {exportPlatform === 'make'
                    ? 'Make.com Free Tier includes 1,000 ops/month — zero server required.'
                    : 'Run open-source n8n free locally on your laptop or VPS, or use n8n Cloud.'}
                </p>
              </div>
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
                <button
                  type="button"
                  data-testid="blueprint-platform-make"
                  onClick={() => setExportPlatform('make')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                    exportPlatform === 'make'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Make.com
                </button>
                <button
                  type="button"
                  data-testid="blueprint-platform-n8n"
                  onClick={() => setExportPlatform('n8n')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                    exportPlatform === 'n8n'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  n8n
                </button>
              </div>
            </div>

            {exportPlatform === 'make' ? (
              <ol className="space-y-4 text-xs text-slate-700 leading-relaxed">
                <li className="space-y-1">
                  <p className="font-semibold text-slate-900">
                    01. Create a Free Make.com Scenario
                  </p>
                  <p className="text-slate-600">
                    Sign in at <strong>make.com</strong> (free plan), click <strong>Create a new scenario</strong>, click the bottom toolbar <span className="font-mono">•••</span> menu, and select <strong>Import Blueprint</strong>.
                  </p>
                </li>
                <li className="space-y-1">
                  <p className="font-semibold text-slate-900">
                    02. Upload the Make Blueprint JSON &amp; Copy Webhook URL
                  </p>
                  <p className="text-slate-600">
                    Upload the <span className="font-mono">.json</span> downloaded from the right. Click the first <strong>Custom Webhook</strong> module → <strong>Create a webhook</strong> → copy its HTTPS URL and paste it in the <strong>Workflow Builder</strong> tab.
                  </p>
                </li>
                <li className="space-y-1">
                  <p className="font-semibold text-slate-900">
                    03. Wire Social Auto-Publishing &amp; Safe LinkedIn Inbox Sync
                  </p>
                  <p className="text-slate-600">
                    For <strong>30-Day Social Media</strong>: connect Instagram Business, LinkedIn Pages, Google Sheets, and WhatsApp modules after the webhook. For <strong>LinkedIn Inbox Auto-Capture</strong> (zero ban risk): add a Gmail Watch Emails module filtering LinkedIn message notifications and HTTP POST to <span className="font-mono">/api/n8n/incoming</span>.
                  </p>
                </li>
              </ol>
            ) : (
              <ol className="space-y-4 text-xs text-slate-700 leading-relaxed">
                <li className="space-y-1.5">
                  <p className="font-semibold text-slate-900">
                    01. Run Free Open-Source n8n (Laptop / VPS / Cloud)
                  </p>
                  <p className="text-slate-600">
                    Launch open-source n8n on your laptop or server with one command (or use n8n Cloud):
                  </p>
                  <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-900 text-slate-100 font-mono text-[11px] rounded-md">
                    <span className="truncate">npx n8n</span>
                    <button
                      type="button"
                      onClick={() => void handleCopy('npx-n8n', 'npx n8n')}
                      className="text-slate-300 hover:text-white shrink-0"
                      aria-label="Copy npx n8n command"
                    >
                      {copiedKey === 'npx-n8n' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </li>

                <li className="space-y-1">
                  <p className="font-semibold text-slate-900">
                    02. Import the n8n Blueprint JSON on the Right
                  </p>
                  <p className="text-slate-600">
                    In your n8n canvas, click <strong>Import from File</strong> (or press <span className="font-mono">Ctrl+V</span> with copied JSON). Webhook, IF condition, Social/WhatsApp HTTP, Google Sheets, and Email nodes wire automatically.
                  </p>
                </li>

                <li className="space-y-1">
                  <p className="font-semibold text-slate-900">
                    03. Paste the n8n Production Webhook URL Back Here
                  </p>
                  <p className="text-slate-600">
                    Activate the workflow, copy its HTTPS Production Webhook URL, and save it in the <strong>Workflow Builder</strong> tab. Every 30-day social plan, task, or client event fires automatically.
                  </p>
                </li>
              </ol>
            )}

            <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-3 text-xs">
              <a
                href={MAKE_DOCS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-blue-700 hover:text-blue-900"
              >
                Make.com Blueprint Guide
                <ExternalLink className="w-3 h-3" />
              </a>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <a
                href={N8N_GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-blue-700 hover:text-blue-900"
              >
                github.com/n8n-io/n8n
                <ExternalLink className="w-3 h-3" />
              </a>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <a
                href={N8N_DOCS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-blue-700 hover:text-blue-900"
              >
                n8n Import Docs
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Right Live Blueprint JSON */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="min-w-0 flex-1">
                <label htmlFor="export-flow-select" className="block text-xs font-medium text-slate-600 mb-1">
                  Select Automation Blueprint ({exportPlatform === 'make' ? 'Make.com Scenario JSON' : 'n8n Workflow JSON'})
                </label>
                <select
                  id="export-flow-select"
                  value={activeFlow?.id || ''}
                  onChange={(e) => setSelectedFlowId(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-medium border border-slate-300 rounded-lg bg-white"
                >
                  {flows.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.trigger})
                    </option>
                  ))}
                </select>
              </div>

              {activeFlow && (
                <div className="flex items-center gap-2 shrink-0 self-end">
                  <button
                    type="button"
                    onClick={() => void handleCopy('blueprint-json', selectedBlueprintJson)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {copiedKey === 'blueprint-json' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        Copied JSON
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy {exportPlatform === 'make' ? 'Make' : 'n8n'} JSON
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadJsonFile(
                        exportPlatform === 'make'
                          ? `${activeFlow.id}-make-blueprint.json`
                          : `${activeFlow.id}-n8n-workflow.json`,
                        exportPlatform === 'make'
                          ? buildMakeBlueprintJson(activeFlow, appOrigin)
                          : buildN8nWorkflowJson(activeFlow, appOrigin)
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download .json
                  </button>
                </div>
              )}
            </div>

            {selectedBlueprintJson ? (
              <pre
                data-testid="blueprint-json-preview"
                className="p-4 bg-slate-950 text-slate-100 text-[11px] font-mono leading-relaxed rounded-lg overflow-x-auto max-h-[460px]"
              >
                {selectedBlueprintJson}
              </pre>
            ) : (
              <p className="text-xs text-slate-500 py-8 text-center">
                Create an automation flow first to generate an importable blueprint.
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: INBOUND n8n WEBHOOKS & EXECUTION LOGS */}
      {activeTab === 'webhooks' && (
        <div key="tab-webhooks" className="erp-view-enter space-y-6">
          {/* Inbound Webhook Receiver Card */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Inbound n8n Webhook Receiver (n8n → BizMeals ERP)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Send HTTP POST requests from any n8n workflow (WhatsApp bots, forms, LinkedIn scrapers) to queue new tasks, projects, or clients straight into your ERP.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void fetchInboundState()}
                  disabled={loadingInbound}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Refresh
                </button>
                <button
                  type="button"
                  disabled={simulatingInbound}
                  onClick={() => void handleSimulateInbound()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  {simulatingInbound ? 'Sending...' : 'Simulate Inbound Event'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-6 space-y-2">
                <p className="text-xs font-medium text-slate-700">Inbound Webhook Endpoint</p>
                <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono text-xs text-slate-800">
                  <span className="truncate">POST {inboundEndpointUrl}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopy('inbound-url', inboundEndpointUrl)}
                    aria-label="Copy inbound webhook URL"
                    className="text-slate-500 hover:text-slate-900 shrink-0"
                  >
                    {copiedKey === 'inbound-url' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                <p className="text-xs text-slate-500">
                  Auth header: <span className="font-mono text-slate-700">x-n8n-secret</span>{' '}
                  <span aria-hidden="true">·</span>{' '}
                  {n8nStatus.inboundSecretConfigured ? (
                    <span className="text-emerald-700 font-medium">
                      N8N_WEBHOOK_SECRET active on server
                    </span>
                  ) : (
                    <span>
                      Add <span className="font-mono">N8N_WEBHOOK_SECRET</span> in Settings → Secrets before connecting external n8n servers.
                    </span>
                  )}
                </p>
              </div>

              <div className="lg:col-span-6 space-y-2">
                <p className="text-xs font-medium text-slate-700">Expected n8n HTTP Request JSON Body</p>
                <pre className="p-3 bg-slate-950 text-slate-100 text-[11px] font-mono rounded-lg overflow-x-auto">
{`{
  "eventType": "create_task",
  "title": "Design launch banners for Client X",
  "clientName": "Client X",
  "assigneeName": "Priya Nair",
  "priority": "high",
  "notes": "Received from WhatsApp intake form"
}`}
                </pre>
              </div>
            </div>

            {inboundError && (
              <p
                role="alert"
                className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-md"
              >
                {inboundError}
              </p>
            )}

            {/* Inbound Event Queue */}
            <div className="pt-2 border-t border-slate-100 space-y-2.5">
              <p className="text-xs font-semibold text-slate-900">
                Inbound n8n Queue ({inboundEvents.length})
              </p>
              {inboundEvents.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  No inbound n8n webhook events received yet. Click <strong>Simulate Inbound Event</strong> above to test queuing a task from n8n into your ERP.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {inboundEvents.map((ev, idx) => (
                    <li
                      key={ev.id}
                      className={`erp-list-item ${getStaggerClass(idx)} px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900">{ev.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Source: {ev.source} <span aria-hidden="true">·</span> Action:{' '}
                          <span className="font-mono">{ev.eventType}</span>
                          {ev.clientName ? ` · Client: ${ev.clientName}` : ''}
                          {ev.assigneeName ? ` · Assignee: ${ev.assigneeName}` : ''}
                        </p>
                      </div>
                      <div className="shrink-0">
                        {ev.applied ? (
                          <span className="text-xs font-medium text-emerald-700">
                            Recorded in ERP
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleApplyQueuedEvent(ev)}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors whitespace-nowrap"
                          >
                            Apply to ERP
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Execution Run Log Table */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Outbound Automation Run History ({runLogs.length})
                </h3>
                <p className="text-xs text-slate-500">Latest 40 dispatches</p>
              </div>
              <button
                type="button"
                onClick={handleExportRunLogsCsv}
                disabled={runLogs.length === 0}
                title={
                  runLogs.length === 0
                    ? 'Run an automation first to export run logs'
                    : 'Download run history as CSV'
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {exportedLogsCsv ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    Exported CSV
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </>
                )}
              </button>
            </div>

            {runLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No automation executions recorded yet. Create a project/task or click <strong>Run Test</strong> on any workflow to verify delivery.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Time</th>
                      <th className="py-2.5 px-4">Automation</th>
                      <th className="py-2.5 px-4">Trigger</th>
                      <th className="py-2.5 px-4">Mode</th>
                      <th className="py-2.5 px-4">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {runLogs.map((log, idx) => (
                      <tr key={log.id} className={`erp-list-item ${getStaggerClass(idx)} hover:bg-slate-50`}>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {log.timestamp}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{log.flowName}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                          {log.trigger}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                          {log.mode === 'live_n8n' ? 'Live n8n Webhook' : 'Local Dry-Run'}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`font-medium ${
                              log.status === 'success' ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {log.httpStatus ? `HTTP ${log.httpStatus} · ` : ''}
                            {log.message}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
