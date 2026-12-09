import type { CarnaticScore } from '../types/score';
import { parseScoreJsonWithMigration } from '../utils/scoreMath';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const SCORE_FILENAME = 'score.json';

// Coalesces concurrent ensureRootFolder calls (e.g. React StrictMode double-effects or
// save while sidebar refreshes) and avoids Drive's eventually-consistent search lag
// immediately after creating the top-level folder.
const pendingRootFolderRequests = new Map<string, Promise<string>>();
const knownRootFolderIds = new Map<string, string>();

/** @internal Exported for unit tests to reset module-level folder caches */
export function _resetDriveCachesForTests(): void {
  pendingRootFolderRequests.clear();
  knownRootFolderIds.clear();
}

export class DriveAuthError extends Error {
  constructor(message = 'Your Google session expired. Please sign in again to save to Drive.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

export class DriveApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'DriveApiError';
    this.status = status;
  }
}

export interface SaveProjectResult {
  project: DriveProject;
  /** True if the original Drive folder was deleted/trashed and had to be recreated */
  recreated: boolean;
  rootFolderId?: string;
}

export interface SavedDrivePdfResult {
  id: string;
  name: string;
  webViewLink?: string;
  modifiedTime?: string;
  /** True if an existing PDF with the same name in that folder was overwritten cleanly */
  updated: boolean;
  /** Display folder label where the PDF was saved */
  folderPath: string;
}

export interface DrivePdfFile {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface DriveProject {
  /** Project folder ID inside the top-level app folder */
  id: string;
  /** Project folder name in Google Drive */
  name: string;
  modifiedTime?: string;
  /** ID of the score.json file inside this project folder */
  scoreFileId?: string;
  appProperties?: {
    kind?: string;
    title?: string;
    composer?: string;
    raga?: string;
    tala?: string;
  };
}

export function getDefaultDriveFolderName(): string {
  return (import.meta.env.VITE_DRIVE_FOLDER_NAME || 'Carnatic Notation Studio').trim();
}

function escapeDriveQuery(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function buildAppProperties(score: CarnaticScore): Record<string, string> {
  // Drive appProperties keys+values must stay compact (<124 bytes each)
  const trim = (s: string | undefined) => (s || '').slice(0, 80);
  return {
    app: 'carnatic-notation-studio',
    kind: 'project',
    title: trim(score.title),
    composer: trim(score.composer),
    raga: trim(score.raga),
    tala: trim(score.tala),
  };
}

async function driveFetch(url: string, accessToken: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new DriveAuthError();
  }
  if (!res.ok) {
    let detail = '';
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      detail = errJson?.error?.message || '';
    } catch {
      detail = await res.text().catch(() => '');
    }
    throw new DriveApiError(
      res.status,
      `Google Drive error (${res.status}): ${detail || res.statusText}`,
    );
  }
  return res;
}

function buildMultipartBody(
  metadata: Record<string, unknown>,
  content: string,
  mimeType = 'application/json; charset=UTF-8',
): { body: string; contentType: string } {
  const boundary = `carnatic_boundary_${Math.random().toString(36).slice(2)}`;
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType}\r\n\r\n` +
    `${content}\r\n` +
    `--${boundary}--`;
  return {
    body,
    contentType: `multipart/related; boundary=${boundary}`,
  };
}

function buildBinaryMultipartBody(
  metadata: Record<string, unknown>,
  blob: Blob,
  mimeType = 'application/pdf',
): { body: Blob; contentType: string } {
  const boundary = `carnatic_pdf_${Math.random().toString(36).slice(2)}`;
  const preamble =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType}\r\n\r\n`;
  const epilogue = `\r\n--${boundary}--`;
  return {
    body: new Blob([preamble, blob, epilogue]),
    contentType: `multipart/related; boundary=${boundary}`,
  };
}

/**
 * Finds or creates the top-level "Carnatic Notation Studio" folder in the user's Google Drive.
 *
 * Uses in-flight promise deduplication (prevents duplicate folders from concurrent calls)
 * and verifies any recently-known folder ID via strongly-consistent `files.get` before
 * falling back to eventually-consistent `files.list` + `files.create`.
 */
export async function ensureRootFolder(
  accessToken: string,
  folderName = getDefaultDriveFolderName(),
): Promise<string> {
  const key = `${accessToken}::${folderName}`;

  const existingPromise = pendingRootFolderRequests.get(key);
  if (existingPromise) {
    return existingPromise;
  }

  const run = (async (): Promise<string> => {
    const cachedId = knownRootFolderIds.get(key);
    if (cachedId) {
      const stillAlive = await isDriveItemActive(accessToken, cachedId);
      if (stillAlive) {
        return cachedId;
      }
      knownRootFolderIds.delete(key);
    }

    const q = `mimeType='${FOLDER_MIME}' and name='${escapeDriveQuery(folderName)}' and 'root' in parents and trashed=false`;
    const listUrl = `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&orderBy=createdTime asc&spaces=drive`;
    const listRes = await driveFetch(listUrl, accessToken);
    const listData = (await listRes.json()) as { files?: Array<{ id: string; name: string }> };

    if (listData.files && listData.files.length > 0) {
      const foundId = listData.files[0].id;
      knownRootFolderIds.set(key, foundId);
      return foundId;
    }

    const createRes = await driveFetch(`${DRIVE_API}/files?fields=id`, accessToken, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: folderName,
        mimeType: FOLDER_MIME,
        parents: ['root'],
      }),
    });
    const created = (await createRes.json()) as { id: string };
    knownRootFolderIds.set(key, created.id);
    return created.id;
  })();

  pendingRootFolderRequests.set(key, run);
  try {
    return await run;
  } finally {
    pendingRootFolderRequests.delete(key);
  }
}

/**
 * Lists all Project subfolders inside the top-level Carnatic Notation Studio folder.
 */
export async function listProjects(
  accessToken: string,
  rootFolderId: string,
): Promise<DriveProject[]> {
  const q = `'${escapeDriveQuery(rootFolderId)}' in parents and trashed=false and mimeType='${FOLDER_MIME}'`;
  const fields = 'files(id,name,modifiedTime,appProperties)';
  const url = `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent(fields)}&orderBy=modifiedTime desc&pageSize=100`;
  const res = await driveFetch(url, accessToken);
  const data = (await res.json()) as { files?: DriveProject[] };
  return data.files || [];
}

/**
 * Creates a new Project subfolder inside the top-level folder and writes `score.json` inside it.
 */
export async function createProject(
  accessToken: string,
  rootFolderId: string,
  projectName: string,
  score: CarnaticScore,
): Promise<DriveProject> {
  const cleanName = projectName.trim();
  if (!cleanName) {
    throw new Error('Project name is required.');
  }

  const appProps = buildAppProperties(score);
  const folderFields = 'id,name,modifiedTime,appProperties';
  const folderRes = await driveFetch(
    `${DRIVE_API}/files?fields=${encodeURIComponent(folderFields)}`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: cleanName,
        mimeType: FOLDER_MIME,
        parents: [rootFolderId],
        appProperties: appProps,
      }),
    },
  );
  const projectFolder = (await folderRes.json()) as DriveProject;

  const fileMetadata = {
    name: SCORE_FILENAME,
    mimeType: 'application/json',
    parents: [projectFolder.id],
    appProperties: appProps,
  };
  const { body, contentType } = buildMultipartBody(fileMetadata, JSON.stringify(score, null, 1));
  const uploadUrl = `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id,modifiedTime`;
  const fileRes = await driveFetch(uploadUrl, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body,
  });
  const scoreFile = (await fileRes.json()) as { id: string; modifiedTime?: string };

  return {
    ...projectFolder,
    modifiedTime: scoreFile.modifiedTime || projectFolder.modifiedTime,
    scoreFileId: scoreFile.id,
  };
}

/**
 * Finds and reads `score.json` (or fallback `.json`) inside an existing Project folder.
 */
export async function openProject(
  accessToken: string,
  projectFolderId: string,
): Promise<{ score: CarnaticScore; scoreFileId: string; migrated: boolean }> {
  const q = `'${escapeDriveQuery(projectFolderId)}' in parents and trashed=false and mimeType!='${FOLDER_MIME}'`;
  const listUrl = `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,name,mimeType)&orderBy=modifiedTime desc&pageSize=50`;
  const listRes = await driveFetch(listUrl, accessToken);
  const listData = (await listRes.json()) as {
    files?: Array<{ id: string; name: string; mimeType?: string }>;
  };
  const files = listData.files || [];

  const target =
    files.find((f) => f.name.toLowerCase() === SCORE_FILENAME) ||
    files.find((f) => f.name.toLowerCase().endsWith('.json') || f.mimeType === 'application/json');

  if (!target) {
    throw new Error('This project folder does not contain a score.json file.');
  }

  const readUrl = `${DRIVE_API}/files/${encodeURIComponent(target.id)}?alt=media`;
  const readRes = await driveFetch(readUrl, accessToken);
  const text = await readRes.text();
  const { score, migrated } = parseScoreJsonWithMigration(text);
  return {
    score,
    scoreFileId: target.id,
    migrated,
  };
}

/**
 * Checks whether a Drive file or folder still exists and is not in Trash.
 */
async function isDriveItemActive(accessToken: string, itemId: string): Promise<boolean> {
  try {
    const url = `${DRIVE_API}/files/${encodeURIComponent(itemId)}?fields=id,trashed`;
    const res = await driveFetch(url, accessToken);
    const data = (await res.json()) as { id?: string; trashed?: boolean };
    return Boolean(data.id && !data.trashed);
  } catch (err) {
    if (err instanceof DriveApiError && err.status === 404) {
      return false;
    }
    throw err;
  }
}

/**
 * Updates `score.json` inside a Project folder (creating it if missing) and syncs
 * the project folder's `appProperties` metadata.
 *
 * If the underlying Project folder (or top-level root folder) was deleted or trashed
 * directly in Google Drive, automatically recreates the folder hierarchy and saves
 * a fresh project with the same name.
 */
export async function saveProjectScore(
  accessToken: string,
  project: DriveProject,
  score: CarnaticScore,
  rootFolderName = getDefaultDriveFolderName(),
): Promise<SaveProjectResult> {
  const recreate = async (): Promise<SaveProjectResult> => {
    const liveRootId = await ensureRootFolder(accessToken, rootFolderName);
    const recreated = await createProject(accessToken, liveRootId, project.name, score);
    return { project: recreated, recreated: true, rootFolderId: liveRootId };
  };

  // Detect if the project folder (or its parent top-level folder) was deleted or trashed in Drive
  const folderAlive = await isDriveItemActive(accessToken, project.id);
  if (!folderAlive) {
    return recreate();
  }

  const appProps = buildAppProperties(score);
  const jsonContent = JSON.stringify(score, null, 1);

  let scoreFileId = project.scoreFileId;
  let modifiedTime = project.modifiedTime;
  let needsCreateFile = !scoreFileId;

  if (scoreFileId) {
    try {
      const { body, contentType } = buildMultipartBody({ appProperties: appProps }, jsonContent);
      const url = `${DRIVE_UPLOAD_API}/files/${encodeURIComponent(scoreFileId)}?uploadType=multipart&fields=id,modifiedTime,trashed`;
      const res = await driveFetch(url, accessToken, {
        method: 'PATCH',
        headers: { 'Content-Type': contentType },
        body,
      });
      const updatedFile = (await res.json()) as {
        id: string;
        modifiedTime?: string;
        trashed?: boolean;
      };
      if (updatedFile.trashed) {
        // score.json itself was moved to Trash in Drive; create a live one inside the project folder
        needsCreateFile = true;
      } else {
        modifiedTime = updatedFile.modifiedTime || modifiedTime;
      }
    } catch (err) {
      if (err instanceof DriveApiError && err.status === 404) {
        needsCreateFile = true;
      } else {
        throw err;
      }
    }
  }

  if (needsCreateFile) {
    try {
      const { body, contentType } = buildMultipartBody(
        {
          name: SCORE_FILENAME,
          mimeType: 'application/json',
          parents: [project.id],
          appProperties: appProps,
        },
        jsonContent,
      );
      const url = `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id,modifiedTime`;
      const res = await driveFetch(url, accessToken, {
        method: 'POST',
        headers: { 'Content-Type': contentType },
        body,
      });
      const createdFile = (await res.json()) as { id: string; modifiedTime?: string };
      scoreFileId = createdFile.id;
      modifiedTime = createdFile.modifiedTime || modifiedTime;
    } catch (err) {
      if (err instanceof DriveApiError && err.status === 404) {
        return recreate();
      }
      throw err;
    }
  }

  // Keep project folder metadata (title/raga/tala) in sync for sidebar display
  try {
    const folderFields = 'id,name,modifiedTime,appProperties';
    const folderRes = await driveFetch(
      `${DRIVE_API}/files/${encodeURIComponent(project.id)}?fields=${encodeURIComponent(folderFields)}`,
      accessToken,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appProperties: appProps }),
      },
    );
    const updatedFolder = (await folderRes.json()) as DriveProject;

    return {
      project: {
        ...updatedFolder,
        modifiedTime: modifiedTime || updatedFolder.modifiedTime,
        scoreFileId,
      },
      recreated: false,
    };
  } catch (err) {
    if (err instanceof DriveApiError && err.status === 404) {
      return recreate();
    }
    throw err;
  }
}

export async function renameProject(
  accessToken: string,
  projectFolderId: string,
  newName: string,
): Promise<DriveProject> {
  const cleanName = newName.trim();
  if (!cleanName) throw new Error('Project name cannot be empty.');

  const fields = 'id,name,modifiedTime,appProperties';
  const url = `${DRIVE_API}/files/${encodeURIComponent(projectFolderId)}?fields=${encodeURIComponent(fields)}`;
  const res = await driveFetch(url, accessToken, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: cleanName }),
  });
  return (await res.json()) as DriveProject;
}

export async function trashProject(accessToken: string, projectFolderId: string): Promise<void> {
  const url = `${DRIVE_API}/files/${encodeURIComponent(projectFolderId)}`;
  await driveFetch(url, accessToken, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trashed: true }),
  });
}

/**
 * Lists existing non-trashed PDF files inside the active Project folder (or top-level
 * app folder if no project is active) so the user can pick a filename or overwrite one.
 */
export async function listProjectPdfs(
  accessToken: string,
  options: {
    project?: DriveProject | null;
    rootFolderName?: string;
  } = {},
): Promise<{ files: DrivePdfFile[]; folderPath: string }> {
  const rootName = options.rootFolderName || getDefaultDriveFolderName();
  let targetParentId: string;
  let folderPath: string;

  if (options.project && (await isDriveItemActive(accessToken, options.project.id))) {
    targetParentId = options.project.id;
    folderPath = `${rootName}/${options.project.name}`;
  } else {
    targetParentId = await ensureRootFolder(accessToken, rootName);
    folderPath = rootName;
  }

  const q = `'${escapeDriveQuery(targetParentId)}' in parents and mimeType='application/pdf' and trashed=false`;
  const fields = 'files(id,name,modifiedTime,webViewLink)';
  const url = `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent(fields)}&orderBy=modifiedTime desc&pageSize=100`;
  const res = await driveFetch(url, accessToken);
  const data = (await res.json()) as { files?: DrivePdfFile[] };
  return { files: data.files || [], folderPath };
}

/**
 * Saves a rendered PDF Blob directly into the active Project folder in Google Drive
 * (or into the top-level `Carnatic Notation Studio` folder if working on an unsaved draft).
 *
 * When `existingFileId` is provided (or a non-trashed PDF with the same filename already
 * exists in that folder), updates it in place via PATCH instead of creating duplicates.
 */
export async function savePdfToDrive(
  accessToken: string,
  pdfBlob: Blob,
  filename: string,
  options: {
    project?: DriveProject | null;
    rootFolderName?: string;
    existingFileId?: string;
  } = {},
): Promise<SavedDrivePdfResult> {
  const trimmed = filename.trim();
  const cleanName = trimmed.toLowerCase().endsWith('.pdf') ? trimmed : `${trimmed}.pdf`;
  const rootName = options.rootFolderName || getDefaultDriveFolderName();

  let targetParentId: string;
  let folderPath: string;

  if (options.project && (await isDriveItemActive(accessToken, options.project.id))) {
    targetParentId = options.project.id;
    folderPath = `${rootName}/${options.project.name}`;
  } else {
    targetParentId = await ensureRootFolder(accessToken, rootName);
    folderPath = rootName;
  }

  let overwriteId = options.existingFileId;
  if (!overwriteId) {
    // Check if a PDF with the exact same name already exists in the target folder
    const q = `'${escapeDriveQuery(targetParentId)}' in parents and name='${escapeDriveQuery(cleanName)}' and trashed=false`;
    const listUrl = `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=5`;
    const listRes = await driveFetch(listUrl, accessToken);
    const listData = (await listRes.json()) as { files?: Array<{ id: string; name: string }> };
    overwriteId = listData.files?.[0]?.id;
  }

  const fields = 'id,name,webViewLink,modifiedTime';
  if (overwriteId) {
    const { body, contentType } = buildBinaryMultipartBody({ name: cleanName }, pdfBlob);
    const patchUrl = `${DRIVE_UPLOAD_API}/files/${encodeURIComponent(overwriteId)}?uploadType=multipart&fields=${encodeURIComponent(fields)}`;
    const res = await driveFetch(patchUrl, accessToken, {
      method: 'PATCH',
      headers: { 'Content-Type': contentType },
      body,
    });
    const saved = (await res.json()) as {
      id: string;
      name: string;
      webViewLink?: string;
      modifiedTime?: string;
    };
    return { ...saved, updated: true, folderPath };
  }

  const { body, contentType } = buildBinaryMultipartBody(
    {
      name: cleanName,
      mimeType: 'application/pdf',
      parents: [targetParentId],
    },
    pdfBlob,
  );
  const createUrl = `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=${encodeURIComponent(fields)}`;
  const res = await driveFetch(createUrl, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body,
  });
  const saved = (await res.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
    modifiedTime?: string;
  };
  return { ...saved, updated: false, folderPath };
}
