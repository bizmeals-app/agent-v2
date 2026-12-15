import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  FileText,
  FolderKanban,
  MessageSquare,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { AdminModule, WorkspaceState } from '../types';
import { GlobalSearchResult, searchWorkspaceItems } from '../utils/erpLogic';

interface CommandPaletteModalProps {
  workspace: WorkspaceState;
  onClose: () => void;
  onNavigateModule: (module: AdminModule) => void;
  onSwitchEmployeePortal: () => void;
  onOpenClientReport: () => void;
}

export function CommandPaletteModal({
  workspace,
  onClose,
  onNavigateModule,
  onSwitchEmployeePortal,
  onOpenClientReport,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const results = searchWorkspaceItems(workspace, query);

  const handleSelectResult = (item: GlobalSearchResult) => {
    onNavigateModule(item.targetModule);
    onClose();
  };

  const quickActions = [
    {
      id: 'qa_assign',
      label: 'Assign New Client Work & Follow Up',
      meta: 'Work & Follow-Up Hub',
      icon: MessageSquare,
      action: () => {
        onNavigateModule('daily_work');
        onClose();
      },
    },
    {
      id: 'qa_report',
      label: 'Open Client Delivery & Completion Report',
      meta: 'Share via WhatsApp / PDF',
      icon: FileText,
      action: () => {
        onOpenClientReport();
        onClose();
      },
    },
    {
      id: 'qa_emp',
      label: 'Switch to Employee & Freelancer Portal',
      meta: 'Guidance & Finish Proof Submission',
      icon: Users,
      action: () => {
        onSwitchEmployeePortal();
        onClose();
      },
    },
    {
      id: 'qa_settings',
      label: 'Customize Workspace, Currency & Templates',
      meta: 'Focused Mode / Branding',
      icon: Settings,
      action: () => {
        onNavigateModule('settings');
        onClose();
      },
    },
  ];

  const getIcon = (type: GlobalSearchResult['type']) => {
    if (type === 'project') return FolderKanban;
    if (type === 'task') return MessageSquare;
    if (type === 'client') return Briefcase;
    return Users;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global workspace search and quick commands"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-start justify-center p-4 pt-16 sm:pt-24"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-lg max-w-xl w-full overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-3">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <label htmlFor="global-search-input" className="sr-only">
            Search projects, tasks, clients, or team members
          </label>
          <input
            id="global-search-input"
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects, tasks, clients, employees, or pick a quick action..."
            className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick search"
            className="p-1 text-slate-400 hover:text-slate-800 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {query.trim() === '' ? (
            <div className="space-y-1">
              <p className="px-3 py-1.5 text-[11px] font-semibold text-slate-500">
                Quick Actions
              </p>
              {quickActions.map((qa) => {
                const Icon = qa.icon;
                return (
                  <button
                    key={qa.id}
                    type="button"
                    onClick={qa.action}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left rounded-md hover:bg-slate-100 transition-colors"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 text-blue-700 shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-slate-900 truncate">
                          {qa.label}
                        </span>
                        <span className="block text-xs text-slate-500 truncate">{qa.meta}</span>
                      </span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          ) : results.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No projects, tasks, clients, or team members match &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <div className="space-y-1">
              <p className="px-3 py-1.5 text-[11px] font-semibold text-slate-500">
                Matches ({results.length})
              </p>
              {results.map((item) => {
                const Icon = getIcon(item.type);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectResult(item)}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left rounded-md hover:bg-slate-100 transition-colors"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 text-slate-600 shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-slate-900 truncate">
                          {item.title}
                        </span>
                        <span className="block text-xs text-slate-500 truncate">
                          {item.subtitle}
                        </span>
                      </span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-100 bg-slate-50 text-[11px] text-slate-500 flex items-center justify-between">
          <span>Tip: Press Ctrl+K (or ⌘K) anywhere to search or jump</span>
          <span>ESC to close</span>
        </div>
      </div>
    </div>
  );
}
