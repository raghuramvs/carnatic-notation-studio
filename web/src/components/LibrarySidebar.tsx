import { useState } from 'react';
import {
  FolderPlus,
  Folder,
  FolderOpen,
  RefreshCw,
  Trash2,
  Upload,
  Search,
  Pencil,
  Check,
  X,
  HardDrive,
  Sparkles,
} from 'lucide-react';
import type { DriveProject } from '../services/googleDrive';

interface LibrarySidebarProps {
  projects: DriveProject[];
  activeProjectId: string | null;
  loading: boolean;
  isDevDemo: boolean;
  folderName: string;
  onSelectProject: (project: DriveProject) => void;
  onNewProject: () => void;
  onImportJson: () => void;
  onLoadSample: () => void;
  onRefresh: () => void;
  onRenameProject: (project: DriveProject, newName: string) => Promise<void>;
  onDeleteProject: (project: DriveProject) => Promise<void>;
}

function formatDate(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export function LibrarySidebar({
  projects,
  activeProjectId,
  loading,
  isDevDemo,
  folderName,
  onSelectProject,
  onNewProject,
  onImportJson,
  onLoadSample,
  onRefresh,
  onRenameProject,
  onDeleteProject,
}: LibrarySidebarProps) {
  const [query, setQuery] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const filtered = projects.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      (p.appProperties?.title || '').toLowerCase().includes(q) ||
      (p.appProperties?.raga || '').toLowerCase().includes(q) ||
      (p.appProperties?.tala || '').toLowerCase().includes(q)
    );
  });

  async function submitRename(project: DriveProject) {
    const trimmed = renameDraft.trim();
    if (!trimmed || trimmed === project.name) {
      setRenamingId(null);
      return;
    }
    await onRenameProject(project, trimmed);
    setRenamingId(null);
  }

  return (
    <aside className="no-print w-72 shrink-0 bg-[#FBF7EC] dark:bg-[#191714] border-r border-[#E4D9C2] dark:border-[#342F29] flex flex-col h-[calc(100vh-57px)] sticky top-[57px]">
      <div className="p-3 border-b border-[#E4D9C2] dark:border-[#342F29] flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#1F4B4C] dark:text-[#66C2C4] min-w-0">
            <HardDrive size={14} className="shrink-0" />
            <span className="truncate" title={folderName}>
              {isDevDemo ? 'Local Preview' : folderName}
            </span>
          </div>
          {!isDevDemo && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              title="Refresh Drive projects"
              className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] disabled:opacity-50 cursor-pointer shrink-0"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onNewProject}
            className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#1F4B4C] dark:bg-[#276466] text-white text-xs font-medium hover:bg-[#173939] dark:hover:bg-[#31797B] cursor-pointer"
          >
            <FolderPlus size={13} /> New Project
          </button>
          <button
            type="button"
            onClick={onImportJson}
            className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#221F1B] text-[#2A2420] dark:text-[#EFEAE0] text-xs font-medium hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
          >
            <Upload size={13} /> Import JSON
          </button>
        </div>

        <div className="relative">
          <Search
            size={13}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#A09175] dark:text-[#8E8271]"
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter projects, rāga, tāḷa…"
            className="w-full pl-7 pr-2.5 py-1 text-xs rounded-md bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] border border-[#E4D9C2] dark:border-[#36312A] focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none placeholder:text-[#B8AA8F] dark:placeholder:text-[#696054]"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1">
        {isDevDemo ? (
          <div className="p-3 text-xs text-[#8A7A5C] dark:text-[#9E9281] bg-white/70 dark:bg-[#221F1B] border border-dashed border-[#D8CBAE] dark:border-[#453E36] rounded-lg">
            Running in local preview mode without Google OAuth. Use <strong>New Project</strong>,{' '}
            <strong>Import JSON</strong>, or download <code className="font-mono">score.json</code>{' '}
            / <code className="font-mono">.tex</code> from the toolbar.
          </div>
        ) : loading && projects.length === 0 ? (
          <div className="p-4 text-center text-xs text-[#8A7A5C] dark:text-[#9E9281]">
            Loading projects from Google Drive…
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-4 text-center text-xs text-[#8A7A5C] dark:text-[#9E9281] flex flex-col items-center gap-2">
            <FolderOpen size={20} className="text-[#C9BDA0] dark:text-[#696054]" />
            <span>
              {projects.length === 0
                ? 'No projects in your Drive folder yet. Create a New Project or Import JSON.'
                : 'No matching projects found.'}
            </span>
          </div>
        ) : (
          filtered.map((project) => {
            const active = project.id === activeProjectId;
            const isRenaming = renamingId === project.id;
            const subtitle = [project.appProperties?.raga, project.appProperties?.tala]
              .filter(Boolean)
              .join(' · ');

            return (
              <div
                key={project.id}
                className={`group rounded-lg px-2.5 py-2 border transition-colors ${
                  active
                    ? 'bg-white dark:bg-[#25221D] border-[#1F4B4C] dark:border-[#58B4B6] shadow-xs'
                    : 'bg-transparent border-transparent hover:bg-white/70 dark:hover:bg-[#221F1B] hover:border-[#E4D9C2] dark:hover:border-[#342F29]'
                }`}
              >
                {isRenaming ? (
                  <div className="flex items-center gap-1">
                    <input
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') submitRename(project);
                        if (e.key === 'Escape') setRenamingId(null);
                      }}
                      autoFocus
                      className="flex-1 min-w-0 text-xs px-1.5 py-0.5 bg-white dark:bg-[#1A1815] text-[#2A2420] dark:text-[#EFEAE0] border border-[#1F4B4C] dark:border-[#58B4B6] rounded outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => submitRename(project)}
                      className="p-1 text-[#3F6B4A] dark:text-[#7FD197] hover:bg-[#EDF5EE] dark:hover:bg-[#1A3123] rounded cursor-pointer"
                      title="Save project name"
                    >
                      <Check size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingId(null)}
                      className="p-1 text-[#8A7A5C] dark:text-[#9E9281] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] rounded cursor-pointer"
                      title="Cancel"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => onSelectProject(project)}
                      className="flex-1 min-w-0 text-left cursor-pointer flex items-start gap-2"
                    >
                      {active ? (
                        <FolderOpen size={15} className="text-[#1F4B4C] dark:text-[#66C2C4] shrink-0 mt-0.5" />
                      ) : (
                        <Folder size={15} className="text-[#A9762F] dark:text-[#D9A24E] shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="font-serif text-sm font-semibold text-[#2A2420] dark:text-[#EFEAE0] truncate">
                          {project.name}
                        </div>
                        {subtitle && (
                          <div className="text-[11px] text-[#7A6A4E] dark:text-[#A39684] truncate">{subtitle}</div>
                        )}
                        {project.modifiedTime && (
                          <div className="text-[10px] text-[#A09175] dark:text-[#8E8271] mt-0.5">
                            Updated {formatDate(project.modifiedTime)}
                          </div>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(project.id);
                          setRenameDraft(project.name);
                        }}
                        title="Rename project folder"
                        className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] hover:bg-[#F1E9D6] dark:hover:bg-[#2B2722] cursor-pointer"
                      >
                        <Pencil size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProject(project)}
                        title="Move project folder to Drive trash"
                        className="p-1 rounded text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#B23A3A] dark:hover:text-[#F49B9B] hover:bg-[#FDF2F2] dark:hover:bg-[#3A1E1E] cursor-pointer"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="p-2.5 border-t border-[#E4D9C2] dark:border-[#342F29] flex items-center justify-between">
        <button
          type="button"
          onClick={onLoadSample}
          className="text-[11px] text-[#7A6A4E] dark:text-[#A39684] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] flex items-center gap-1 cursor-pointer"
        >
          <Sparkles size={12} /> Load sample (Sadāśiva ninnē)
        </button>
      </div>
    </aside>
  );
}
