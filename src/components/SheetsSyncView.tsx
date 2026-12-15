import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { LinkedInClientItem, WorkspaceState } from '../types';
import {
  matrixToCsv,
  parseClientsFromMatrix,
  serializeDatasetToMatrix,
  SheetDatasetKey,
} from '../utils/erpLogic';
import { getStaggerClass } from '../utils/motionHelpers';
import {
  createErpSpreadsheet,
  fetchSpreadsheetMeta,
  readRangeFromSheet,
  SpreadsheetMeta,
  writeRangeToSheet,
} from '../services/sheetsApi';
import { GoogleSignInButton } from './GoogleSignInButton';

interface SheetsSyncViewProps {
  workspace: WorkspaceState;
  ownerId: string;
  accessToken: string | null;
  onConnectGoogle: () => Promise<void>;
  onImportClients: (clients: LinkedInClientItem[]) => Promise<void>;
}

const DATASET_LABELS: Record<SheetDatasetKey, string> = {
  projects: 'Projects & SOPs',
  tasks: 'Daily Tasks & Freelancers',
  clients: 'LinkedIn Clients CRM',
  team: 'HR Team Roster',
};

export function SheetsSyncView({
  workspace,
  ownerId,
  accessToken,
  onConnectGoogle,
  onImportClients,
}: SheetsSyncViewProps) {
  const [selectedDataset, setSelectedDataset] = useState<SheetDatasetKey>('projects');
  const [spreadsheetInput, setSpreadsheetInput] = useState('');
  const [sheetMeta, setSheetMeta] = useState<SpreadsheetMeta | null>(null);
  const [selectedTab, setSelectedTab] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [busy, setBusy] = useState(false);

  // Explicit confirmation dialog state (MANDATORY before mutating user Sheets data)
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    actionLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const previewMatrix = serializeDatasetToMatrix(selectedDataset, workspace);

  const handleDownloadCsv = () => {
    const csv = matrixToCsv(previewMatrix);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `opspulse-${selectedDataset}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage(`Exported ${previewMatrix.length - 1} rows to CSV.`);
    setErrorMessage('');
  };

  const handleInspectSheet = async () => {
    if (!accessToken) {
      setErrorMessage('Sign in with Google first to inspect your Google Sheets.');
      return;
    }
    if (!spreadsheetInput.trim()) {
      setErrorMessage('Paste a Google Spreadsheet URL or ID.');
      return;
    }
    setBusy(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const meta = await fetchSpreadsheetMeta(accessToken, spreadsheetInput);
      setSheetMeta(meta);
      setSelectedTab(meta.sheetTitles[0] || '');
      setStatusMessage(
        `Connected to "${meta.title}" (${meta.sheetTitles.length} tab${
          meta.sheetTitles.length === 1 ? '' : 's'
        } detected).`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load spreadsheet metadata.');
    } finally {
      setBusy(false);
    }
  };

  const requestCreateWorkbook = () => {
    if (!accessToken) {
      setErrorMessage('Sign in with Google first to create a live Google Sheet.');
      return;
    }
    const title = `OpsPulse ERP Master — ${new Date().toISOString().slice(0, 10)}`;
    setPendingConfirm({
      title: 'Create New Multi-Tab Google Sheet?',
      description: `This will create a new Google Spreadsheet named "${title}" in your Google account with 4 tabs (Projects, Daily Tasks, LinkedIn Clients, Team Roster) populated with your current ERP records.`,
      actionLabel: 'Create & Populate Sheet',
      onConfirm: async () => {
        setBusy(true);
        setErrorMessage('');
        try {
          const created = await createErpSpreadsheet(accessToken, title, [
            { name: 'Projects', values: serializeDatasetToMatrix('projects', workspace) },
            { name: 'Daily Tasks', values: serializeDatasetToMatrix('tasks', workspace) },
            { name: 'LinkedIn Clients', values: serializeDatasetToMatrix('clients', workspace) },
            { name: 'Team Roster', values: serializeDatasetToMatrix('team', workspace) },
          ]);
          setSheetMeta(created);
          setSpreadsheetInput(created.spreadsheetId);
          setSelectedTab(created.sheetTitles[0] || 'Projects');
          setStatusMessage(`Created "${created.title}" and synced all 4 ERP tabs.`);
        } catch (err) {
          setErrorMessage(err instanceof Error ? err.message : 'Failed to create spreadsheet.');
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const requestPushToSheet = () => {
    if (!accessToken || !sheetMeta || !selectedTab) {
      setErrorMessage('Connect a Google Spreadsheet and choose a destination tab first.');
      return;
    }
    const rowCount = previewMatrix.length - 1;
    setPendingConfirm({
      title: `Overwrite "${selectedTab}" in "${sheetMeta.title}"?`,
      description: `This will write ${rowCount} ${DATASET_LABELS[selectedDataset]} row(s) starting at cell A1 in tab "${selectedTab}". Existing cells in that range will be replaced.`,
      actionLabel: 'Confirm Sync to Sheet',
      onConfirm: async () => {
        setBusy(true);
        setErrorMessage('');
        try {
          const result = await writeRangeToSheet(
            accessToken,
            sheetMeta.spreadsheetId,
            selectedTab,
            previewMatrix
          );
          setStatusMessage(
            `Synced ${rowCount} rows (${result.updatedCells} cells updated) into "${sheetMeta.title}" → "${selectedTab}".`
          );
        } catch (err) {
          setErrorMessage(err instanceof Error ? err.message : 'Failed to push data to Google Sheets.');
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handlePullClientsFromSheet = async () => {
    if (!accessToken || !sheetMeta || !selectedTab) {
      setErrorMessage('Connect a Google Spreadsheet and select the tab containing client rows first.');
      return;
    }
    setBusy(true);
    setErrorMessage('');
    try {
      const rows = await readRangeFromSheet(accessToken, sheetMeta.spreadsheetId, selectedTab);
      const parsed = parseClientsFromMatrix(rows, ownerId);
      if (parsed.length === 0) {
        setErrorMessage(
          `No valid LinkedIn Client rows found in "${selectedTab}". Ensure columns match: ID, Contact Name, Company, LinkedIn URL, WhatsApp, Email, Stage, Monthly Value, Next Follow-Up.`
        );
      } else {
        await onImportClients(parsed);
        setStatusMessage(`Imported ${parsed.length} client record(s) from "${selectedTab}".`);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to read from Google Sheets.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Connection & Workbook Setup */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Google Sheets Live Integration
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Push projects, freelancer daily tasks, LinkedIn clients, or HR rosters to Google Sheets anytime—or pull client rows back into OpsPulse ERP.
            </p>
          </div>
          {!accessToken ? (
            <GoogleSignInButton
              onClick={() => void onConnectGoogle()}
              label="Sign in with Google for Sheets"
            />
          ) : (
            <button
              type="button"
              onClick={requestCreateWorkbook}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Create All-in-One ERP Sheet
            </button>
          )}
        </div>

        {statusMessage && (
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 rounded-lg">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div role="alert" className="flex items-center gap-2 text-xs font-medium text-red-800 bg-red-50 border border-red-200 px-3.5 py-2.5 rounded-lg">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Connect Existing Spreadsheet by URL / ID */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-6">
            <label htmlFor="sheet-url-input" className="block text-xs font-medium text-slate-700 mb-1">
              Existing Google Spreadsheet URL or ID
            </label>
            <input
              id="sheet-url-input"
              type="text"
              value={spreadsheetInput}
              onChange={(e) => setSpreadsheetInput(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/... or Sheet ID"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="sheet-tab-select" className="block text-xs font-medium text-slate-700 mb-1">
              Target Sheet Tab
            </label>
            <select
              id="sheet-tab-select"
              value={selectedTab}
              onChange={(e) => setSelectedTab(e.target.value)}
              disabled={!sheetMeta}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
            >
              {!sheetMeta ? (
                <option value="">Load sheet first...</option>
              ) : (
                sheetMeta.sheetTitles.map((tab) => (
                  <option key={tab} value={tab}>
                    {tab}
                  </option>
                ))
              )}
            </select>
          </div>
          <div className="md:col-span-3 flex gap-2">
            <button
              type="button"
              onClick={handleInspectSheet}
              disabled={busy}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Load Tabs
            </button>
            {sheetMeta?.spreadsheetUrl && (
              <a
                href={sheetMeta.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open connected spreadsheet in Google Sheets"
                className="inline-flex items-center justify-center px-3 py-2 text-xs font-medium text-blue-700 border border-slate-300 hover:bg-slate-50 rounded-lg"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </div>
        </div>
      </section>

      {/* Dataset Preview & Sync Controls */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start overflow-x-auto max-w-full">
            {(Object.keys(DATASET_LABELS) as SheetDatasetKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedDataset(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedDataset === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {DATASET_LABELS[key]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={requestPushToSheet}
              disabled={busy || !accessToken || !sheetMeta}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-45"
            >
              <Upload className="w-3.5 h-3.5" />
              Push to Google Sheet
            </button>
            <button
              type="button"
              onClick={handlePullClientsFromSheet}
              disabled={busy || !accessToken || !sheetMeta}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap disabled:opacity-45"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Pull Clients from Tab
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        <div key={selectedDataset} className="erp-panel-enter overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                {previewMatrix[0]?.map((col) => (
                  <th key={col} className="py-2.5 px-4 whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {previewMatrix.slice(1).map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className={`erp-list-item ${getStaggerClass(rIdx)} hover:bg-slate-50/80`}
                >
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`py-2.5 px-4 whitespace-nowrap max-w-xs truncate ${
                        cIdx === 0 ? 'font-mono text-slate-500' : ''
                      }`}
                    >
                      {cell || '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Mandatory Explicit Confirmation Dialog before any Google Sheets write/mutation */}
      {pendingConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sheets-confirm-title"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h3 id="sheets-confirm-title" className="text-base font-bold text-slate-900">
              {pendingConfirm.title}
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              {pendingConfirm.description}
            </p>
            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const fn = pendingConfirm.onConfirm;
                  setPendingConfirm(null);
                  await fn();
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
              >
                {pendingConfirm.actionLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
