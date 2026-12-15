import React from 'react';
import { AlertTriangle } from 'lucide-react';

export interface WorkspaceConfirmRequest {
  title: string;
  description: string;
  items?: string[];
  actionLabel: string;
  tone?: 'primary' | 'danger';
  onConfirm: () => Promise<void>;
}

interface WorkspaceConfirmDialogProps {
  request: WorkspaceConfirmRequest | null;
  busy?: boolean;
  onClose: () => void;
}

export function WorkspaceConfirmDialog({
  request,
  busy = false,
  onClose,
}: WorkspaceConfirmDialogProps) {
  if (!request) return null;

  const isDanger = request.tone === 'danger';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-confirm-title"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div className="erp-card-enter max-w-lg w-full bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex items-start gap-3">
          {isDanger && (
            <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <div className="space-y-1.5 min-w-0">
            <h3 id="workspace-confirm-title" className="text-base font-bold text-slate-900">
              {request.title}
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">{request.description}</p>
          </div>
        </div>

        {request.items && request.items.length > 0 && (
          <ul className="border border-slate-200 rounded-md divide-y divide-slate-100 text-xs text-slate-700 bg-slate-50/70 max-h-48 overflow-y-auto">
            {request.items.map((item, idx) => (
              <li key={idx} className="px-3 py-2">
                {item}
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              const run = request.onConfirm;
              onClose();
              await run();
            }}
            className={`px-4 py-2 text-xs font-semibold text-white rounded-lg transition-colors disabled:opacity-50 ${
              isDanger ? 'bg-red-700 hover:bg-red-800' : 'bg-blue-700 hover:bg-blue-800'
            }`}
          >
            {request.actionLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
