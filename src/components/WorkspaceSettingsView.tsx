import React, { useState } from 'react';
import {
  Check,
  Download,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  AdminModule,
  CurrencyCode,
  DailyTaskItem,
  WorkTemplateItem,
  WorkspaceSettings,
  WorkspaceState,
} from '../types';
import {
  completedTasksToMatrix,
  createDefaultWorkspaceSettings,
  generateSafeId,
  matrixToCsv,
  PHONE_PATTERN,
  serializeDatasetToMatrix,
} from '../utils/erpLogic';

interface WorkspaceSettingsViewProps {
  settings: WorkspaceSettings;
  workspace: WorkspaceState;
  onSaveSettings: (next: WorkspaceSettings) => Promise<void>;
}

const OPTIONAL_MODULES: Array<{ id: AdminModule; label: string; desc: string }> = [
  { id: 'projects', label: 'Projects & Field SOPs', desc: 'Project directory and step-by-step field checklists' },
  { id: 'clients', label: 'Clients & Marketing CRM', desc: 'LinkedIn pipeline, monthly retainers, and campaigns' },
  { id: 'hr', label: 'HR & Candidate Onboarding', desc: 'Team roster and zero-touch self-onboarding links' },
  { id: 'sheets', label: 'Google Sheets Sync', desc: 'Live export and import with Google Spreadsheets' },
  { id: 'automations', label: 'Automations (n8n)', desc: 'Visual workflow builder, live n8n webhooks, and JSON export' },
  { id: 'ai', label: 'AI Operations Assistant', desc: 'Daily priority briefs, SOP generator, and CRM pitches' },
];

function triggerCsvDownload(filename: string, matrix: string[][]) {
  const csv = matrixToCsv(matrix);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function WorkspaceSettingsView({
  settings,
  workspace,
  onSaveSettings,
}: WorkspaceSettingsViewProps) {
  const [draft, setDraft] = useState<WorkspaceSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [formError, setFormError] = useState('');

  // New reusable work template draft
  const [tplName, setTplName] = useState('');
  const [tplPrefix, setTplPrefix] = useState('');
  const [tplPriority, setTplPriority] = useState<DailyTaskItem['priority']>('high');
  const [tplGuidance, setTplGuidance] = useState('');
  const [tplUrl, setTplUrl] = useState('');
  const [tplError, setTplError] = useState('');

  const handleToggleModule = (modId: AdminModule) => {
    setDraft((prev) => {
      const exists = prev.visibleModules.includes(modId);
      const nextMods = exists
        ? prev.visibleModules.filter((m) => m !== modId)
        : [...prev.visibleModules, modId];
      return { ...prev, visibleModules: nextMods };
    });
  };

  const handleAddTemplate = () => {
    setTplError('');
    if (tplName.trim().length < 2) {
      setTplError('Template name must be at least 2 characters.');
      return;
    }
    if (tplGuidance.trim().length < 4) {
      setTplError('Include brief guidance instructions (at least 4 characters).');
      return;
    }
    const cleanUrl = tplUrl.trim();
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
      setTplError('Reference link must start with http:// or https://.');
      return;
    }
    const newTpl: WorkTemplateItem = {
      id: generateSafeId('tpl'),
      name: tplName.trim().slice(0, 80),
      titlePrefix: (tplPrefix.trim() || tplName.trim()).slice(0, 120),
      defaultPriority: tplPriority,
      guidance: tplGuidance.trim().slice(0, 1000),
      ...(cleanUrl ? { guidanceUrl: cleanUrl.slice(0, 260) } : {}),
    };
    setDraft((prev) => ({
      ...prev,
      workTemplates: [...prev.workTemplates, newTpl].slice(0, 20),
    }));
    setTplName('');
    setTplPrefix('');
    setTplGuidance('');
    setTplUrl('');
  };

  const handleRemoveTemplate = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      workTemplates: prev.workTemplates.filter((t) => t.id !== id),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (draft.businessName.trim().length < 2) {
      setFormError('Business name must be at least 2 characters.');
      return;
    }
    if (!PHONE_PATTERN.test(draft.adminWhatsappPhone.trim())) {
      setFormError('Enter a valid Admin WhatsApp phone number (e.g. +91 98201 12233).');
      return;
    }

    setSaving(true);
    try {
      await onSaveSettings(draft);
      setSavedFlag(true);
      setTimeout(() => setSavedFlag(false), 2400);
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setDraft(createDefaultWorkspaceSettings());
  };

  const previewGreeting = (draft.whatsappGreeting || 'Hi {name}, here is your daily work brief for {date}:')
    .replace(/\{name\}/gi, 'Rahul Verma')
    .replace(/\{date\}/gi, '2026-12-11')
    .replace(/\{business\}/gi, draft.businessName || 'BizMeals ERP');

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Sticky Top Action Bar */}
      <div className="erp-card-enter erp-stagger-0 bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Workspace Customization &amp; Standards
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tailor your business name, currency, simplified navigation mode, reusable work templates, and WhatsApp scripts.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
          >
            {savedFlag ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            {saving ? 'Saving...' : savedFlag ? 'Saved' : 'Save Workspace Settings'}
          </button>
        </div>
      </div>

      {formError && (
        <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 px-4 py-2.5 rounded-lg">
          {formError}
        </p>
      )}

      {/* Row 1: Business Identity + Workspace Navigation Simplicity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="erp-card-enter erp-stagger-1 lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-semibold text-slate-900">
              01. Company Identity &amp; Currency
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Applies instantly across your sidebar, Employee Portal, WhatsApp briefs, and Client Delivery Reports.
            </p>
          </div>

          <div className="space-y-3.5">
            <div>
              <label htmlFor="settings-business-name" className="block text-xs font-medium text-slate-700 mb-1">
                Company / Agency Name *
              </label>
              <input
                id="settings-business-name"
                type="text"
                value={draft.businessName}
                onChange={(e) => setDraft((prev) => ({ ...prev, businessName: e.target.value }))}
                placeholder="e.g. Apex Creative Studio"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="settings-currency" className="block text-xs font-medium text-slate-700 mb-1">
                  Display Currency
                </label>
                <select
                  id="settings-currency"
                  value={draft.currencyCode}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      currencyCode: e.target.value as CurrencyCode,
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
                >
                  <option value="USD">USD ($) — US Dollar</option>
                  <option value="INR">INR (₹) — Indian Rupee</option>
                  <option value="EUR">EUR (€) — Euro</option>
                  <option value="GBP">GBP (£) — British Pound</option>
                  <option value="AED">AED — UAE Dirham</option>
                </select>
              </div>

              <div>
                <label htmlFor="settings-admin-phone" className="block text-xs font-medium text-slate-700 mb-1">
                  Admin WhatsApp Number *
                </label>
                <input
                  id="settings-admin-phone"
                  type="text"
                  value={draft.adminWhatsappPhone}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, adminWhatsappPhone: e.target.value }))
                  }
                  placeholder="+91 98201 12233"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  required
                />
              </div>
            </div>
          </div>
        </section>

        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-semibold text-slate-900">
              02. Interface Simplicity &amp; Module Visibility
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Hide unused ERP modules to keep your daily workspace uncluttered and effortless.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setDraft((prev) => ({ ...prev, workspaceMode: 'focused' }))}
              className={`text-left p-3.5 rounded-lg border transition-colors ${
                draft.workspaceMode === 'focused'
                  ? 'border-blue-700 bg-blue-50/70'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <p className="text-sm font-semibold text-slate-900">Focused Daily Mode</p>
              <p className="text-xs text-slate-600 mt-1">
                Streamlined 4-menu layout: Overview, Work &amp; Follow-Up, Clients, and Customize.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setDraft((prev) => ({ ...prev, workspaceMode: 'full' }))}
              className={`text-left p-3.5 rounded-lg border transition-colors ${
                draft.workspaceMode === 'full'
                  ? 'border-blue-700 bg-blue-50/70'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <p className="text-sm font-semibold text-slate-900">Full ERP Mode</p>
              <p className="text-xs text-slate-600 mt-1">
                Choose any combination of Projects, HR, Google Sheets, CRM, and AI modules below.
              </p>
            </button>
          </div>

          {draft.workspaceMode === 'full' && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-700">Enabled Sidebar Modules</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {OPTIONAL_MODULES.map((mod) => {
                  const checked = draft.visibleModules.includes(mod.id);
                  return (
                    <label
                      key={mod.id}
                      className="flex items-start gap-2.5 p-2.5 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleModule(mod.id)}
                        className="mt-0.5 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-slate-900">{mod.label}</span>
                        <span className="block text-[11px] text-slate-500">{mod.desc}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Row 2: Reusable 1-Click Work & Guidance Templates */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="border-b border-slate-100 pb-3">
          <h3 className="text-base font-semibold text-slate-900">
            03. Reusable Work &amp; Guidance Templates ({draft.workTemplates.length})
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Save your recurring client deliverables here so you can pre-fill title, priority, and employee guidance in 1 click inside Work &amp; Follow-Up.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {draft.workTemplates.map((tpl) => (
            <div
              key={tpl.id}
              className="border border-slate-200 rounded-lg p-3.5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">{tpl.name}</p>
                  <button
                    type="button"
                    onClick={() => handleRemoveTemplate(tpl.id)}
                    aria-label={`Remove template ${tpl.name}`}
                    className="p-1 text-slate-400 hover:text-red-700 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-slate-500">
                  Prefix: <span className="text-slate-700">{tpl.titlePrefix}</span> · Priority:{' '}
                  <span className="capitalize font-medium text-slate-800">{tpl.defaultPriority}</span>
                </p>
                <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                  {tpl.guidance}
                </p>
              </div>
              {tpl.guidanceUrl && (
                <p className="text-[11px] font-mono text-blue-700 truncate">{tpl.guidanceUrl}</p>
              )}
            </div>
          ))}
        </div>

        {/* Add New Template Row */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <p className="text-xs font-semibold text-slate-800">Add Custom Work Template</p>
          {tplError && (
            <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 px-3 py-2 rounded-md">
              {tplError}
            </p>
          )}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-3">
              <label htmlFor="tpl-name" className="block text-[11px] font-medium text-slate-600 mb-1">
                Template Name *
              </label>
              <input
                id="tpl-name"
                type="text"
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="e.g. Monthly SEO Audit"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <div className="md:col-span-4">
              <label htmlFor="tpl-prefix" className="block text-[11px] font-medium text-slate-600 mb-1">
                Default Deliverable Title Prefix
              </label>
              <input
                id="tpl-prefix"
                type="text"
                value={tplPrefix}
                onChange={(e) => setTplPrefix(e.target.value)}
                placeholder="e.g. Run technical SEO & keyword audit for"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="tpl-url" className="block text-[11px] font-medium text-slate-600 mb-1">
                Optional SOP / Brand Guide URL
              </label>
              <input
                id="tpl-url"
                type="url"
                value={tplUrl}
                onChange={(e) => setTplUrl(e.target.value)}
                placeholder="https://docs.google.com/..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="tpl-priority" className="block text-[11px] font-medium text-slate-600 mb-1">
                Default Priority
              </label>
              <select
                id="tpl-priority"
                value={tplPriority}
                onChange={(e) => setTplPriority(e.target.value as DailyTaskItem['priority'])}
                className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 items-end">
            <div className="flex-1 w-full">
              <label htmlFor="tpl-guidance" className="block text-[11px] font-medium text-slate-600 mb-1">
                Standard Employee / Freelancer Guidance *
              </label>
              <input
                id="tpl-guidance"
                type="text"
                value={tplGuidance}
                onChange={(e) => setTplGuidance(e.target.value)}
                placeholder="Step-by-step instructions attached automatically whenever this template is chosen..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <button
              type="button"
              onClick={handleAddTemplate}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Template
            </button>
          </div>
        </div>
      </section>

      {/* Row 3: Custom WhatsApp Script + Instant Offline CSV Backups */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-semibold text-slate-900">
              04. WhatsApp Brief Message Customization
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Use <span className="font-mono">{'{name}'}</span>, <span className="font-mono">{'{date}'}</span>, and{' '}
              <span className="font-mono">{'{business}'}</span> to personalize daily WhatsApp dispatches automatically.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="settings-wa-greeting" className="block text-xs font-medium text-slate-700 mb-1">
                Opening Greeting Line
              </label>
              <input
                id="settings-wa-greeting"
                type="text"
                value={draft.whatsappGreeting}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, whatsappGreeting: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <div>
              <label htmlFor="settings-wa-footer" className="block text-xs font-medium text-slate-700 mb-1">
                Closing Reminder Line
              </label>
              <textarea
                id="settings-wa-footer"
                rows={2}
                value={draft.whatsappFooter}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, whatsappFooter: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-700 space-y-1">
              <p className="font-semibold text-slate-900">Live WhatsApp Preview</p>
              <p>{previewGreeting}</p>
              <p className="text-slate-500">1. [HIGH] Example client deliverable — Project Name</p>
              <p>{draft.whatsappFooter}</p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-base font-semibold text-slate-900">
              05. Instant Offline CSV Exports
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Download clean spreadsheet-ready CSV backups anytime—works without Google Sheets sign-in.
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() =>
                triggerCsvDownload('completed-work-proofs.csv', completedTasksToMatrix(workspace.tasks))
              }
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
            >
              <span>Completed Work &amp; Client Proof Log ({workspace.tasks.filter((t) => t.status === 'completed').length} rows)</span>
              <Download className="w-4 h-4 text-blue-700 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() =>
                triggerCsvDownload('all-work-assignments.csv', serializeDatasetToMatrix('tasks', workspace))
              }
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
            >
              <span>All Daily Work Assignments ({workspace.tasks.length} rows)</span>
              <Download className="w-4 h-4 text-blue-700 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() =>
                triggerCsvDownload('projects-sop-tracker.csv', serializeDatasetToMatrix('projects', workspace))
              }
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
            >
              <span>Projects &amp; SOP Compliance ({workspace.projects.length} rows)</span>
              <Download className="w-4 h-4 text-blue-700 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() =>
                triggerCsvDownload('linkedin-clients-crm.csv', serializeDatasetToMatrix('clients', workspace))
              }
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
            >
              <span>LinkedIn Clients &amp; Retainers CRM ({workspace.clients.length} rows)</span>
              <Download className="w-4 h-4 text-blue-700 shrink-0" />
            </button>
          </div>
        </section>
      </div>
    </form>
  );
}
