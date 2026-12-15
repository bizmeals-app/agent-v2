import { useEffect } from 'react';
import { Bot, Columns2, PanelLeft, PanelRight, X } from 'lucide-react';
import { AdminModule } from '../types';
import { getAgentById } from '../utils/aiExecutiveTeam';
import { resolveSpeakingAgentId } from '../utils/speakingAgent';
import { AiProjectManagerPanel, SharedAiAgentController } from './AiProjectManagerPanel';
import { AudioWaveIndicator } from './AudioWaveIndicator';

export type SplitPaneSide = 'left' | 'right';
export type SplitPaneWidth = 'compact' | 'balanced' | 'wide';

interface AiAgentDrawerProps {
  agent: SharedAiAgentController;
  activeModule: AdminModule;
  activeModuleLabel: string;
  dockSide: SplitPaneSide;
  paneWidth: SplitPaneWidth;
  onToggleSide: () => void;
  onChangeWidth: (width: SplitPaneWidth) => void;
  onClose: () => void;
  onNavigateModule: (module: AdminModule, focusProjectId?: string) => void;
  onQuickWhatsApp: (memberId: string) => void;
  onOpenClientReport: (projectId: string) => void;
  onOpenPlaybooks?: () => void;
}

const WIDTH_CLASS_MAP: Record<SplitPaneWidth, string> = {
  compact: 'lg:w-[370px]',
  balanced: 'lg:w-[440px]',
  wide: 'lg:w-[540px]',
};

export function AiAgentDrawer({
  agent,
  activeModule,
  activeModuleLabel,
  dockSide,
  paneWidth,
  onToggleSide,
  onChangeWidth,
  onClose,
  onNavigateModule,
  onQuickWhatsApp,
  onOpenClientReport,
  onOpenPlaybooks,
}: AiAgentDrawerProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const widthClass = WIDTH_CLASS_MAP[paneWidth];
  const borderClass = dockSide === 'right' ? 'lg:border-l' : 'lg:border-r';
  const activeAgent = getAgentById(
    agent.executiveTeam.profiles,
    agent.executiveTeam.activeAgentId
  );
  const speakingAgentId = resolveSpeakingAgentId(
    agent.speakingMessageId,
    agent.messages,
    activeAgent.id
  );
  const speakingAgent = speakingAgentId
    ? agent.executiveTeam.profiles.find((p) => p.id === speakingAgentId) || activeAgent
    : null;

  return (
    <>
      {/* Mobile / Tablet Slide-Over Backdrop (< lg) */}
      <div
        className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Side-by-Side Docked Split Pane on Desktop (lg+), Slide-Over Sheet on Mobile */}
      <aside
        aria-label="AI Project Manager Split Workspace"
        className={`fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white flex flex-col overflow-hidden border-l border-slate-200 lg:static lg:z-20 lg:max-w-none lg:h-screen lg:sticky lg:top-0 lg:shrink-0 lg:border-l-0 ${borderClass} ${widthClass}`}
      >
        <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 bg-white">
          <div className="flex items-center gap-2 min-w-0">
            <Bot className="w-4 h-4 text-blue-700 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-xs font-bold text-slate-900 truncate">
                  {activeAgent.name} · {activeAgent.shortRole}
                </h2>
                {speakingAgent && (
                  <AudioWaveIndicator
                    size="sm"
                    label={`${speakingAgent.name} is speaking`}
                  />
                )}
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                Split View · Synced with {activeModuleLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {/* Desktop Side Swap: AI on Left vs AI on Right */}
            <button
              type="button"
              onClick={onToggleSide}
              title={dockSide === 'right' ? 'Move AI pane to left side' : 'Move AI pane to right side'}
              aria-label={dockSide === 'right' ? 'Move AI pane to left side' : 'Move AI pane to right side'}
              className="hidden lg:inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
            >
              {dockSide === 'right' ? (
                <>
                  <PanelLeft className="w-3.5 h-3.5" />
                  Left
                </>
              ) : (
                <>
                  <PanelRight className="w-3.5 h-3.5" />
                  Right
                </>
              )}
            </button>

            {/* Desktop Split Width Cycle */}
            <button
              type="button"
              onClick={() =>
                onChangeWidth(
                  paneWidth === 'compact'
                    ? 'balanced'
                    : paneWidth === 'balanced'
                      ? 'wide'
                      : 'compact'
                )
              }
              title="Adjust AI split pane width"
              aria-label="Adjust AI split pane width"
              className="hidden lg:inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
            >
              <Columns2 className="w-3.5 h-3.5" />
              {paneWidth === 'compact' ? 'S' : paneWidth === 'balanced' ? 'M' : 'L'}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Split Workspace"
              className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0">
          <AiProjectManagerPanel
            agent={agent}
            compact
            activeModule={activeModule}
            onNavigateModule={(mod, focusProjectId) => {
              // Keep AI split view open on desktop so the user can freely manage any workplace side-by-side!
              onNavigateModule(mod, focusProjectId);
            }}
            onQuickWhatsApp={(memberId) => {
              onQuickWhatsApp(memberId);
            }}
            onOpenClientReport={(pid) => {
              onOpenClientReport(pid);
            }}
            onOpenPlaybooks={onOpenPlaybooks}
          />
        </div>
      </aside>
    </>
  );
}
