import { useEffect, useState } from 'react';
import { X, FolderPlus, AlertCircle } from 'lucide-react';

interface SaveAsProjectModalProps {
  open: boolean;
  defaultName: string;
  rootFolderName: string;
  onClose: () => void;
  onConfirm: (projectName: string) => Promise<void>;
}

export function SaveAsProjectModal({
  open,
  defaultName,
  rootFolderName,
  onClose,
  onConfirm,
}: SaveAsProjectModalProps) {
  const [projectName, setProjectName] = useState(defaultName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setProjectName(defaultName);
      setError('');
    }
  }, [open, defaultName]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = projectName.trim();
    if (!clean) {
      setError('Please enter a project name.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onConfirm(clean);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#1E1C19] border border-[#E4D9C2] dark:border-[#342F29] rounded-xl shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#FBF7EC] dark:bg-[#191714] border-b border-[#E4D9C2] dark:border-[#342F29]">
          <div className="flex items-center gap-2 font-serif text-lg font-semibold text-[#1F4B4C] dark:text-[#66C2C4]">
            <FolderPlus size={18} /> Save as New Project
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#2A2420] dark:hover:text-[#EFEAE0] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-3.5">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">
              Project Name <span className="text-[#B23A3A] dark:text-[#F49B9B]">*</span>
            </span>
            <input
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g. Sadāśiva Ninnē"
              required
              autoFocus
              className="px-3 py-2 text-sm font-serif bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] border border-[#D8CBAE] dark:border-[#453E36] rounded-md focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none"
            />
            <span className="text-[10px] text-[#8A7A5C] dark:text-[#9E9281] font-mono truncate">
              Drive path: {rootFolderName}/{projectName.trim() || '<Project Name>'}/score.json
            </span>
          </label>

          {error && (
            <div className="flex items-start gap-2 text-xs text-[#8E2A2A] dark:text-[#F49B9B] bg-[#FDF2F2] dark:bg-[#3A1E1E] border border-[#F2C6C6] dark:border-[#7C3A3A] rounded-md p-2.5">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F1E9D6] dark:border-[#2E2A24]">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs rounded-md border border-[#D8CBAE] dark:border-[#453E36] text-[#5B5044] dark:text-[#C6BCAE] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !projectName.trim()}
              className="px-4 py-1.5 text-xs font-medium rounded-md bg-[#1F4B4C] dark:bg-[#276466] text-white hover:bg-[#173939] dark:hover:bg-[#31797B] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving…' : 'Create & Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
