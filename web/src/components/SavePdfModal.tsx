import { useEffect, useState } from 'react';
import {
  X,
  UploadCloud,
  FileText,
  AlertTriangle,
  AlertCircle,
  Loader2,
  Check,
} from 'lucide-react';
import type { DrivePdfFile } from '../services/googleDrive';

interface SavePdfModalProps {
  open: boolean;
  defaultFilename: string;
  fallbackFolderPath: string;
  onClose: () => void;
  onLoadExistingPdfs: () => Promise<{ files: DrivePdfFile[]; folderPath: string }>;
  onConfirmSave: (filename: string, existingFileId?: string) => Promise<void>;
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

function normalizePdfName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return trimmed.toLowerCase().endsWith('.pdf') ? trimmed : `${trimmed}.pdf`;
}

export function SavePdfModal({
  open,
  defaultFilename,
  fallbackFolderPath,
  onClose,
  onLoadExistingPdfs,
  onConfirmSave,
}: SavePdfModalProps) {
  const [filename, setFilename] = useState(defaultFilename);
  const [folderPath, setFolderPath] = useState(fallbackFolderPath);
  const [existingFiles, setExistingFiles] = useState<DrivePdfFile[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setFilename(defaultFilename);
    setFolderPath(fallbackFolderPath);
    setError('');
    setSaving(false);

    let cancelled = false;
    setLoadingFiles(true);
    onLoadExistingPdfs()
      .then((res) => {
        if (cancelled) return;
        setExistingFiles(res.files);
        setFolderPath(res.folderPath);
      })
      .catch((err) => {
        if (cancelled) return;
        setExistingFiles([]);
        setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoadingFiles(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, defaultFilename, fallbackFolderPath, onLoadExistingPdfs]);

  if (!open) return null;

  const normalized = normalizePdfName(filename);
  const matchingExisting = existingFiles.find(
    (f) => f.name.toLowerCase() === normalized.toLowerCase(),
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!normalized) {
      setError('Please enter a file name.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onConfirmSave(normalized, matchingExisting?.id);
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
          <div className="flex items-center gap-2 font-sans text-base font-semibold text-[#1F4B4C] dark:text-[#66C2C4]">
            <UploadCloud size={18} /> Save PDF to Google Drive
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#2A2420] dark:hover:text-[#EFEAE0] cursor-pointer disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] uppercase tracking-wider text-[#8A7A5C] dark:text-[#9E9281]">
              PDF File Name
            </span>
            <input
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              placeholder="e.g. vatapi-ganapatim.pdf"
              required
              autoFocus
              disabled={saving}
              className="px-3 py-2 text-sm font-sans bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] border border-[#D8CBAE] dark:border-[#453E36] rounded-md focus:border-[#1F4B4C] dark:focus:border-[#58B4B6] outline-none"
            />
            <span className="text-[10px] text-[#8A7A5C] dark:text-[#9E9281] font-mono truncate">
              Drive path: {folderPath}/{normalized || '<filename>.pdf'}
            </span>
          </label>

          {/* Existing PDFs in the project folder */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-[#8A7A5C] dark:text-[#9E9281]">
                Existing PDFs in this folder
              </span>
              {loadingFiles && (
                <span className="flex items-center gap-1 text-[10px] text-[#8A7A5C] dark:text-[#9E9281]">
                  <Loader2 size={11} className="animate-spin" /> Loading…
                </span>
              )}
            </div>

            {!loadingFiles && existingFiles.length === 0 ? (
              <div className="text-[11px] text-[#8A7A5C] dark:text-[#9E9281] bg-[#FAF5EA] dark:bg-[#25221D] border border-dashed border-[#E4D9C2] dark:border-[#36312A] rounded-md px-3 py-2">
                No PDF files in this folder yet.
              </div>
            ) : (
              <div className="max-h-40 overflow-y-auto flex flex-col gap-1 border border-[#E4D9C2] dark:border-[#342F29] rounded-md p-1.5 bg-[#FAF5EA]/60 dark:bg-[#191714]">
                {existingFiles.map((file) => {
                  const selected = matchingExisting?.id === file.id;
                  return (
                    <button
                      key={file.id}
                      type="button"
                      disabled={saving}
                      onClick={() => setFilename(file.name)}
                      title="Click to overwrite this existing PDF"
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-left text-xs transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#A9762F]/15 dark:bg-[#D9A24E]/20 text-[#7A5016] dark:text-[#F0BE66] font-medium'
                          : 'text-[#2A2420] dark:text-[#EFEAE0] hover:bg-white dark:hover:bg-[#25221D]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <FileText size={13} className="shrink-0 opacity-75" />
                        <span className="truncate">{file.name}</span>
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0 text-[10px] opacity-75">
                        {file.modifiedTime && <span>{formatDate(file.modifiedTime)}</span>}
                        {selected && <Check size={12} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {matchingExisting && (
            <div className="flex items-start gap-2 text-xs text-[#8A5A17] dark:text-[#F0BE66] bg-[#FEF7EC] dark:bg-[#342916] border border-[#ECCD9B] dark:border-[#6B5125] rounded-md p-2.5">
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <span>
                <code className="font-mono font-semibold">{matchingExisting.name}</code> already
                exists in this folder — saving will overwrite it in place.
              </span>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 text-xs text-[#8E2A2A] dark:text-[#F49B9B] bg-[#FDF2F2] dark:bg-[#3A1E1E] border border-[#F2C6C6] dark:border-[#7C3A3A] rounded-md p-2.5">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F1E9D6] dark:border-[#2E2A24]">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs rounded-md border border-[#D8CBAE] dark:border-[#453E36] text-[#5B5044] dark:text-[#C6BCAE] hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] cursor-pointer disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !normalized}
              className={`flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-md text-white disabled:opacity-50 cursor-pointer ${
                matchingExisting
                  ? 'bg-[#A9762F] hover:bg-[#8E6224]'
                  : 'bg-[#1F4B4C] dark:bg-[#276466] hover:bg-[#173939] dark:hover:bg-[#31797B]'
              }`}
            >
              {saving ? (
                <>
                  <Loader2 size={13} className="animate-spin" /> Generating &amp; Saving…
                </>
              ) : matchingExisting ? (
                <>
                  <UploadCloud size={13} /> Overwrite PDF in Drive
                </>
              ) : (
                <>
                  <UploadCloud size={13} /> Save PDF to Drive
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
