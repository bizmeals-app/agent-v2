import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  FileUp,
  FolderKanban,
  MessageSquare,
  Plus,
  Rocket,
  Save,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AgentInstructionDoc,
  AgentVoiceName,
  ExecutiveAgentId,
  ExecutiveAgentProfile,
  ExecutiveTeamState,
  getActiveDocsForAgent,
  InstructionCategory,
  parseUploadedInstructionFile,
} from '../utils/aiExecutiveTeam';
import { generateSafeId } from '../utils/erpLogic';
import { buildFilterTransitionKey, getStaggerClass } from '../utils/motionHelpers';
import { AudioWaveIndicator } from './AudioWaveIndicator';

interface AgentPlaybooksPanelProps {
  team: ExecutiveTeamState;
  bizMealsProjectCount: number;
  launchingBizMeals: boolean;
  speakingId: string | null;
  onSelectAgentForChat: (agentId: ExecutiveAgentId) => void;
  onUpdateAgentProfile: (
    agentId: ExecutiveAgentId,
    updates: Partial<ExecutiveAgentProfile>
  ) => void;
  onAddInstructionDoc: (doc: AgentInstructionDoc) => void;
  onToggleInstructionDoc: (docId: string) => void;
  onDeleteInstructionDoc: (docId: string) => void;
  onSpeakSample: (id: string, text: string, profile: ExecutiveAgentProfile) => Promise<void>;
  onStopSpeaking: () => void;
  onLaunchBizMealsBlueprint: () => Promise<void>;
  onOpenProjects: () => void;
}

const CATEGORY_LABELS: Record<InstructionCategory, string> = {
  sop: 'SOP / Process',
  strategy: 'Strategy',
  culture: 'Culture & Tone',
  learning: 'Self-Upgrade Learning',
};

const VOICE_OPTIONS: Array<{ value: AgentVoiceName; label: string }> = [
  { value: 'Kore', label: 'Kore — Warm, expressive, poised (Recommended for Nitya)' },
  { value: 'Zephyr', label: 'Zephyr — Bright, warm, steady' },
  { value: 'Puck', label: 'Puck — Lively, upbeat, creative' },
  { value: 'Charon', label: 'Charon — Calm, deep, reassuring' },
  { value: 'Fenrir', label: 'Fenrir — Confident, strong, grounded' },
];

export function AgentPlaybooksPanel({
  team,
  bizMealsProjectCount,
  launchingBizMeals,
  speakingId,
  onSelectAgentForChat,
  onUpdateAgentProfile,
  onAddInstructionDoc,
  onToggleInstructionDoc,
  onDeleteInstructionDoc,
  onSpeakSample,
  onStopSpeaking,
  onLaunchBizMealsBlueprint,
  onOpenProjects,
}: AgentPlaybooksPanelProps) {
  const [selectedId, setSelectedId] = useState<ExecutiveAgentId>(team.activeAgentId);
  const selectedProfile =
    team.profiles.find((p) => p.id === selectedId) || team.profiles[0];

  // Editable profile fields
  const [draftName, setDraftName] = useState(selectedProfile.name);
  const [draftVoice, setDraftVoice] = useState<AgentVoiceName>(selectedProfile.voiceName);
  const [draftVoiceStyle, setDraftVoiceStyle] = useState(selectedProfile.voiceStyle);
  const [draftPersonality, setDraftPersonality] = useState(selectedProfile.personality);
  const [draftStrategy, setDraftStrategy] = useState(selectedProfile.strategyFocus);
  const [draftCustom, setDraftCustom] = useState(selectedProfile.customInstructions);
  const [savedProfileFlash, setSavedProfileFlash] = useState(false);

  // Flexible SOP / Strategy Upload & Manual Add state
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<InstructionCategory>('sop');
  const [docTarget, setDocTarget] = useState<ExecutiveAgentId | 'all'>('all');
  const [docContent, setDocContent] = useState('');
  const [docSourceFile, setDocSourceFile] = useState<string | undefined>(undefined);
  const [docError, setDocError] = useState('');
  const [docFilter, setDocFilter] = useState<ExecutiveAgentId | 'all'>('all');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraftName(selectedProfile.name);
    setDraftVoice(selectedProfile.voiceName);
    setDraftVoiceStyle(selectedProfile.voiceStyle);
    setDraftPersonality(selectedProfile.personality);
    setDraftStrategy(selectedProfile.strategyFocus);
    setDraftCustom(selectedProfile.customInstructions);
    setSavedProfileFlash(false);
  }, [selectedProfile]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateAgentProfile(selectedProfile.id, {
      name: draftName.trim() || selectedProfile.name,
      voiceName: draftVoice,
      voiceStyle: draftVoiceStyle.trim() || selectedProfile.voiceStyle,
      personality: draftPersonality.trim() || selectedProfile.personality,
      strategyFocus: draftStrategy.trim() || selectedProfile.strategyFocus,
      customInstructions: draftCustom.trim(),
    });
    setSavedProfileFlash(true);
    setTimeout(() => setSavedProfileFlash(false), 1800);
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setDocError('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseUploadedInstructionFile(file.name, text);
      if (!parsed.ok || !parsed.content) {
        setDocError(parsed.error || 'Could not read uploaded file.');
        return;
      }
      setDocTitle(parsed.title || file.name);
      setDocContent(parsed.content);
      setDocSourceFile(file.name);
    } catch {
      setDocError('Unable to read the selected file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddDoc = (e: React.FormEvent) => {
    e.preventDefault();
    setDocError('');
    if (docTitle.trim().length < 2) {
      setDocError('Enter a clear SOP or instruction title (at least 2 characters).');
      return;
    }
    if (docContent.trim().length < 8) {
      setDocError('Add clear instructions or upload a .txt / .md / .csv / .json file.');
      return;
    }
    onAddInstructionDoc({
      id: generateSafeId('doc'),
      title: docTitle.trim().slice(0, 140),
      category: docCategory,
      targetAgentId: docTarget,
      content: docContent.trim(),
      sourceFileName: docSourceFile,
      active: true,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    setDocTitle('');
    setDocContent('');
    setDocSourceFile(undefined);
  };

  const filteredDocs =
    docFilter === 'all'
      ? team.docs
      : team.docs.filter((d) => d.targetAgentId === 'all' || d.targetAgentId === docFilter);

  const sampleVoiceId = `sample_${selectedProfile.id}`;
  const isSpeakingSample = speakingId === sampleVoiceId;

  return (
    <div className="space-y-6">
      {/* BizMeals Startup Master Program Launchpad */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col @3xl:flex-row @3xl:items-center @3xl:justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2">
            <Rocket className="w-4 h-4 text-blue-700 shrink-0" />
            <h3 className="text-sm font-bold text-slate-900">
              BizMeals Startup Master Program &amp; 5 Sub-Projects
            </h3>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
            Launch the full BizMeals founder blueprint directly into your ERP: 1 Master Launch Program (Nitya · CEO) + 5 linked Sub-Projects (Tech App &amp; GitHub CI · CTO, Cloud Kitchen &amp; Fleet · COO, Corporate B2B Subscriptions · CSO, Brand &amp; Reels · CMO, Compliance &amp; Finance · HQ) with 10 assigned starter tasks, 3 corporate CRM accounts, and 2 launch campaigns.
          </p>
          <p className="text-[11px] font-medium text-slate-500">
            Status:{' '}
            <span className="font-mono text-slate-900">{bizMealsProjectCount}/6</span> BizMeals workstreams currently active in Projects &amp; SOPs
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={launchingBizMeals}
            onClick={() => void onLaunchBizMealsBlueprint()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <Rocket className="w-3.5 h-3.5" />
            {launchingBizMeals
              ? 'Launching Blueprint...'
              : bizMealsProjectCount >= 6
                ? 'BizMeals Blueprint Active'
                : 'Launch BizMeals Startup Blueprint'}
          </button>
          <button
            type="button"
            onClick={onOpenProjects}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <FolderKanban className="w-3.5 h-3.5" />
            Open Projects &amp; SOPs
          </button>
        </div>
      </section>

      {/* Executive AI Board Roster + Profile Editor */}
      <div className="grid grid-cols-1 @4xl:grid-cols-12 gap-6 items-start">
        {/* Left: 6 Executive Agents */}
        <section className="@4xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">
              Executive AI Board ({team.profiles.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Nitya coordinates the whole board; click any specialist to customize tone, strategy &amp; voice
            </p>
          </div>
          <ul className="divide-y divide-slate-100">
            {team.profiles.map((agent, idx) => {
              const isSelected = agent.id === selectedProfile.id;
              const isSpeakingRosterAgent = speakingId === `sample_${agent.id}`;
              const activeDocCount = getActiveDocsForAgent(team.docs, agent.id).length;
              return (
                <li key={agent.id} className={`erp-list-item ${getStaggerClass(idx)}`}>
                  <div
                    className={`px-4 py-3 flex items-start justify-between gap-2 transition-colors ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(agent.id)}
                      className="text-left min-w-0 flex-1"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-slate-900">
                          {agent.name}
                        </span>
                        <span className="text-[11px] font-medium text-blue-800">
                          {agent.shortRole}
                        </span>
                        {isSpeakingRosterAgent && (
                          <AudioWaveIndicator
                            size="sm"
                            label={`${agent.name} is speaking`}
                          />
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                        {agent.roleTitle}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Voice: <span className="font-mono text-slate-700">{agent.voiceName}</span>{' '}
                        <span aria-hidden="true">·</span>{' '}
                        <span className="font-mono text-slate-700">{activeDocCount}</span> active SOPs
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectAgentForChat(agent.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-blue-700 bg-white border border-blue-200 hover:bg-blue-50 rounded-md whitespace-nowrap shrink-0"
                    >
                      <MessageSquare className="w-3 h-3" />
                      Chat
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Right: Selected Agent Persona, Voice & Role Rules */}
        <form
          key={selectedProfile.id}
          onSubmit={handleSaveProfile}
          className="erp-panel-enter @4xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-base font-bold text-slate-900">
                  {selectedProfile.name} — {selectedProfile.roleTitle}
                </h3>
                {isSpeakingSample && (
                  <AudioWaveIndicator
                    size="md"
                    showLabel
                    label={`${selectedProfile.name} voice preview playing`}
                  />
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Customize attitude, speaking voice, strategic mandate, and day-to-day instructions.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (isSpeakingSample) {
                  onStopSpeaking();
                } else {
                  const greeting =
                    selectedProfile.id === 'nitya'
                      ? `Hello! I'm ${draftName || 'Nitya'}, right here beside you. Take a deep breath — tell me what we're building for BizMeals today, and I'll coordinate Arjun, Meera, Kabir, and Ananya so everything moves smoothly.`
                      : `Hi! This is ${draftName || selectedProfile.name}, your ${selectedProfile.roleTitle}. I'm ready to support you and keep BizMeals moving forward with clarity and care.`;
                  void onSpeakSample(sampleVoiceId, greeting, {
                    ...selectedProfile,
                    name: draftName.trim() || selectedProfile.name,
                    voiceName: draftVoice,
                    voiceStyle: draftVoiceStyle.trim() || selectedProfile.voiceStyle,
                  });
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              {isSpeakingSample ? (
                <>
                  <VolumeX className="w-3.5 h-3.5 text-blue-700" />
                  Stop Voice
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-blue-700" />
                  Test Voice
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="agent-edit-name" className="block text-xs font-medium text-slate-700 mb-1">
                Agent Name
              </label>
              <input
                id="agent-edit-name"
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <div>
              <label htmlFor="agent-edit-voice" className="block text-xs font-medium text-slate-700 mb-1">
                Natural Speaking Voice (Gemini 3.8 TTS)
              </label>
              <select
                id="agent-edit-voice"
                value={draftVoice}
                onChange={(e) => setDraftVoice(e.target.value as AgentVoiceName)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
              >
                {VOICE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="agent-edit-style" className="block text-xs font-medium text-slate-700 mb-1">
              Voice Cadence, Tone &amp; Expression Style
            </label>
            <input
              id="agent-edit-style"
              type="text"
              value={draftVoiceStyle}
              onChange={(e) => setDraftVoiceStyle(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>

          <div>
            <label htmlFor="agent-edit-personality" className="block text-xs font-medium text-slate-700 mb-1">
              Personality, Attitude &amp; Human Mannerisms
            </label>
            <textarea
              id="agent-edit-personality"
              rows={3}
              value={draftPersonality}
              onChange={(e) => setDraftPersonality(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>

          <div>
            <label htmlFor="agent-edit-strategy" className="block text-xs font-medium text-slate-700 mb-1">
              Strategic Focus &amp; Startup Ownership
            </label>
            <textarea
              id="agent-edit-strategy"
              rows={2}
              value={draftStrategy}
              onChange={(e) => setDraftStrategy(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>

          <div>
            <label htmlFor="agent-edit-custom" className="block text-xs font-medium text-slate-700 mb-1">
              Founder Standing Orders &amp; Daily Rules
            </label>
            <textarea
              id="agent-edit-custom"
              rows={2}
              value={draftCustom}
              onChange={(e) => setDraftCustom(e.target.value)}
              placeholder="Write any standing instructions this agent must always follow..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500">
              Changes immediately shape {selectedProfile.name}&rsquo;s replies, actions, and voice.
            </span>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
            >
              {savedProfileFlash ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Saved Profile
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  Save Agent Profile
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Flexible SOP, Strategy & Self-Upgrade Upload Vault */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-blue-700 shrink-0" />
              <h3 className="text-sm font-semibold text-slate-900">
                Agent SOPs, Strategy Playbooks &amp; Self-Upgrade Vault ({team.docs.length})
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload `.txt`, `.md`, `.csv`, or `.json` playbooks—or write custom SOPs &amp; learnings—so every agent follows your exact startup strategy.
            </p>
          </div>
          <div className="shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.csv,.json"
              onChange={(e) => void handleFileSelected(e)}
              className="sr-only"
              id="sop-vault-file-upload"
            />
            <label
              htmlFor="sop-vault-file-upload"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer transition-colors whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5" />
              Upload SOP / Strategy File
            </label>
          </div>
        </div>

        {/* Add / Save Uploaded SOP Form */}
        <form onSubmit={handleAddDoc} className="space-y-3 bg-slate-50/70 border border-slate-200 rounded-lg p-4">
          {docError && (
            <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-md">
              {docError}
            </p>
          )}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5">
              <label htmlFor="doc-title-input" className="block text-xs font-medium text-slate-700 mb-1">
                Playbook / SOP Title *
              </label>
              <input
                id="doc-title-input"
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="e.g. BizMeals Morning Kitchen Packaging SOP"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="doc-cat-select" className="block text-xs font-medium text-slate-700 mb-1">
                Category
              </label>
              <select
                id="doc-cat-select"
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value as InstructionCategory)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="sop">SOP / Process</option>
                <option value="strategy">Strategy</option>
                <option value="culture">Culture &amp; Tone</option>
                <option value="learning">Self-Upgrade Learning</option>
              </select>
            </div>
            <div className="md:col-span-4">
              <label htmlFor="doc-target-select" className="block text-xs font-medium text-slate-700 mb-1">
                Assign To Agent
              </label>
              <select
                id="doc-target-select"
                value={docTarget}
                onChange={(e) => setDocTarget(e.target.value as ExecutiveAgentId | 'all')}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">All Executive Agents (Company-Wide)</option>
                {team.profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.shortRole})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="doc-content-input" className="block text-xs font-medium text-slate-700 mb-1">
              Instructions, Strategy Rules or Uploaded Content *
              {docSourceFile && (
                <span className="ml-2 font-mono text-[11px] text-blue-700">
                  Loaded from {docSourceFile}
                </span>
              )}
            </label>
            <textarea
              id="doc-content-input"
              rows={3}
              value={docContent}
              onChange={(e) => setDocContent(e.target.value)}
              placeholder="Paste or upload step-by-step SOP rules, BizMeals pricing strategy, GitHub guidelines, or learnings..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Save to Agent Knowledge Vault
            </button>
          </div>
        </form>

        {/* Filter + Stored SOP List */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">
              Active &amp; Stored Playbooks ({filteredDocs.length})
            </span>
            <select
              aria-label="Filter playbooks by agent"
              value={docFilter}
              onChange={(e) => setDocFilter(e.target.value as ExecutiveAgentId | 'all')}
              className="px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white text-slate-700"
            >
              <option value="all">Show All Playbooks</option>
              {team.profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  Applied to {p.name} ({p.shortRole})
                </option>
              ))}
            </select>
          </div>

          {filteredDocs.length === 0 ? (
            <p
              key={`docs-empty-${docFilter}`}
              className="erp-view-enter text-xs text-slate-500 py-4 text-center"
            >
              No playbooks match this filter yet.
            </p>
          ) : (
            <ul
              key={buildFilterTransitionKey(
                docFilter,
                filteredDocs.map((d) => d.id)
              )}
              className="divide-y divide-slate-100 border border-slate-200 rounded-lg"
            >
              {filteredDocs.map((doc, idx) => {
                const targetLabel =
                  doc.targetAgentId === 'all'
                    ? 'All Agents'
                    : team.profiles.find((p) => p.id === doc.targetAgentId)?.name ||
                      doc.targetAgentId;
                return (
                  <li
                    key={doc.id}
                    className={`erp-list-item ${getStaggerClass(idx)} p-3.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-xs font-semibold ${
                            doc.active ? 'text-slate-900' : 'text-slate-400 line-through'
                          }`}
                        >
                          {doc.title}
                        </span>
                        <span className="text-[11px] font-medium text-blue-700">
                          {CATEGORY_LABELS[doc.category]}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          · {targetLabel}
                          {doc.sourceFileName ? ` · ${doc.sourceFileName}` : ''}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {doc.content}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleInstructionDoc(doc.id)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                          doc.active
                            ? 'text-emerald-800 border-emerald-200 bg-emerald-50 hover:bg-emerald-100'
                            : 'text-slate-600 border-slate-200 bg-white hover:bg-slate-100'
                        }`}
                      >
                        {doc.active ? 'Active' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteInstructionDoc(doc.id)}
                        aria-label={`Delete playbook ${doc.title}`}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded-md"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
