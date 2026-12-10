import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Info,
  Music2,
  FolderPlus,
  Upload,
  Folder,
} from 'lucide-react';
import {
  isHeadingBlock,
  isSangatiBlock,
  isTextBlock,
  type CarnaticScore,
  type HeadingLevel,
  type ScoreBlock,
} from './types/score';
import {
  auditScore,
  deepClone,
  getExpectedPattern,
  getPatternArray,
  parseAllowedSwaras,
  scaffoldBlock,
  scaffoldHeading,
  scaffoldTextBlock,
  slugifyFilename,
} from './utils/scoreMath';
import { computeTalaLayout } from './utils/talaLayout';
import { formatNotationSectionAsText } from './utils/sectionText';
import {
  clearCopiedBlocks,
  copyRichBlocks,
  useNotationClipboard,
} from './utils/notationClipboard';
import {
  getHeadingSubtreeRange,
  getVisibleBlockIndices,
  shiftCollapsedOnInsert,
  shiftCollapsedOnMove,
  shiftCollapsedOnRemove,
} from './utils/sectionHierarchy';
import { renderScoreToLatex } from './utils/latexExport';
import { useHistory } from './utils/useHistory';
import { useTheme } from './utils/useTheme';
import { formatSahityaForScript, type SahityaScript } from './utils/transliteration';
import {
  loadStoredSession,
  signInWithGoogle,
  signOutGoogle,
  type AuthSession,
} from './services/googleAuth';
import {
  createProject,
  DriveAuthError,
  ensureRootFolder,
  getDefaultDriveFolderName,
  listProjectPdfs,
  listProjects,
  openProject,
  renameProject,
  savePdfToDrive,
  saveProjectScore,
  trashProject,
  type DriveProject,
} from './services/googleDrive';
import { AuthGate } from './components/AuthGate';
import { LibrarySidebar } from './components/LibrarySidebar';
import { Toolbar, type SaveStatus, type ScoreSubMode, type ViewMode } from './components/Toolbar';
import { DiacriticBar } from './components/DiacriticBar';
import { MetadataPanel } from './components/MetadataPanel';
import { BlockCard } from './components/BlockCard';
import { FreeTextBlockCard } from './components/FreeTextBlockCard';
import { HeadingBlockCard } from './components/HeadingBlockCard';
import { TextBlockCard } from './components/TextBlockCard';
import { BlockInsertDivider } from './components/BlockInsertDivider';
import { FullScoreView } from './components/FullScoreView';
import { ScoreEditView } from './components/ScoreEditView';
import { NewScoreModal } from './components/NewScoreModal';
import { ImportJsonModal } from './components/ImportJsonModal';
import { SaveAsProjectModal } from './components/SaveAsProjectModal';

function downloadText(filename: string, text: string, mime = 'application/json') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function nextSangatiNumber(blocks: ScoreBlock[], afterIndex?: number): string {
  const slice = afterIndex !== undefined ? blocks.slice(0, afterIndex + 1) : blocks;
  for (let i = slice.length - 1; i >= 0; i--) {
    const b = slice[i];
    if (isHeadingBlock(b)) {
      // Starting fresh right after a section heading -> restart numbering at 1
      return '1';
    }
    if (isTextBlock(b)) continue;
    const num = b.number;
    if (num && /^\d+$/.test(num.trim())) {
      return String(Number(num.trim()) + 1);
    }
  }
  const sangatiCount = slice.filter(isSangatiBlock).length;
  return String(sangatiCount + 1);
}

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const [session, setSession] = useState<AuthSession | null>(() => loadStoredSession());

  const {
    value: score,
    set: setScore,
    reset: resetScore,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useHistory<CarnaticScore | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>('score');
  const [scoreMode, setScoreMode] = useState<ScoreSubMode>('edit');
  const [sahityaScript, setSahityaScript] = useState<SahityaScript>('iso');
  const [collapsedHeadings, setCollapsedHeadings] = useState<Set<number>>(() => new Set());
  const [selectedBlockIdx, setSelectedBlockIdx] = useState<number | null>(null);
  const { copiedBlocks } = useNotationClipboard();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [saveAsModalOpen, setSaveAsModalOpen] = useState(false);

  // Google Drive Project state
  const rootFolderName = getDefaultDriveFolderName();
  const [projects, setProjects] = useState<DriveProject[]>([]);
  const [activeProject, setActiveProject] = useState<DriveProject | null>(null);
  const [localProjectName, setLocalProjectName] = useState<string | null>(null);
  const [loadingDrive, setLoadingDrive] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('local');
  const [saveError, setSaveError] = useState('');
  const [bannerMessage, setBannerMessage] = useState('');
  const [infoNotice, setInfoNotice] = useState('');

  const lastSavedSnapshotRef = useRef<string>('');

  const audit = useMemo(() => (score ? auditScore(score) : null), [score]);
  const allowedSwaras = useMemo(
    () => (score ? parseAllowedSwaras(score.arohana, score.avarohana) : null),
    [score],
  );
  const patternArray = useMemo(() => (score ? getPatternArray(score) : []), [score]);
  const activeLayout = useMemo(
    () => computeTalaLayout(patternArray, score?.cycles_per_line),
    [patternArray, score?.cycles_per_line],
  );

  // Track which document element (heading or line) is currently selected so
  // sticky-menu insert buttons insert immediately after it (or append when none is selected).
  useEffect(() => {
    const syncSelectionFromTarget = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return;
      if (target.closest('[data-sticky-insert-bar]') || target.closest('header')) {
        return;
      }
      const blockEl = target.closest<HTMLElement>('[data-block-index]');
      if (blockEl) {
        const idx = Number(blockEl.dataset.blockIndex);
        if (!Number.isNaN(idx)) {
          setSelectedBlockIdx(idx);
        }
        return;
      }
      // Clicking or focusing inside the editor outside any block clears selection
      if (target.closest('main')) {
        setSelectedBlockIdx(null);
      }
    };

    const onFocusIn = (e: FocusEvent) => syncSelectionFromTarget(e.target);
    const onMouseDown = (e: MouseEvent) => syncSelectionFromTarget(e.target);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, []);

  const validSelectedBlockIdx =
    score &&
    selectedBlockIdx !== null &&
    selectedBlockIdx >= 0 &&
    selectedBlockIdx < score.blocks.length
      ? selectedBlockIdx
      : null;

  const selectedBlockLabel = useMemo(() => {
    if (!score || validSelectedBlockIdx === null) return null;
    const b = score.blocks[validSelectedBlockIdx];
    if (!b) return null;
    if (isHeadingBlock(b)) {
      const tag = b.level === 2 ? 'H2' : 'H1';
      const title = formatSahityaForScript(b.text, sahityaScript).trim();
      if (!title) return `${tag} heading`;
      const short = title.length > 22 ? `${title.slice(0, 21)}…` : title;
      return `${tag} “${short}”`;
    }
    if (isTextBlock(b)) {
      const snippet = formatSahityaForScript(b.text, sahityaScript).trim();
      if (!snippet) return 'text line';
      const short = snippet.length > 22 ? `${snippet.slice(0, 21)}…` : snippet;
      return `text “${short}”`;
    }
    return b.number?.trim() ? `line #${b.number.trim()}` : `line ${validSelectedBlockIdx + 1}`;
  }, [score, validSelectedBlockIdx, sahityaScript]);

  // Track dirty state relative to last saved/loaded snapshot
  useEffect(() => {
    if (!score) return;
    const currentSnapshot = JSON.stringify(score);
    if (currentSnapshot !== lastSavedSnapshotRef.current) {
      setSaveStatus((prev) =>
        prev === 'saving' || prev === 'auth-expired' ? prev : activeProject ? 'dirty' : 'local',
      );
    }
  }, [score, activeProject]);

  const refreshProjects = useCallback(
    async (activeSession: AuthSession) => {
      if (activeSession.isDevDemo) return;
      setLoadingDrive(true);
      setBannerMessage('');
      try {
        // Always resolve the live, non-trashed top-level folder so deletions in Drive self-heal
        const rid = await ensureRootFolder(activeSession.accessToken, rootFolderName);
        const list = await listProjects(activeSession.accessToken, rid);
        setProjects(list);
      } catch (err) {
        if (err instanceof DriveAuthError) {
          setSaveStatus('auth-expired');
          setBannerMessage(err.message);
        } else {
          setBannerMessage(err instanceof Error ? err.message : String(err));
        }
      } finally {
        setLoadingDrive(false);
      }
    },
    [rootFolderName],
  );

  // Initialize Drive projects when authenticated
  useEffect(() => {
    if (!session || session.isDevDemo) return;
    refreshProjects(session);
  }, [session, refreshProjects]);

  const saveActiveProject = useCallback(
    async (scoreToSave: CarnaticScore, targetProject: DriveProject) => {
      if (!session || session.isDevDemo) return;
      setSaveStatus('saving');
      setSaveError('');
      try {
        const result = await saveProjectScore(
          session.accessToken,
          targetProject,
          scoreToSave,
          rootFolderName,
        );
        lastSavedSnapshotRef.current = JSON.stringify(scoreToSave);
        setActiveProject(result.project);
        setSaveStatus('saved');
        setProjects((prev) => [
          result.project,
          ...prev.filter((p) => p.id !== targetProject.id && p.id !== result.project.id),
        ]);
        if (result.recreated) {
          setInfoNotice(
            `Original Drive folder for "${targetProject.name}" was missing or trashed — recreated it in "${rootFolderName}".`,
          );
        }
      } catch (err) {
        if (err instanceof DriveAuthError) {
          setSaveStatus('auth-expired');
          setSaveError(err.message);
        } else {
          const msg = err instanceof Error ? err.message : String(err);
          setSaveStatus('error');
          setSaveError(msg);
          setBannerMessage(msg);
        }
      }
    },
    [session, rootFolderName],
  );

  const createAndActivateProject = useCallback(
    async (projectName: string, scoreToCreate: CarnaticScore) => {
      if (!session) return;
      if (session.isDevDemo) {
        lastSavedSnapshotRef.current = JSON.stringify(scoreToCreate);
        resetScore(scoreToCreate);
        setLocalProjectName(projectName);
        setActiveProject(null);
        setSaveStatus('local');
        setViewMode('score');
        setScoreMode('edit');
        return;
      }

      setSaveStatus('saving');
      setSaveError('');
      try {
        const rid = await ensureRootFolder(session.accessToken, rootFolderName);

        const created = await createProject(
          session.accessToken,
          rid,
          projectName,
          scoreToCreate,
        );
        lastSavedSnapshotRef.current = JSON.stringify(scoreToCreate);
        resetScore(scoreToCreate);
        setActiveProject(created);
        setLocalProjectName(null);
        setSaveStatus('saved');
        setProjects((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
        setViewMode('score');
        setScoreMode('edit');
      } catch (err) {
        if (err instanceof DriveAuthError) {
          setSaveStatus('auth-expired');
          setSaveError(err.message);
        } else {
          const msg = err instanceof Error ? err.message : String(err);
          setSaveStatus('error');
          setSaveError(msg);
        }
        throw err;
      }
    },
    [session, rootFolderName, resetScore],
  );

  const handleSaveTrigger = useCallback(() => {
    if (!score) return;
    if (!session || session.isDevDemo) {
      downloadText(slugifyFilename(score.title, 'json'), JSON.stringify(score, null, 1));
      return;
    }
    if (activeProject) {
      saveActiveProject(score, activeProject);
    } else {
      setSaveAsModalOpen(true);
    }
  }, [session, score, activeProject, saveActiveProject]);

  // Debounced auto-save when editing an open Drive project
  useEffect(() => {
    if (!score || !session || session.isDevDemo || !activeProject || saveStatus !== 'dirty') return;
    const timer = window.setTimeout(() => {
      saveActiveProject(score, activeProject);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [score, activeProject, saveStatus, session, saveActiveProject]);

  // Global keyboard shortcuts: Ctrl+S (save), Ctrl+Z / Ctrl+Y (undo/redo)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        handleSaveTrigger();
      } else if (key === 'z' && !e.shiftKey) {
        const tag = (document.activeElement as HTMLElement | null)?.tagName;
        const isNavSwara = Boolean(
          (document.activeElement as HTMLElement | null)?.getAttribute('data-nav'),
        );
        if ((tag !== 'INPUT' && tag !== 'TEXTAREA') || isNavSwara) {
          e.preventDefault();
          undo();
        }
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        const tag = (document.activeElement as HTMLElement | null)?.tagName;
        const isNavSwara = Boolean(
          (document.activeElement as HTMLElement | null)?.getAttribute('data-nav'),
        );
        if ((tag !== 'INPUT' && tag !== 'TEXTAREA') || isNavSwara) {
          e.preventDefault();
          redo();
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSaveTrigger, undo, redo]);

  // Warn before closing tab with unsaved changes
  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (saveStatus === 'dirty') {
        e.preventDefault();
        e.returnValue = '';
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [saveStatus]);

  async function handleReconnectDrive() {
    if (!session) return;
    const res = await signInWithGoogle({ prompt: 'consent', hint: session.user.email });
    if (res.status === 'ok') {
      setSession(res.session);
      setBannerMessage('');
      setSaveStatus(activeProject ? 'dirty' : 'local');
    } else if (res.status === 'error') {
      setBannerMessage(res.message);
    }
  }

  async function handleSelectProject(project: DriveProject) {
    if (!session || session.isDevDemo) return;
    if (
      saveStatus === 'dirty' &&
      !window.confirm('You have unsaved edits. Open another project and discard them?')
    ) {
      return;
    }

    setLoadingDrive(true);
    setBannerMessage('');
    try {
      const { score: loaded, scoreFileId, migrated } = await openProject(
        session.accessToken,
        project.id,
      );
      const hydratedProject: DriveProject = { ...project, scoreFileId };
      lastSavedSnapshotRef.current = JSON.stringify(loaded);
      resetScore(loaded);
      setCollapsedHeadings(new Set());
      setSelectedBlockIdx(null);
      setActiveProject(hydratedProject);
      setLocalProjectName(null);
      setSaveStatus('saved');
      setProjects((prev) => prev.map((p) => (p.id === hydratedProject.id ? hydratedProject : p)));

      // Silently overwrite legacy score.json in Drive when migrated to standalone heading blocks
      if (migrated) {
        saveProjectScore(session.accessToken, hydratedProject, loaded, rootFolderName)
          .then((res) => {
            setActiveProject((cur) => (cur?.id === hydratedProject.id ? res.project : cur));
            setProjects((prev) =>
              prev.map((p) => (p.id === hydratedProject.id ? res.project : p)),
            );
          })
          .catch(() => {
            // Non-blocking: normal auto-save will persist on next edit if background save fails
          });
      }
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setSaveStatus('auth-expired');
        setBannerMessage(err.message);
      } else {
        setBannerMessage(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setLoadingDrive(false);
    }
  }

  async function handleRenameProject(project: DriveProject, newName: string) {
    if (!session || session.isDevDemo) return;
    try {
      const updated = await renameProject(session.accessToken, project.id, newName);
      const merged: DriveProject = { ...updated, scoreFileId: project.scoreFileId };
      setProjects((prev) => prev.map((p) => (p.id === merged.id ? merged : p)));
      if (activeProject?.id === merged.id) setActiveProject(merged);
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleDeleteProject(project: DriveProject) {
    if (!session || session.isDevDemo) return;
    if (
      !window.confirm(
        `Move project folder "${project.name}" and all its files to your Google Drive trash?`,
      )
    ) {
      return;
    }
    try {
      await trashProject(session.accessToken, project.id);
      setProjects((prev) => prev.filter((p) => p.id !== project.id));
      if (activeProject?.id === project.id) {
        setActiveProject(null);
        setLocalProjectName(null);
        resetScore(null);
        lastSavedSnapshotRef.current = '';
        setSaveStatus('local');
      }
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : String(err));
    }
  }

  function handleSignOut() {
    if (saveStatus === 'dirty' && !window.confirm('Sign out with unsaved edits?')) return;
    signOutGoogle(session);
    setSession(null);
    setProjects([]);
    setActiveProject(null);
    setLocalProjectName(null);
    resetScore(null);
    lastSavedSnapshotRef.current = '';
  }

  // Block editing helpers
  function updateBlock(bi: number, nextBlock: ScoreBlock) {
    setScore((prev) => {
      if (!prev) return prev;
      const blocks = deepClone(prev.blocks);
      blocks[bi] = nextBlock;
      return { ...prev, blocks };
    });
  }

  function duplicateBlock(bi: number) {
    setScore((prev) => {
      if (!prev) return prev;
      const blocks = deepClone(prev.blocks);
      const source = blocks[bi];
      if (isHeadingBlock(source)) return prev;
      if (isTextBlock(source)) {
        blocks.splice(bi + 1, 0, deepClone(source));
        return { ...prev, blocks };
      }
      const copy = deepClone(source);
      delete copy.section;
      copy.number = nextSangatiNumber(blocks, bi);
      blocks.splice(bi + 1, 0, copy);
      return { ...prev, blocks };
    });
    setCollapsedHeadings((prev) => shiftCollapsedOnInsert(prev, bi + 1));
    setSelectedBlockIdx(bi + 1);
  }

  function moveBlock(bi: number, delta: -1 | 1) {
    const target = bi + delta;
    setScore((prev) => {
      if (!prev) return prev;
      if (target < 0 || target >= prev.blocks.length) return prev;
      const blocks = deepClone(prev.blocks);
      const [item] = blocks.splice(bi, 1);
      blocks.splice(target, 0, item);
      return { ...prev, blocks };
    });
    setCollapsedHeadings((prev) => shiftCollapsedOnMove(prev, bi, target));
    setSelectedBlockIdx((prev) => {
      if (prev === bi) return target;
      if (prev === target) return bi;
      return prev;
    });
  }

  function uncollapseAncestorsCovering(
    blocks: ScoreBlock[],
    shiftedCollapsed: Set<number>,
    idx: number,
  ): Set<number> {
    const next = new Set(shiftedCollapsed);
    for (const hi of shiftedCollapsed) {
      if (hi < idx) {
        const { end } = getHeadingSubtreeRange(blocks, hi);
        if (idx < end) {
          next.delete(hi);
        }
      }
    }
    return next;
  }

  function focusHeadingInput(headingIdx: number) {
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLInputElement>(`[data-heading-input="${headingIdx}"]`);
      if (el) {
        el.focus();
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });
  }

  function focusTextInput(textIdx: number) {
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLInputElement>(`[data-text-input="${textIdx}"]`);
      if (el) {
        el.focus();
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });
  }

  function scrollBlockIntoView(blockIdx: number) {
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-block-index="${blockIdx}"]`);
      el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }

  function insertLineAt(insertAt: number) {
    if (!score) return;
    const blocks = deepClone(score.blocks);
    const idx = Math.max(0, Math.min(insertAt, blocks.length));
    const pat = getPatternArray(score);
    const layout = computeTalaLayout(pat, score.cycles_per_line);
    const fresh = scaffoldBlock(layout.linePattern, { number: nextSangatiNumber(blocks, idx - 1) });
    blocks.splice(idx, 0, fresh);
    setScore({ ...score, blocks });
    setCollapsedHeadings((prev) =>
      uncollapseAncestorsCovering(blocks, shiftCollapsedOnInsert(prev, idx), idx),
    );
    setSelectedBlockIdx(idx);
    scrollBlockIntoView(idx);
  }

  function insertHeadingAt(insertAt: number, level: HeadingLevel) {
    if (!score) return;
    const blocks = deepClone(score.blocks);
    const idx = Math.max(0, Math.min(insertAt, blocks.length));
    blocks.splice(idx, 0, scaffoldHeading(level, ''));
    setScore({ ...score, blocks });
    setCollapsedHeadings((prev) =>
      uncollapseAncestorsCovering(blocks, shiftCollapsedOnInsert(prev, idx), idx),
    );
    setSelectedBlockIdx(idx);
    focusHeadingInput(idx);
  }

  function insertTextAt(insertAt: number) {
    if (!score) return;
    const blocks = deepClone(score.blocks);
    const idx = Math.max(0, Math.min(insertAt, blocks.length));
    blocks.splice(idx, 0, scaffoldTextBlock(''));
    setScore({ ...score, blocks });
    setCollapsedHeadings((prev) =>
      uncollapseAncestorsCovering(blocks, shiftCollapsedOnInsert(prev, idx), idx),
    );
    setSelectedBlockIdx(idx);
    focusTextInput(idx);
  }

  function insertBlockBelow(bi: number) {
    insertLineAt(bi + 1);
  }

  function insertHeadingBelow(bi: number, level: HeadingLevel) {
    if (!score) return;
    const targetBlock = score.blocks[bi];
    const insertAt =
      targetBlock &&
      isHeadingBlock(targetBlock) &&
      collapsedHeadings.has(bi) &&
      level <= targetBlock.level
        ? getHeadingSubtreeRange(score.blocks, bi).end
        : bi + 1;
    insertHeadingAt(insertAt, level);
  }

  function removeBlock(bi: number) {
    setScore((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        blocks: prev.blocks.filter((_, i) => i !== bi),
      };
    });
    setCollapsedHeadings((prev) => shiftCollapsedOnRemove(prev, bi));
    setSelectedBlockIdx((prev) => {
      if (prev === null) return null;
      if (prev === bi) return null;
      if (prev > bi) return prev - 1;
      return prev;
    });
  }

  function addNewLine() {
    if (!score) return;
    const insertAt = validSelectedBlockIdx !== null ? validSelectedBlockIdx + 1 : score.blocks.length;
    insertLineAt(insertAt);
  }

  function addTextLine() {
    if (!score) return;
    const insertAt = validSelectedBlockIdx !== null ? validSelectedBlockIdx + 1 : score.blocks.length;
    insertTextAt(insertAt);
  }

  function copyBlockAt(bi: number) {
    if (!score) return;
    const block = score.blocks[bi];
    if (!block) return;
    const plain = isTextBlock(block)
      ? formatSahityaForScript(block.text, sahityaScript)
      : formatNotationSectionAsText([block], 0, activeLayout, sahityaScript);
    copyRichBlocks([block], plain);
  }

  function copySectionBlocksAt(bi: number) {
    if (!score) return;
    const { start, end } = getHeadingSubtreeRange(score.blocks, bi);
    const subtree = score.blocks.slice(start, end);
    if (subtree.length === 0) return;
    const plain = formatNotationSectionAsText(score.blocks, bi, activeLayout, sahityaScript);
    copyRichBlocks(subtree, plain);
  }

  function pasteBlocksAt(insertAt: number) {
    if (!score || !copiedBlocks || copiedBlocks.blocks.length === 0) return;
    const blocks = deepClone(score.blocks);
    const idx = Math.max(0, Math.min(insertAt, blocks.length));
    const toInsert = deepClone(copiedBlocks.blocks);
    blocks.splice(idx, 0, ...toInsert);
    setScore({ ...score, blocks });
    setCollapsedHeadings((prev) =>
      uncollapseAncestorsCovering(blocks, shiftCollapsedOnInsert(prev, idx, toInsert.length), idx),
    );
    setSelectedBlockIdx(idx);
    scrollBlockIntoView(idx);
  }

  function pasteBlocksAfterSelection() {
    if (!score || !copiedBlocks || copiedBlocks.blocks.length === 0) return;
    if (validSelectedBlockIdx !== null) {
      const target = score.blocks[validSelectedBlockIdx];
      const firstPasted = copiedBlocks.blocks[0];
      const insertAt =
        target &&
        isHeadingBlock(target) &&
        collapsedHeadings.has(validSelectedBlockIdx) &&
        isHeadingBlock(firstPasted) &&
        firstPasted.level <= target.level
          ? getHeadingSubtreeRange(score.blocks, validSelectedBlockIdx).end
          : validSelectedBlockIdx + 1;
      pasteBlocksAt(insertAt);
    } else {
      pasteBlocksAt(score.blocks.length);
    }
  }

  function addHeading(level: HeadingLevel) {
    if (!score) return;
    if (validSelectedBlockIdx !== null) {
      insertHeadingBelow(validSelectedBlockIdx, level);
    } else {
      insertHeadingAt(score.blocks.length, level);
    }
  }

  function toggleHeadingCollapse(headingIdx: number) {
    const isCurrentlyCollapsed = collapsedHeadings.has(headingIdx);
    setCollapsedHeadings((prev) => {
      const next = new Set(prev);
      if (next.has(headingIdx)) next.delete(headingIdx);
      else next.add(headingIdx);
      return next;
    });
    if (!isCurrentlyCollapsed && score && selectedBlockIdx !== null) {
      const { end } = getHeadingSubtreeRange(score.blocks, headingIdx);
      if (selectedBlockIdx > headingIdx && selectedBlockIdx < end) {
        setSelectedBlockIdx(headingIdx);
      }
    }
  }

  function expandAllHeadings() {
    setCollapsedHeadings(new Set());
  }

  if (!session) {
    return <AuthGate onAuthenticated={setSession} theme={theme} onToggleTheme={toggleTheme} />;
  }

  const exportJsonString = () => (score ? JSON.stringify(score, null, 1) : '');
  const currentProjectName = activeProject?.name || localProjectName;

  return (
    <div className="min-h-screen bg-[#FAF5EA] dark:bg-[#141311] text-[#2A2420] dark:text-[#EFEAE0] flex flex-col">
      <Toolbar
        hasScore={Boolean(score)}
        projectName={
          currentProjectName ? formatSahityaForScript(currentProjectName, sahityaScript) : null
        }
        title={score?.title ? formatSahityaForScript(score.title, sahityaScript) : ''}
        subtitle={
          score
            ? [score.composer, score.raga, score.tala]
                .filter(Boolean)
                .map((s) => formatSahityaForScript(s!, sahityaScript))
                .join(' · ')
            : ''
        }
        audit={audit}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={undo}
        onRedo={redo}
        saveStatus={saveStatus}
        saveError={saveError}
        onSaveDrive={handleSaveTrigger}
        onReconnect={handleReconnectDrive}
        onCopyJson={() => score && navigator.clipboard?.writeText(exportJsonString())}
        onDownloadJson={() =>
          score &&
          downloadText(
            slugifyFilename(currentProjectName || score.title, 'json'),
            exportJsonString(),
            'application/json',
          )
        }
        onDownloadLatex={() =>
          score &&
          downloadText(
            slugifyFilename(currentProjectName || score.title, 'tex'),
            renderScoreToLatex(score),
            'application/x-tex',
          )
        }
        theme={theme}
        onToggleTheme={toggleTheme}
        session={session}
        onSignOut={handleSignOut}
      />

      <div className="flex flex-1 min-h-0">
        {sidebarOpen && (
          <LibrarySidebar
            projects={projects}
            activeProjectId={activeProject?.id ?? null}
            loading={loadingDrive}
            isDevDemo={Boolean(session.isDevDemo)}
            folderName={rootFolderName}
            onSelectProject={handleSelectProject}
            onNewProject={() => setNewModalOpen(true)}
            onImportJson={() => setImportModalOpen(true)}
            onRefresh={() => refreshProjects(session)}
            onRenameProject={handleRenameProject}
            onDeleteProject={handleDeleteProject}
          />
        )}

        <main className="flex-1 min-w-0 flex flex-col">
          {score && viewMode !== 'score' && (
            <DiacriticBar
              sahityaScript={sahityaScript}
              onChangeSahityaScript={setSahityaScript}
              selectedBlockLabel={selectedBlockLabel}
              copiedBlocksSummary={copiedBlocks?.summary ?? null}
              onAddLine={addNewLine}
              onAddTextLine={addTextLine}
              onAddHeading={addHeading}
              onPasteBlocks={pasteBlocksAfterSelection}
              onClearCopiedBlocks={clearCopiedBlocks}
              onClearSelection={() => setSelectedBlockIdx(null)}
            />
          )}

          {infoNotice && (
            <div className="no-print mx-5 mt-4 px-3.5 py-2.5 rounded-lg bg-[#EDF5EE] dark:bg-[#1A3123] border border-[#C6DFCA] dark:border-[#2F5A3E] text-xs text-[#2B4E34] dark:text-[#7FD197] flex items-center justify-between gap-2">
              <span>{infoNotice}</span>
              <button
                type="button"
                onClick={() => setInfoNotice('')}
                className="underline text-[11px] shrink-0 cursor-pointer"
              >
                dismiss
              </button>
            </div>
          )}

          {bannerMessage && (
            <div className="no-print mx-5 mt-4 px-3.5 py-2.5 rounded-lg bg-[#FDF2F2] dark:bg-[#3A1E1E] border border-[#F2C6C6] dark:border-[#7C3A3A] text-xs text-[#8E2A2A] dark:text-[#F49B9B] flex items-center justify-between gap-2">
              <span>{bannerMessage}</span>
              <button
                type="button"
                onClick={() => setBannerMessage('')}
                className="underline text-[11px] shrink-0 cursor-pointer"
              >
                dismiss
              </button>
            </div>
          )}

          {!score ? (
            <div className="flex-1 flex items-center justify-center p-6">
              <div className="w-full max-w-lg bg-white dark:bg-[#1E1C19] border border-[#E4D9C2] dark:border-[#342F29] rounded-2xl shadow-xs p-8 flex flex-col items-center text-center gap-5">
                <div className="w-12 h-12 rounded-full bg-[#1F4B4C]/10 dark:bg-[#58B4B6]/15 text-[#1F4B4C] dark:text-[#66C2C4] flex items-center justify-center">
                  <Music2 size={24} />
                </div>
                <div>
                  <h2 className="font-sans text-2xl font-semibold text-[#2A2420] dark:text-[#EFEAE0]">
                    Welcome to Carnatic Notation Studio
                  </h2>
                  <p className="text-xs text-[#7A6A4E] dark:text-[#9E9281] mt-1.5 max-w-sm mx-auto">
                    Start a new krithi notation from scratch, import a{' '}
                    <code className="font-mono">score.json</code>, or open an existing project from
                    your Google Drive.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 w-full">
                  <button
                    type="button"
                    onClick={() => setNewModalOpen(true)}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1F4B4C] dark:bg-[#276466] text-white text-sm font-medium hover:bg-[#173939] dark:hover:bg-[#31797B] cursor-pointer"
                  >
                    <FolderPlus size={16} /> New Project
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportModalOpen(true)}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#D8CBAE] dark:border-[#453E36] bg-white dark:bg-[#25221D] text-[#2A2420] dark:text-[#EFEAE0] text-sm font-medium hover:border-[#1F4B4C] dark:hover:border-[#58B4B6] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] cursor-pointer"
                  >
                    <Upload size={16} /> Import score.json
                  </button>
                </div>

                {projects.length > 0 && (
                  <div className="w-full pt-4 border-t border-[#F1E9D6] dark:border-[#2E2A24] text-left">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-[#8A7A5C] dark:text-[#9E9281] mb-2">
                      Recent Projects in {rootFolderName}
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {projects.slice(0, 5).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleSelectProject(p)}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FAF5EA] dark:bg-[#25221D] hover:bg-[#F1E9D6] dark:hover:bg-[#2E2A24] border border-transparent hover:border-[#D8CBAE] dark:hover:border-[#453E36] transition-colors cursor-pointer text-left"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Folder size={14} className="text-[#A9762F] dark:text-[#D9A24E] shrink-0" />
                            <span className="font-sans text-sm font-semibold text-[#2A2420] dark:text-[#EFEAE0] truncate">
                              {p.name}
                            </span>
                          </div>
                          <span className="text-[11px] text-[#8A7A5C] dark:text-[#9E9281] truncate">
                            {[
                              p.appProperties?.composer,
                              p.appProperties?.raga,
                              p.appProperties?.tala,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : viewMode === 'score' && scoreMode === 'edit' ? (
            <ScoreEditView
              score={score}
              projectName={currentProjectName}
              rootFolderName={rootFolderName}
              allowedSwaras={allowedSwaras}
              sahityaScript={sahityaScript}
              canSaveToDrive={!session.isDevDemo}
              onChangeScoreMode={setScoreMode}
              selectedBlockIdx={validSelectedBlockIdx}
              selectedBlockLabel={selectedBlockLabel}
              copiedBlocksSummary={copiedBlocks?.summary ?? null}
              onClearSelection={() => setSelectedBlockIdx(null)}
              onCopyBlock={copyBlockAt}
              onCopySectionBlocks={copySectionBlocksAt}
              onPasteBlocksAt={pasteBlocksAt}
              onPasteBlocksAfterSelection={pasteBlocksAfterSelection}
              onClearCopiedBlocks={clearCopiedBlocks}
              collapsedHeadings={collapsedHeadings}
              onToggleHeadingCollapse={toggleHeadingCollapse}
              onExpandAllHeadings={expandAllHeadings}
              onChangeScore={setScore}
              onChangeSahityaScript={setSahityaScript}
              onUpdateBlock={updateBlock}
              onDuplicateBlock={duplicateBlock}
              onInsertBlockBelow={insertBlockBelow}
              onInsertLineAt={insertLineAt}
              onInsertTextAt={insertTextAt}
              onInsertHeadingAt={insertHeadingAt}
              onInsertHeadingBelow={insertHeadingBelow}
              onMoveBlock={moveBlock}
              onRemoveBlock={removeBlock}
              onAddNewLine={addNewLine}
              onAddTextLine={addTextLine}
              onAddHeading={addHeading}
              onDownloadLatex={() =>
                downloadText(
                  slugifyFilename(currentProjectName || score.title, 'tex'),
                  renderScoreToLatex(score),
                  'application/x-tex',
                )
              }
              onListProjectPdfs={async () => {
                try {
                  return await listProjectPdfs(session.accessToken, {
                    project: activeProject,
                    rootFolderName,
                  });
                } catch (err) {
                  if (err instanceof DriveAuthError) {
                    setSaveStatus('auth-expired');
                    setSaveError(err.message);
                  }
                  throw err;
                }
              }}
              onSavePdfToDrive={async (pdfBlob, filename, existingFileId) => {
                try {
                  return await savePdfToDrive(session.accessToken, pdfBlob, filename, {
                    project: activeProject,
                    rootFolderName,
                    existingFileId,
                  });
                } catch (err) {
                  if (err instanceof DriveAuthError) {
                    setSaveStatus('auth-expired');
                    setSaveError(err.message);
                  }
                  throw err;
                }
              }}
            />
          ) : viewMode === 'score' ? (
            <FullScoreView
              score={score}
              projectName={currentProjectName}
              rootFolderName={rootFolderName}
              sahityaScript={sahityaScript}
              canSaveToDrive={!session.isDevDemo}
              onChangeScoreMode={setScoreMode}
              onChangeSahityaScript={setSahityaScript}
              onDownloadLatex={() =>
                downloadText(
                  slugifyFilename(currentProjectName || score.title, 'tex'),
                  renderScoreToLatex(score),
                  'application/x-tex',
                )
              }
              onListProjectPdfs={async () => {
                try {
                  return await listProjectPdfs(session.accessToken, {
                    project: activeProject,
                    rootFolderName,
                  });
                } catch (err) {
                  if (err instanceof DriveAuthError) {
                    setSaveStatus('auth-expired');
                    setSaveError(err.message);
                  }
                  throw err;
                }
              }}
              onSavePdfToDrive={async (pdfBlob, filename, existingFileId) => {
                try {
                  return await savePdfToDrive(session.accessToken, pdfBlob, filename, {
                    project: activeProject,
                    rootFolderName,
                    existingFileId,
                  });
                } catch (err) {
                  if (err instanceof DriveAuthError) {
                    setSaveStatus('auth-expired');
                    setSaveError(err.message);
                  }
                  throw err;
                }
              }}
            />
          ) : (
            <div className="max-w-5xl w-full mx-auto px-5 py-6 flex flex-col gap-5">
              <MetadataPanel
                score={score}
                sahityaScript={sahityaScript}
                onChange={setScore}
              />

              <div className="flex flex-col">
                {collapsedHeadings.size > 0 && (
                  <div className="flex items-center justify-end mb-1.5">
                    <button
                      type="button"
                      onClick={expandAllHeadings}
                      className="text-xs text-[#1F4B4C] dark:text-[#66C2C4] hover:underline cursor-pointer"
                    >
                      Expand all collapsed sections ({collapsedHeadings.size})
                    </button>
                  </div>
                )}

                {score.blocks.length > 0 && (
                  <BlockInsertDivider
                    onInsertLine={() => insertLineAt(0)}
                    onInsertText={() => insertTextAt(0)}
                    onInsertHeading={(lvl) => insertHeadingAt(0, lvl)}
                    copiedBlocksSummary={copiedBlocks?.summary ?? null}
                    onPasteBlocks={() => pasteBlocksAt(0)}
                  />
                )}

                {(() => {
                  const visibleIndices = getVisibleBlockIndices(score.blocks, collapsedHeadings);
                  return score.blocks.map((block, bi) => {
                    if (!visibleIndices.has(bi)) return null;

                    const afterIndex =
                      isHeadingBlock(block) && collapsedHeadings.has(bi)
                        ? getHeadingSubtreeRange(score.blocks, bi).end
                        : bi + 1;

                    if (isHeadingBlock(block)) {
                      return (
                        <Fragment key={bi}>
                          <HeadingBlockCard
                            block={block}
                            index={bi}
                            totalBlocks={score.blocks.length}
                            sahityaScript={sahityaScript}
                            collapsed={collapsedHeadings.has(bi)}
                            isSelected={validSelectedBlockIdx === bi}
                            onToggleCollapse={() => toggleHeadingCollapse(bi)}
                            onChange={(nb) => updateBlock(bi, nb)}
                            onCopySection={() => copySectionBlocksAt(bi)}
                            onInsertBelow={() => insertBlockBelow(bi)}
                            onInsertHeadingBelow={(lvl) => insertHeadingBelow(bi, lvl)}
                            onMove={(d) => moveBlock(bi, d)}
                            onRemove={() => removeBlock(bi)}
                          />
                          <BlockInsertDivider
                            onInsertLine={() => insertLineAt(afterIndex)}
                            onInsertText={() => insertTextAt(afterIndex)}
                            onInsertHeading={(lvl) => insertHeadingAt(afterIndex, lvl)}
                            copiedBlocksSummary={copiedBlocks?.summary ?? null}
                            onPasteBlocks={() => pasteBlocksAt(afterIndex)}
                          />
                        </Fragment>
                      );
                    }

                    if (isTextBlock(block)) {
                      return (
                        <Fragment key={bi}>
                          <TextBlockCard
                            block={block}
                            index={bi}
                            totalBlocks={score.blocks.length}
                            sahityaScript={sahityaScript}
                            isSelected={validSelectedBlockIdx === bi}
                            onChange={(nb) => updateBlock(bi, nb)}
                            onCopyBlock={() => copyBlockAt(bi)}
                            onInsertLineBelow={() => insertBlockBelow(bi)}
                            onInsertTextBelow={() => insertTextAt(bi + 1)}
                            onInsertHeadingBelow={(lvl) => insertHeadingBelow(bi, lvl)}
                            onMove={(d) => moveBlock(bi, d)}
                            onRemove={() => removeBlock(bi)}
                            onBackspaceEmpty={() => {
                              removeBlock(bi);
                              if (bi > 0 && isTextBlock(score.blocks[bi - 1])) {
                                focusTextInput(bi - 1);
                              }
                            }}
                          />
                          <BlockInsertDivider
                            onInsertLine={() => insertLineAt(afterIndex)}
                            onInsertText={() => insertTextAt(afterIndex)}
                            onInsertHeading={(lvl) => insertHeadingAt(afterIndex, lvl)}
                            copiedBlocksSummary={copiedBlocks?.summary ?? null}
                            onPasteBlocks={() => pasteBlocksAt(afterIndex)}
                          />
                        </Fragment>
                      );
                    }

                    return (
                      <Fragment key={bi}>
                        {viewMode === 'freetext' ? (
                          <FreeTextBlockCard
                            block={block}
                            index={bi}
                            totalBlocks={score.blocks.length}
                            pattern={getExpectedPattern(score, block.cells.length)}
                            cyclesPerLine={score.cycles_per_line}
                            allowedSwaras={allowedSwaras}
                            sahityaHeader={score.sahitya}
                            sahityaScript={sahityaScript}
                            isSelected={validSelectedBlockIdx === bi}
                            onChange={(nb) => updateBlock(bi, nb)}
                            onCopyBlock={() => copyBlockAt(bi)}
                            onDuplicate={() => duplicateBlock(bi)}
                            onMove={(d) => moveBlock(bi, d)}
                            onInsertBelow={() => insertBlockBelow(bi)}
                            onInsertHeadingBelow={(lvl) => insertHeadingBelow(bi, lvl)}
                            onRemove={() => removeBlock(bi)}
                          />
                        ) : (
                          <BlockCard
                            block={block}
                            index={bi}
                            totalBlocks={score.blocks.length}
                            pattern={getExpectedPattern(score, block.cells.length)}
                            cyclesPerLine={score.cycles_per_line}
                            allowedSwaras={allowedSwaras}
                            sahityaScript={sahityaScript}
                            isSelected={validSelectedBlockIdx === bi}
                            onChange={(nb) => updateBlock(bi, nb)}
                            onCopyBlock={() => copyBlockAt(bi)}
                            onDuplicate={() => duplicateBlock(bi)}
                            onMove={(d) => moveBlock(bi, d)}
                            onInsertBelow={() => insertBlockBelow(bi)}
                            onInsertHeadingBelow={(lvl) => insertHeadingBelow(bi, lvl)}
                            onRemove={() => removeBlock(bi)}
                          />
                        )}
                        <BlockInsertDivider
                          onInsertLine={() => insertLineAt(afterIndex)}
                          onInsertText={() => insertTextAt(afterIndex)}
                          onInsertHeading={(lvl) => insertHeadingAt(afterIndex, lvl)}
                          copiedBlocksSummary={copiedBlocks?.summary ?? null}
                          onPasteBlocks={() => pasteBlocksAt(afterIndex)}
                        />
                      </Fragment>
                    );
                  });
                })()}

                {score.blocks.length === 0 && (
                  <div className="py-8 text-center text-xs text-[#8A7A5C] dark:text-[#9E9281] border border-dashed border-[#D8CBAE] dark:border-[#453E36] rounded-xl">
                    No lines yet — use <strong>Add line</strong> or <strong>Add H1 heading</strong>{' '}
                    in the sticky bar above.
                  </div>
                )}
              </div>

              {/* Editorial notes */}
              <div className="bg-white dark:bg-[#1E1C19] border border-[#E4D9C2] dark:border-[#342F29] rounded-xl p-4 shadow-xs">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#1F4B4C] dark:text-[#66C2C4] mb-2">
                  Editorial notes
                </div>
                {(score.notes || []).map((note, ni) => (
                  <div key={ni} className="flex items-start gap-2 mb-2">
                    <textarea
                      value={note}
                      onChange={(e) => {
                        const notes = deepClone(score.notes || []);
                        notes[ni] = e.target.value;
                        setScore({ ...score, notes });
                      }}
                      className="flex-1 text-sm bg-transparent border-b border-[#E4D9C2] dark:border-[#342F29] focus:border-[#A9762F] dark:focus:border-[#D9A24E] outline-none resize-none py-0.5 text-[#2A2420] dark:text-[#EFEAE0]"
                      rows={1}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setScore({
                          ...score,
                          notes: (score.notes || []).filter((_, i) => i !== ni),
                        })
                      }
                      className="text-[#C9BDA0] dark:text-[#696054] hover:text-[#B23A3A] dark:hover:text-[#F49B9B] mt-1 cursor-pointer"
                      title="Remove note"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setScore({ ...score, notes: [...(score.notes || []), ''] })}
                  className="text-xs text-[#8A7A5C] dark:text-[#9E9281] hover:text-[#1F4B4C] dark:hover:text-[#66C2C4] flex items-center gap-1 mt-1 cursor-pointer"
                >
                  <Plus size={12} /> add note
                </button>
              </div>

              <div className="flex items-start gap-2 text-xs text-[#8A7A5C] dark:text-[#9E9281] bg-[#FBF7EC] dark:bg-[#1B1916] border border-[#E4D9C2] dark:border-[#342F29] rounded-xl p-3">
                <Info size={14} className="mt-0.5 shrink-0" />
                <span>
                  Each project stores its canonical <code className="font-mono">score.json</code>{' '}
                  inside <code className="font-mono">{rootFolderName}/&lt;Project Name&gt;/</code>{' '}
                  in Google Drive, compatible with{' '}
                  <code className="font-mono">carnatic-notation-digitizer</code> and{' '}
                  <code className="font-mono">scripts/render_notation.py</code>.
                </span>
              </div>
            </div>
          )}
        </main>
      </div>

      <NewScoreModal
        open={newModalOpen}
        isDevDemo={Boolean(session.isDevDemo)}
        rootFolderName={rootFolderName}
        onClose={() => setNewModalOpen(false)}
        onCreate={createAndActivateProject}
      />

      <ImportJsonModal
        open={importModalOpen}
        isDevDemo={Boolean(session.isDevDemo)}
        rootFolderName={rootFolderName}
        onClose={() => setImportModalOpen(false)}
        onImportAsProject={createAndActivateProject}
      />

      <SaveAsProjectModal
        open={saveAsModalOpen}
        defaultName={score?.title || ''}
        rootFolderName={rootFolderName}
        onClose={() => setSaveAsModalOpen(false)}
        onConfirm={(projectName) =>
          score ? createAndActivateProject(projectName, score) : Promise.resolve()
        }
      />
    </div>
  );
}
