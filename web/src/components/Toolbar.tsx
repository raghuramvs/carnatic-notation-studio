import { useState } from 'react';
import {
  Save,
  Undo2,
  Redo2,
  CheckCircle2,
  AlertTriangle,
  Download,
  FileCode2,
  ClipboardCopy,
  LogOut,
  Eye,
  PenLine,
  LayoutGrid,
  Type,
  PanelLeft,
  CloudOff,
  Loader2,
  HelpCircle,
  Sun,
  Moon,
} from 'lucide-react';
import type { AuthSession } from '../services/googleAuth';
import type { ScoreAuditSummary } from '../utils/scoreMath';
import type { Theme } from '../utils/useTheme';

export type SaveStatus = 'saved' | 'dirty' | 'saving' | 'local' | 'auth-expired' | 'error';
export type ViewMode = 'freetext' | 'cells' | 'preview' | 'score-edit';

interface ToolbarProps {
  hasScore: boolean;
  projectName?: string | null;
  title: string;
  subtitle: string;
  audit: ScoreAuditSummary | null;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  saveStatus: SaveStatus;
  saveError?: string;
  onSaveDrive: () => void;
  onReconnect: () => void;
  onCopyJson: () => void;
  onDownloadJson: () => void;
  onDownloadLatex: () => void;
  theme: Theme;
  onToggleTheme: () => void;
  session: AuthSession;
  onSignOut: () => void;
}

export function Toolbar({
  hasScore,
  projectName,
  title,
  subtitle,
  audit,
  viewMode,
  onViewModeChange,
  sidebarOpen,
  onToggleSidebar,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  saveStatus,
  saveError,
  onSaveDrive,
  onReconnect,
  onCopyJson,
  onDownloadJson,
  onDownloadLatex,
  theme,
  onToggleTheme,
  session,
  onSignOut,
}: ToolbarProps) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    onCopyJson();
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <header className="no-print sticky top-0 z-20 h-[57px] bg-[#FAF5EA]/95 dark:bg-[#181613]/95 backdrop-blur border-b border-[#E4D9C2] dark:border-[#342F29] px-3.5 flex items-center gap-2.5">
      <button
        type="button"
        onClick={onToggleSidebar}
        title={sidebarOpen ? 'Hide Drive library' : 'Show Drive library'}
        className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
          sidebarOpen
            ? 'border-[#1F4B4C] dark:border-[#58B4B6] bg-[#1F4B4C]/10 dark:bg-[#58B4B6]/15 text-[#1F4B4C] dark:text-[#66C2C4]'
            : 'border-[#D8CBAE] dark:border-[#453E36] text-[#7A6A4E] dark:text-[#A39684] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6]'
        }`}
      >
        <PanelLeft size={15} />
      </button>

      <div className="min-w-0 flex-1">
        {hasScore ? (
          <>
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-sans text-base font-semibold leading-tight truncate text-[#2A2420] dark:text-[#EFEAE0]">
                {projectName || title || 'Untitled score'}
              </span>
              {projectName ? (
                <span className="hidden md:inline-block shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#F1E9D6] dark:bg-[#2C2822] text-[#5B5044] dark:text-[#C6BCAE]">
                  Project
                </span>
              ) : (
                <span className="hidden md:inline-block shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#FEF7EC] dark:bg-[#342916] text-[#8A5A17] dark:text-[#F0BE66] border border-[#ECCD9B] dark:border-[#6B5125]">
                  Unsaved draft
                </span>
              )}
            </div>
            <div className="text-[11px] text-[#8A7A5C] dark:text-[#9E9281] truncate">
              {subtitle || 'Set rāga & tāḷa'}
            </div>
          </>
        ) : (
          <div className="font-sans text-base font-semibold leading-tight truncate text-[#2A2420] dark:text-[#EFEAE0]">
            Carnatic Notation Studio
          </div>
        )}
      </div>

      {/* Audit pills */}
      {hasScore && audit && (
        <div className="hidden lg:flex items-center gap-2 text-[11px]">
          {audit.checkedCells === 0 ? (
            <span className="flex items-center gap-1 text-[#8A7A5C] dark:text-[#9E9281] bg-[#F1E9D6] dark:bg-[#2B2722] px-2 py-0.5 rounded-full">
              <HelpCircle size={12} /> No tāla pattern
            </span>
          ) : audit.badCells === 0 ? (
            <span className="flex items-center gap-1 text-[#3F6B4A] dark:text-[#7FD197] bg-[#EDF5EE] dark:bg-[#1A3123] px-2 py-0.5 rounded-full font-medium">
              <CheckCircle2 size={12} /> {audit.checkedCells}/{audit.totalCells} balanced
            </span>
          ) : (
            <span className="flex items-center gap-1 text-[#B23A3A] dark:text-[#F49B9B] bg-[#FDF2F2] dark:bg-[#3A1E1E] px-2 py-0.5 rounded-full font-medium">
              <AlertTriangle size={12} /> {audit.badCells} cells off
            </span>
          )}

          {audit.outOfRagaNotes > 0 && (
            <span
              className="flex items-center gap-1 text-[#8A5A17] dark:text-[#F0BE66] bg-[#FEF7EC] dark:bg-[#342916] border border-[#ECCD9B] dark:border-[#6B5125] px-2 py-0.5 rounded-full font-medium"
              title="Swaras outside the score's ārōhaṇa/avarōhaṇa"
            >
              <AlertTriangle size={12} /> {audit.outOfRagaNotes} outside rāga
            </span>
          )}
        </div>
      )}

      {/* Free Text / Cell Grid / Score View switcher */}
      {hasScore && (
        <div className="flex items-center rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => onViewModeChange('freetext')}
            title="Type swaras continuously and snap automatically to the tāla grid"
            className={`flex items-center gap-1 px-2 py-1 rounded-xs cursor-pointer ${
              viewMode === 'freetext'
                ? 'bg-[#1F4B4C] dark:bg-[#276466] text-white'
                : 'text-[#5B5044] dark:text-[#C6BCAE] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4]'
            }`}
          >
            <Type size={12} /> Free Text
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('cells')}
            title="Inspect and edit individual note boxes and per-note syllables"
            className={`flex items-center gap-1 px-2 py-1 rounded-xs cursor-pointer ${
              viewMode === 'cells'
                ? 'bg-[#1F4B4C] dark:bg-[#276466] text-white'
                : 'text-[#5B5044] dark:text-[#C6BCAE] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4]'
            }`}
          >
            <LayoutGrid size={12} /> Cell Grid
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('preview')}
            title="Publication-style printable score preview"
            className={`flex items-center gap-1 px-2 py-1 rounded-xs cursor-pointer ${
              viewMode === 'preview'
                ? 'bg-[#1F4B4C] dark:bg-[#276466] text-white'
                : 'text-[#5B5044] dark:text-[#C6BCAE] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4]'
            }`}
          >
            <Eye size={12} /> Score View
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('score-edit')}
            title="Edit metadata, sāhitya, and notation directly on the score sheet (Beta)"
            className={`flex items-center gap-1 px-2 py-1 rounded-xs cursor-pointer ${
              viewMode === 'score-edit'
                ? 'bg-[#1F4B4C] dark:bg-[#276466] text-white'
                : 'text-[#5B5044] dark:text-[#C6BCAE] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4]'
            }`}
          >
            <PenLine size={12} />
            <span>Score Edit</span>
            <span
              className={`text-[9px] font-semibold uppercase px-1 py-0 rounded ${
                viewMode === 'score-edit'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#A9762F]/15 text-[#A9762F] dark:text-[#F0BE66]'
              }`}
            >
              Beta
            </span>
          </button>
        </div>
      )}

      {/* Undo / Redo */}
      {hasScore && (
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Undo (Ctrl+Z)"
            className="p-1.5 rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] text-[#5B5044] dark:text-[#C6BCAE] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] disabled:opacity-35 cursor-pointer"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Redo (Ctrl+Y)"
            className="p-1.5 rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] text-[#5B5044] dark:text-[#C6BCAE] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] disabled:opacity-35 cursor-pointer"
          >
            <Redo2 size={14} />
          </button>
        </div>
      )}

      {/* Drive save status & Save button */}
      {hasScore && !session.isDevDemo && (
        <div className="flex items-center gap-1.5">
          {saveStatus === 'auth-expired' ? (
            <button
              type="button"
              onClick={onReconnect}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#B23A3A] text-white text-xs font-medium hover:bg-[#922C2C] cursor-pointer"
            >
              <CloudOff size={13} /> Reconnect Drive
            </button>
          ) : (
            <button
              type="button"
              onClick={onSaveDrive}
              disabled={saveStatus === 'saving'}
              title={saveError || 'Save to Google Drive (Ctrl+S)'}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                saveStatus === 'dirty' || saveStatus === 'local' || saveStatus === 'error'
                  ? 'bg-[#1F4B4C] dark:bg-[#276466] text-white hover:bg-[#173939] dark:hover:bg-[#31797B]'
                  : 'border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] text-[#3F6B4A] dark:text-[#7FD197] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6]'
              }`}
            >
              {saveStatus === 'saving' ? (
                <>
                  <Loader2 size={13} className="animate-spin" /> Saving…
                </>
              ) : saveStatus === 'saved' ? (
                <>
                  <CheckCircle2 size={13} /> Saved
                </>
              ) : saveStatus === 'error' ? (
                <>
                  <AlertTriangle size={13} /> Retry Save
                </>
              ) : (
                <>
                  <Save size={13} /> Save to Drive
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Exports */}
      {hasScore && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleCopy}
            title="Copy score.json to clipboard"
            className="hidden sm:flex items-center gap-1 px-2 py-1.5 text-xs rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] text-[#2A2420] dark:text-[#EFEAE0] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
          >
            <ClipboardCopy size={13} /> {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={onDownloadJson}
            title="Download score.json"
            className="flex items-center gap-1 px-2 py-1.5 text-xs rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] text-[#2A2420] dark:text-[#EFEAE0] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
          >
            <Download size={13} /> .json
          </button>
          <button
            type="button"
            onClick={onDownloadLatex}
            title="Download publication-ready LaTeX (.tex)"
            className="flex items-center gap-1 px-2 py-1.5 text-xs rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] text-[#2A2420] dark:text-[#EFEAE0] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
          >
            <FileCode2 size={13} /> .tex
          </button>
        </div>
      )}

      {/* Theme toggle + User account & sign out */}
      <div className="flex items-center gap-1.5 pl-2 border-l border-[#E4D9C2] dark:border-[#342F29]">
        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="p-1.5 rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] text-[#7A6A4E] dark:text-[#D9A24E] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] cursor-pointer"
        >
          {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
        </button>
        {session.user.picture ? (
          <img
            src={session.user.picture}
            alt={session.user.name}
            title={`${session.user.name} (${session.user.email})`}
            className="w-7 h-7 rounded-full border border-[#D8CBAE] dark:border-[#453E36]"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div
            title={`${session.user.name} (${session.user.email})`}
            className="w-7 h-7 rounded-full bg-[#1F4B4C] dark:bg-[#276466] text-white text-xs font-semibold flex items-center justify-center"
          >
            {(session.user.name || session.user.email)[0]?.toUpperCase()}
          </div>
        )}
        <button
          type="button"
          onClick={onSignOut}
          title="Sign out"
          className="p-1.5 rounded-md text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#B23A3A] dark:hover:text-[#F49B9B] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1E1E] cursor-pointer"
        >
          <LogOut size={14} />
        </button>
      </div>
    </header>
  );
}
