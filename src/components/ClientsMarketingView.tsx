import React, { useState } from 'react';
import {
  ExternalLink,
  FolderPlus,
  Mail,
  MessageSquare,
  Pencil,
  Plus,
  Presentation,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  CurrencyCode,
  DailyTaskItem,
  LinkedInClientItem,
  MarketingCampaignItem,
  ProjectItem,
  TeamMemberItem,
} from '../types';
import { buildWhatsAppUrl, formatCurrency, generateSafeId } from '../utils/erpLogic';
import { buildFilterTransitionKey, getStaggerClass } from '../utils/motionHelpers';
import { WorkspaceLaunchTarget } from './GoogleWorkspaceSuiteView';
import { LinkedInInboxCopilot } from './LinkedInInboxCopilot';

interface ClientsMarketingViewProps {
  clients: LinkedInClientItem[];
  campaigns: MarketingCampaignItem[];
  projects?: ProjectItem[];
  teamMembers?: TeamMemberItem[];
  ownerId: string;
  currencyCode?: CurrencyCode;
  onCreateClient: (client: LinkedInClientItem) => Promise<void>;
  onCreateTask?: (task: DailyTaskItem) => Promise<void>;
  onUpdateClientStage: (clientId: string, stage: LinkedInClientItem['stage']) => Promise<void>;
  onUpdateClient?: (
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
  ) => Promise<void>;
  onDeleteClient?: (clientId: string) => Promise<void>;
  onConvertClientToProject?: (client: LinkedInClientItem) => Promise<void>;
  onCreateCampaign: (campaign: MarketingCampaignItem) => Promise<void>;
  onUpdateCampaign?: (
    campaignId: string,
    updates: Partial<
      Pick<MarketingCampaignItem, 'status' | 'leadsGenerated' | 'budget'>
    >
  ) => Promise<void>;
  onDeleteCampaign?: (campaignId: string) => Promise<void>;
  onOpenGoogleWorkspace?: (target: WorkspaceLaunchTarget) => void;
}

const STAGE_LABELS: Record<LinkedInClientItem['stage'], string> = {
  outreach: 'Outreach',
  qualified: 'Qualified',
  proposal: 'Proposal',
  active_client: 'Active Client',
  retainer: 'Retainer',
};

const CHANNEL_LABELS: Record<MarketingCampaignItem['channel'], string> = {
  linkedin_outreach: 'LinkedIn Outreach',
  paid_ads: 'Paid Ads',
  content_seo: 'Content & SEO',
  whatsapp_broadcast: 'WhatsApp Broadcast',
  referral: 'Client Referral',
};

export function ClientsMarketingView({
  clients,
  campaigns,
  projects = [],
  teamMembers = [],
  ownerId,
  currencyCode = 'USD',
  onCreateClient,
  onCreateTask,
  onUpdateClientStage,
  onUpdateClient,
  onDeleteClient,
  onConvertClientToProject,
  onCreateCampaign,
  onUpdateCampaign,
  onDeleteCampaign,
  onOpenGoogleWorkspace,
}: ClientsMarketingViewProps) {
  const [subTab, setSubTab] = useState<'clients' | 'inbox' | 'campaigns'>('clients');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  // Edit Client modal state
  const [editingClient, setEditingClient] = useState<LinkedInClientItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editCompany, setEditCompany] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editLinkedin, setEditLinkedin] = useState('');
  const [editValue, setEditValue] = useState('0');
  const [editFollowUp, setEditFollowUp] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  const openEditClient = (c: LinkedInClientItem) => {
    setEditingClient(c);
    setEditName(c.name);
    setEditCompany(c.company);
    setEditPhone(c.whatsappPhone);
    setEditEmail(c.email);
    setEditLinkedin(c.linkedinUrl);
    setEditValue(String(c.monthlyValue));
    setEditFollowUp(c.nextFollowUp);
    setEditNotes(c.notes);
  };

  const handleSaveClientEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClient || !onUpdateClient || editName.trim().length < 2 || !editCompany.trim()) return;
    setEditSaving(true);
    try {
      await onUpdateClient(editingClient.id, {
        name: editName.trim().slice(0, 120),
        company: editCompany.trim().slice(0, 120),
        whatsappPhone: editPhone.trim().slice(0, 24),
        email: editEmail.trim().slice(0, 160),
        linkedinUrl: editLinkedin.trim().slice(0, 260),
        monthlyValue: Math.max(0, Number(editValue) || 0),
        nextFollowUp: editFollowUp || editingClient.nextFollowUp,
        notes: editNotes.trim().slice(0, 1000),
      });
      setEditingClient(null);
    } finally {
      setEditSaving(false);
    }
  };

  // Client form state
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [email, setEmail] = useState('');
  const [stage, setStage] = useState<LinkedInClientItem['stage']>('qualified');
  const [monthlyValue, setMonthlyValue] = useState('3500');
  const [nextFollowUp, setNextFollowUp] = useState('2026-12-12');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  // Campaign form state
  const [campName, setCampName] = useState('');
  const [channel, setChannel] = useState<MarketingCampaignItem['channel']>('linkedin_outreach');
  const [campBudget, setCampBudget] = useState('2000');
  const [leadsGenerated, setLeadsGenerated] = useState('12');
  const [campOwner, setCampOwner] = useState('Elena Rostova');

  const filteredClients = clients.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.company.toLowerCase().includes(q) ||
      c.notes.toLowerCase().includes(q)
    );
  });

  const totalRetainer = clients
    .filter((c) => c.stage === 'active_client' || c.stage === 'retainer')
    .reduce((sum, c) => sum + c.monthlyValue, 0);
  const totalPipeline = clients.reduce((sum, c) => sum + c.monthlyValue, 0);

  const handleAddClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (name.trim().length < 2 || !company.trim()) {
      setFormError('Contact name and company name are required.');
      return;
    }
    const newClient: LinkedInClientItem = {
      id: generateSafeId('cli'),
      name: name.trim().slice(0, 120),
      company: company.trim().slice(0, 120),
      linkedinUrl: linkedinUrl.trim().slice(0, 260),
      whatsappPhone: whatsappPhone.trim().slice(0, 24),
      email: email.trim().slice(0, 160),
      stage,
      monthlyValue: Math.max(0, Number(monthlyValue) || 0),
      nextFollowUp: nextFollowUp || '2026-12-12',
      notes: notes.trim().slice(0, 1000),
      ownerId,
    };
    await onCreateClient(newClient);
    setName('');
    setCompany('');
    setLinkedinUrl('');
    setWhatsappPhone('');
    setEmail('');
    setNotes('');
    setShowAddForm(false);
  };

  const handleAddCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (campName.trim().length < 2) {
      setFormError('Campaign name must be at least 2 characters.');
      return;
    }
    const newCampaign: MarketingCampaignItem = {
      id: generateSafeId('cmp'),
      name: campName.trim().slice(0, 140),
      channel,
      status: 'active',
      budget: Math.max(0, Number(campBudget) || 0),
      leadsGenerated: Math.max(0, Number(leadsGenerated) || 0),
      ownerName: campOwner.trim().slice(0, 120) || 'Marketing Lead',
      ownerId,
    };
    await onCreateCampaign(newCampaign);
    setCampName('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => {
              setSubTab('clients');
              setShowAddForm(false);
            }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'clients'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            LinkedIn Clients ({clients.length})
          </button>
          <button
            type="button"
            data-testid="tab-linkedin-inbox-copilot"
            onClick={() => {
              setSubTab('inbox');
              setShowAddForm(false);
            }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'inbox'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            LinkedIn Inbox Copilot
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('campaigns');
              setShowAddForm(false);
            }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'campaigns'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Marketing Campaigns ({campaigns.length})
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-xs text-slate-600 font-mono tabular-nums hidden md:block">
            Retainers: <strong className="text-slate-900">{formatCurrency(totalRetainer, currencyCode)}/mo</strong>{' '}
            <span aria-hidden="true">·</span> Total Pipeline:{' '}
            <strong className="text-slate-900">{formatCurrency(totalPipeline, currencyCode)}/mo</strong>
          </div>
          {subTab !== 'inbox' && (
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              {subTab === 'clients' ? 'Add LinkedIn Client' : 'Launch Campaign'}
            </button>
          )}
        </div>
      </div>

      {/* Add Form */}
      {showAddForm && subTab === 'clients' && (
        <form
          onSubmit={handleAddClient}
          className="erp-card-enter bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">
            Add LinkedIn Client or B2B Lead
          </h2>
          {formError && (
            <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 px-3 py-2 rounded-md">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="cli-name" className="block text-xs font-medium text-slate-700 mb-1">
                Contact Full Name *
              </label>
              <input
                id="cli-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Hannah Brooks"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                required
              />
            </div>
            <div>
              <label htmlFor="cli-company" className="block text-xs font-medium text-slate-700 mb-1">
                Company *
              </label>
              <input
                id="cli-company"
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="e.g. Meridian Supply Co"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                required
              />
            </div>
            <div>
              <label htmlFor="cli-linkedin" className="block text-xs font-medium text-slate-700 mb-1">
                LinkedIn Profile URL
              </label>
              <input
                id="cli-linkedin"
                type="url"
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="https://linkedin.com/in/..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label htmlFor="cli-phone" className="block text-xs font-medium text-slate-700 mb-1">
                WhatsApp Number
              </label>
              <input
                id="cli-phone"
                type="text"
                value={whatsappPhone}
                onChange={(e) => setWhatsappPhone(e.target.value)}
                placeholder="+1 415 555 0190"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <div>
              <label htmlFor="cli-email" className="block text-xs font-medium text-slate-700 mb-1">
                Work Email
              </label>
              <input
                id="cli-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="hannah@meridian.io"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <div>
              <label htmlFor="cli-stage" className="block text-xs font-medium text-slate-700 mb-1">
                Pipeline Stage
              </label>
              <select
                id="cli-stage"
                value={stage}
                onChange={(e) => setStage(e.target.value as LinkedInClientItem['stage'])}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
              >
                <option value="outreach">Outreach</option>
                <option value="qualified">Qualified</option>
                <option value="proposal">Proposal</option>
                <option value="active_client">Active Client</option>
                <option value="retainer">Retainer</option>
              </select>
            </div>
            <div>
              <label htmlFor="cli-value" className="block text-xs font-medium text-slate-700 mb-1">
                Monthly Value (USD)
              </label>
              <input
                id="cli-value"
                type="number"
                min={0}
                value={monthlyValue}
                onChange={(e) => setMonthlyValue(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="cli-followup" className="block text-xs font-medium text-slate-700 mb-1">
                Next Follow-Up
              </label>
              <input
                id="cli-followup"
                type="date"
                value={nextFollowUp}
                onChange={(e) => setNextFollowUp(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="cli-notes" className="block text-xs font-medium text-slate-700 mb-1">
                Client Context & Project Requirements
              </label>
              <input
                id="cli-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="LinkedIn discussion summary, service needs, decision timeline..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
            >
              Save Client
            </button>
          </div>
        </form>
      )}

      {showAddForm && subTab === 'campaigns' && (
        <form
          onSubmit={handleAddCampaign}
          className="erp-card-enter bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">
            New Marketing Campaign
          </h2>
          {formError && (
            <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 px-3 py-2 rounded-md">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <div className="md:col-span-2">
              <label htmlFor="cmp-name" className="block text-xs font-medium text-slate-700 mb-1">
                Campaign Name *
              </label>
              <input
                id="cmp-name"
                type="text"
                value={campName}
                onChange={(e) => setCampName(e.target.value)}
                placeholder="e.g. LinkedIn Decision-Maker Sprint"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                required
              />
            </div>
            <div>
              <label htmlFor="cmp-channel" className="block text-xs font-medium text-slate-700 mb-1">
                Channel
              </label>
              <select
                id="cmp-channel"
                value={channel}
                onChange={(e) => setChannel(e.target.value as MarketingCampaignItem['channel'])}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="linkedin_outreach">LinkedIn Outreach</option>
                <option value="paid_ads">Paid Ads</option>
                <option value="content_seo">Content & SEO</option>
                <option value="whatsapp_broadcast">WhatsApp Broadcast</option>
                <option value="referral">Client Referral</option>
              </select>
            </div>
            <div>
              <label htmlFor="cmp-budget" className="block text-xs font-medium text-slate-700 mb-1">
                Budget (USD)
              </label>
              <input
                id="cmp-budget"
                type="number"
                min={0}
                value={campBudget}
                onChange={(e) => setCampBudget(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="cmp-leads" className="block text-xs font-medium text-slate-700 mb-1">
                Initial Leads
              </label>
              <input
                id="cmp-leads"
                type="number"
                min={0}
                value={leadsGenerated}
                onChange={(e) => setLeadsGenerated(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2">
              <label htmlFor="cmp-owner" className="text-xs font-medium text-slate-700">
                Owner:
              </label>
              <input
                id="cmp-owner"
                type="text"
                value={campOwner}
                onChange={(e) => setCampOwner(e.target.value)}
                className="px-2.5 py-1 text-xs border border-slate-300 rounded-md"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
              >
                Save Campaign
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Content Table */}
      {subTab === 'clients' ? (
        <section
          key="tab-clients"
          className="erp-view-enter bg-white border border-slate-200 rounded-lg overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-900">
              LinkedIn Client Pipeline & Active Accounts
            </h3>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="client-search" className="sr-only">
                Search LinkedIn clients
              </label>
              <input
                id="client-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search contact or company..."
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>

          {filteredClients.length === 0 ? (
            <div className="erp-view-enter p-8 text-center text-sm text-slate-500">
              No clients found. Add your first LinkedIn prospect or import from Google Sheets.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium text-slate-500 bg-slate-50/70">
                    <th className="py-2.5 px-5">Client & Company</th>
                    <th className="py-2.5 px-4">Stage</th>
                    <th className="py-2.5 px-4 text-right">Monthly Value</th>
                    <th className="py-2.5 px-4">Follow-Up</th>
                    <th className="py-2.5 px-5 text-right">Connect</th>
                  </tr>
                </thead>
                <tbody
                  key={buildFilterTransitionKey(
                    'clients',
                    filteredClients.map((c) => c.id)
                  )}
                  className="divide-y divide-slate-100 text-sm"
                >
                  {filteredClients.map((client, idx) => (
                    <tr
                      key={client.id}
                      className={`erp-list-item ${getStaggerClass(idx)} hover:bg-slate-50/80 transition-colors`}
                    >
                      <td className="py-3 px-5">
                        <div className="font-medium text-slate-900">
                          {client.name}{' '}
                          <span className="font-normal text-slate-500">· {client.company}</span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 max-w-md truncate">
                          {client.notes || client.email || 'LinkedIn CRM Account'}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <label htmlFor={`stage-${client.id}`} className="sr-only">
                          Stage for {client.name}
                        </label>
                        <select
                          id={`stage-${client.id}`}
                          value={client.stage}
                          onChange={(e) =>
                            onUpdateClientStage(
                              client.id,
                              e.target.value as LinkedInClientItem['stage']
                            )
                          }
                          className="px-2.5 py-1 text-xs font-medium border border-slate-300 rounded-md bg-white text-slate-800"
                        >
                          {(Object.keys(STAGE_LABELS) as LinkedInClientItem['stage'][]).map((s) => (
                            <option key={s} value={s}>
                              {STAGE_LABELS[s]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(client.monthlyValue, currencyCode)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {client.nextFollowUp}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {onConvertClientToProject && (
                            <button
                              type="button"
                              onClick={() => void onConvertClientToProject(client)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap"
                            >
                              <FolderPlus className="w-3.5 h-3.5" />
                              Start Project
                            </button>
                          )}
                          {client.linkedinUrl && (
                            <a
                              href={client.linkedinUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md transition-colors"
                            >
                              LinkedIn <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          {client.whatsappPhone && (
                            <a
                              href={buildWhatsAppUrl(
                                client.whatsappPhone,
                                `Hi ${client.name}, following up on our ${client.company} project update.`
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Message ${client.name} on WhatsApp`}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              WhatsApp
                            </a>
                          )}
                          {onOpenGoogleWorkspace && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenGoogleWorkspace({
                                  tab: 'calendar_gmail',
                                  clientId: client.id,
                                })
                              }
                              aria-label={`Draft Gmail email to ${client.name}`}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50 rounded-md transition-colors whitespace-nowrap"
                            >
                              <Mail className="w-3.5 h-3.5" />
                              Gmail
                            </button>
                          )}
                          {onUpdateClient && (
                            <button
                              type="button"
                              onClick={() => openEditClient(client)}
                              aria-label={`Edit client ${client.name}`}
                              className="p-1.5 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onDeleteClient && (
                            <button
                              type="button"
                              onClick={() => void onDeleteClient(client.id)}
                              aria-label={`Delete client ${client.name}`}
                              className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : subTab === 'inbox' ? (
        <LinkedInInboxCopilot
          key="tab-inbox"
          ownerId={ownerId}
          currencyCode={currencyCode}
          clients={clients}
          projects={projects}
          teamMembers={teamMembers}
          onCreateClient={onCreateClient}
          onCreateTask={
            onCreateTask ||
            (async () => {
              /* noop fallback if task callback omitted */
            })
          }
          onOpenGoogleWorkspace={onOpenGoogleWorkspace}
        />
      ) : (
        <section
          key="tab-campaigns"
          className="erp-view-enter bg-white border border-slate-200 rounded-lg overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">
              Active & Historical Marketing Campaigns
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium text-slate-500 bg-slate-50/70">
                  <th className="py-2.5 px-5">Campaign</th>
                  <th className="py-2.5 px-4">Channel</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Budget</th>
                  <th className="py-2.5 px-4 text-right">Leads</th>
                  <th className="py-2.5 px-5 text-right">Cost / Lead</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {campaigns.map((cmp, idx) => {
                  const cpl = cmp.leadsGenerated > 0 ? cmp.budget / cmp.leadsGenerated : 0;
                  return (
                    <tr
                      key={cmp.id}
                      className={`erp-list-item ${getStaggerClass(idx)} hover:bg-slate-50/80 transition-colors`}
                    >
                      <td className="py-3 px-5">
                        <div className="font-medium text-slate-900">{cmp.name}</div>
                        <div className="text-xs text-slate-500">Owner: {cmp.ownerName}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {CHANNEL_LABELS[cmp.channel]}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {onUpdateCampaign ? (
                          <>
                            <label htmlFor={`camp-status-${cmp.id}`} className="sr-only">
                              Status for {cmp.name}
                            </label>
                            <select
                              id={`camp-status-${cmp.id}`}
                              value={cmp.status}
                              onChange={(e) =>
                                void onUpdateCampaign(cmp.id, {
                                  status: e.target.value as MarketingCampaignItem['status'],
                                })
                              }
                              className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white text-slate-800"
                            >
                              <option value="planned">Planned</option>
                              <option value="active">Active</option>
                              <option value="paused">Paused</option>
                              <option value="completed">Completed</option>
                            </select>
                          </>
                        ) : (
                          <span className="text-xs capitalize text-slate-700">{cmp.status}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-900">
                        {formatCurrency(cmp.budget, currencyCode)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums text-emerald-700 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <span>{cmp.leadsGenerated}</span>
                          {onUpdateCampaign && (
                            <button
                              type="button"
                              onClick={() =>
                                void onUpdateCampaign(cmp.id, {
                                  leadsGenerated: cmp.leadsGenerated + 1,
                                })
                              }
                              aria-label={`Add lead to ${cmp.name}`}
                              className="px-1.5 py-0.5 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded"
                            >
                              +1
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-5 text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <span>{cpl > 0 ? formatCurrency(cpl, currencyCode) : '—'}</span>
                          {onOpenGoogleWorkspace && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenGoogleWorkspace({
                                  tab: 'slides',
                                  campaignId: cmp.id,
                                })
                              }
                              aria-label={`Open Slides deck and brief for ${cmp.name}`}
                              className="inline-flex items-center gap-1 px-2 py-1 font-sans text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors whitespace-nowrap"
                            >
                              <Presentation className="w-3.5 h-3.5" />
                              Deck &amp; Brief
                            </button>
                          )}
                          {onDeleteCampaign && (
                            <button
                              type="button"
                              onClick={() => void onDeleteCampaign(cmp.id)}
                              aria-label={`Delete campaign ${cmp.name}`}
                              className="p-1 text-slate-400 hover:text-red-700 rounded transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Edit Client Modal */}
      {editingClient && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-client-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveClientEdit}
            className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 id="edit-client-modal-title" className="text-base font-bold text-slate-900">
                Edit LinkedIn Client
              </h3>
              <button
                type="button"
                onClick={() => setEditingClient(null)}
                aria-label="Close edit client dialog"
                className="p-1 text-slate-400 hover:text-slate-800 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-cli-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Contact Name *
                </label>
                <input
                  id="edit-cli-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div>
                <label htmlFor="edit-cli-company" className="block text-xs font-medium text-slate-700 mb-1">
                  Company *
                </label>
                <input
                  id="edit-cli-company"
                  type="text"
                  value={editCompany}
                  onChange={(e) => setEditCompany(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div>
                <label htmlFor="edit-cli-value" className="block text-xs font-medium text-slate-700 mb-1">
                  Monthly Value
                </label>
                <input
                  id="edit-cli-value"
                  type="number"
                  min={0}
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="edit-cli-followup" className="block text-xs font-medium text-slate-700 mb-1">
                  Next Follow-Up
                </label>
                <input
                  id="edit-cli-followup"
                  type="date"
                  value={editFollowUp}
                  onChange={(e) => setEditFollowUp(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="edit-cli-phone" className="block text-xs font-medium text-slate-700 mb-1">
                  WhatsApp Phone
                </label>
                <input
                  id="edit-cli-phone"
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="edit-cli-email" className="block text-xs font-medium text-slate-700 mb-1">
                  Email
                </label>
                <input
                  id="edit-cli-email"
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label htmlFor="edit-cli-linkedin" className="block text-xs font-medium text-slate-700 mb-1">
                LinkedIn Profile URL
              </label>
              <input
                id="edit-cli-linkedin"
                type="url"
                value={editLinkedin}
                onChange={(e) => setEditLinkedin(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="edit-cli-notes" className="block text-xs font-medium text-slate-700 mb-1">
                Account Notes
              </label>
              <textarea
                id="edit-cli-notes"
                rows={3}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingClient(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-50"
              >
                {editSaving ? 'Saving...' : 'Save Client'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
