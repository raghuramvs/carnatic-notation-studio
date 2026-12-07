import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAMPLE_SCORE } from '../data/sampleScore';
import {
  _resetDriveCachesForTests,
  ensureRootFolder,
  listProjectPdfs,
  savePdfToDrive,
  saveProjectScore,
  type DriveProject,
} from './googleDrive';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('googleDrive saveProjectScore recovery', () => {
  beforeEach(() => {
    _resetDriveCachesForTests();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('recreates the project folder when the existing folder returns 404', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method || 'GET';

      // 1. Check existing project folder -> 404 (permanently deleted)
      if (method === 'GET' && url.includes('/files/old-proj-id?fields=id,trashed')) {
        return jsonResponse({ error: { message: 'File not found' } }, 404);
      }
      // 2. ensureRootFolder -> finds existing root folder
      if (method === 'GET' && url.includes('Carnatic%20Notation%20Studio')) {
        return jsonResponse({ files: [{ id: 'root-1', name: 'Carnatic Notation Studio' }] });
      }
      // 3. createProject -> create project folder
      if (method === 'POST' && url.includes('/drive/v3/files?fields=')) {
        return jsonResponse({
          id: 'new-proj-id',
          name: 'Sadāśiva Ninnē',
          modifiedTime: '2026-12-07T00:00:00Z',
        });
      }
      // 4. createProject -> upload score.json
      if (method === 'POST' && url.includes('/upload/drive/v3/files?uploadType=multipart')) {
        return jsonResponse({
          id: 'new-score-file-id',
          modifiedTime: '2026-12-07T00:00:01Z',
        });
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    vi.stubGlobal('fetch', fetchMock);

    const oldProject: DriveProject = {
      id: 'old-proj-id',
      name: 'Sadāśiva Ninnē',
      scoreFileId: 'old-score-id',
    };

    const result = await saveProjectScore(
      'fake-token',
      oldProject,
      SAMPLE_SCORE,
      'Carnatic Notation Studio',
    );

    expect(result.recreated).toBe(true);
    expect(result.rootFolderId).toBe('root-1');
    expect(result.project.id).toBe('new-proj-id');
    expect(result.project.scoreFileId).toBe('new-score-file-id');
  });

  it('recreates the project folder when the existing folder is trashed in Drive', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method || 'GET';

      if (method === 'GET' && url.includes('/files/trashed-proj?fields=id,trashed')) {
        return jsonResponse({ id: 'trashed-proj', trashed: true });
      }
      if (method === 'GET' && url.includes('Carnatic%20Notation%20Studio')) {
        return jsonResponse({ files: [] }); // even root folder was trashed -> recreate root too
      }
      if (method === 'POST' && url.endsWith('/drive/v3/files?fields=id')) {
        return jsonResponse({ id: 'fresh-root-id' });
      }
      if (method === 'POST' && url.includes('/drive/v3/files?fields=')) {
        return jsonResponse({ id: 'fresh-proj-id', name: 'My Krithi' });
      }
      if (method === 'POST' && url.includes('/upload/drive/v3/files?uploadType=multipart')) {
        return jsonResponse({ id: 'fresh-score-id', modifiedTime: '2026-12-07T00:01:00Z' });
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    vi.stubGlobal('fetch', fetchMock);

    const result = await saveProjectScore(
      'fake-token',
      { id: 'trashed-proj', name: 'My Krithi', scoreFileId: 'old-score' },
      SAMPLE_SCORE,
      'Carnatic Notation Studio',
    );

    expect(result.recreated).toBe(true);
    expect(result.rootFolderId).toBe('fresh-root-id');
    expect(result.project.id).toBe('fresh-proj-id');
  });

  it('recreates score.json inside the live project folder if only score.json was deleted', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method || 'GET';

      if (method === 'GET' && url.includes('/files/live-proj?fields=id,trashed')) {
        return jsonResponse({ id: 'live-proj', trashed: false });
      }
      if (method === 'PATCH' && url.includes('/upload/drive/v3/files/deleted-score')) {
        return jsonResponse({ error: { message: 'Not found' } }, 404);
      }
      if (method === 'POST' && url.includes('/upload/drive/v3/files?uploadType=multipart')) {
        return jsonResponse({ id: 'recreated-score-id', modifiedTime: '2026-12-07T00:02:00Z' });
      }
      if (method === 'PATCH' && url.includes('/drive/v3/files/live-proj?fields=')) {
        return jsonResponse({ id: 'live-proj', name: 'My Krithi' });
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    vi.stubGlobal('fetch', fetchMock);

    const result = await saveProjectScore(
      'fake-token',
      { id: 'live-proj', name: 'My Krithi', scoreFileId: 'deleted-score' },
      SAMPLE_SCORE,
      'Carnatic Notation Studio',
    );

    expect(result.recreated).toBe(false);
    expect(result.project.id).toBe('live-proj');
    expect(result.project.scoreFileId).toBe('recreated-score-id');
  });

  it('deduplicates concurrent ensureRootFolder calls so only one top-level folder is created', async () => {
    let createCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method || 'GET';

      if (method === 'GET' && url.includes('Carnatic%20Notation%20Studio')) {
        await new Promise((r) => setTimeout(r, 15));
        return jsonResponse({ files: [] });
      }
      if (method === 'POST' && url.endsWith('/drive/v3/files?fields=id')) {
        createCalls += 1;
        return jsonResponse({ id: `root-${createCalls}` });
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    vi.stubGlobal('fetch', fetchMock);

    const [id1, id2] = await Promise.all([
      ensureRootFolder('fake-token', 'Carnatic Notation Studio'),
      ensureRootFolder('fake-token', 'Carnatic Notation Studio'),
    ]);

    expect(createCalls).toBe(1);
    expect(id1).toBe('root-1');
    expect(id2).toBe('root-1');
  });

  it('reuses recently created root folder via strongly-consistent GET even before Drive search indexes it', async () => {
    let createCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method || 'GET';

      if (method === 'GET' && url.includes('Carnatic%20Notation%20Studio')) {
        // Simulate Drive search index lag still returning empty
        return jsonResponse({ files: [] });
      }
      if (method === 'POST' && url.endsWith('/drive/v3/files?fields=id')) {
        createCalls += 1;
        return jsonResponse({ id: 'root-only-once' });
      }
      if (method === 'GET' && url.includes('/files/root-only-once?fields=id,trashed')) {
        return jsonResponse({ id: 'root-only-once', trashed: false });
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    vi.stubGlobal('fetch', fetchMock);

    const first = await ensureRootFolder('fake-token', 'Carnatic Notation Studio');
    const second = await ensureRootFolder('fake-token', 'Carnatic Notation Studio');

    expect(createCalls).toBe(1);
    expect(first).toBe('root-only-once');
    expect(second).toBe('root-only-once');
  });

  it('uploads a new PDF inside the active project folder and updates it in place on re-save', async () => {
    let existingId: string | null = null;
    const methods: string[] = [];

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method || 'GET';

      if (method === 'GET' && url.includes('/files/proj-42?fields=id,trashed')) {
        return jsonResponse({ id: 'proj-42', trashed: false });
      }
      if (method === 'GET' && url.includes('vatapi.pdf')) {
        return jsonResponse({ files: existingId ? [{ id: existingId, name: 'vatapi.pdf' }] : [] });
      }
      if (method === 'POST' && url.includes('/upload/drive/v3/files?uploadType=multipart')) {
        methods.push('POST');
        existingId = 'pdf-file-1';
        return jsonResponse({
          id: 'pdf-file-1',
          name: 'vatapi.pdf',
          webViewLink: 'https://drive.google.com/file/d/pdf-file-1/view',
        });
      }
      if (method === 'PATCH' && url.includes('/upload/drive/v3/files/pdf-file-1')) {
        methods.push('PATCH');
        return jsonResponse({
          id: 'pdf-file-1',
          name: 'vatapi.pdf',
          webViewLink: 'https://drive.google.com/file/d/pdf-file-1/view',
        });
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    vi.stubGlobal('fetch', fetchMock);

    const project: DriveProject = { id: 'proj-42', name: 'Vātāpi' };
    const blob = new Blob(['%PDF-1.4 fake'], { type: 'application/pdf' });

    const first = await savePdfToDrive('fake-token', blob, 'vatapi.pdf', {
      project,
      rootFolderName: 'Carnatic Notation Studio',
    });
    expect(first.updated).toBe(false);
    expect(first.folderPath).toBe('Carnatic Notation Studio/Vātāpi');
    expect(first.webViewLink).toContain('pdf-file-1');

    const second = await savePdfToDrive('fake-token', blob, 'vatapi.pdf', {
      project,
      rootFolderName: 'Carnatic Notation Studio',
    });
    expect(second.updated).toBe(true);
    expect(second.id).toBe('pdf-file-1');
    expect(methods).toEqual(['POST', 'PATCH']);

    // Also test explicit existingFileId overwrite (skips redundant search)
    const third = await savePdfToDrive('fake-token', blob, 'vatapi.pdf', {
      project,
      rootFolderName: 'Carnatic Notation Studio',
      existingFileId: 'pdf-file-1',
    });
    expect(third.updated).toBe(true);
    expect(third.id).toBe('pdf-file-1');
  });

  it('lists existing PDFs inside the active project folder', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method || 'GET';

      if (method === 'GET' && url.includes('/files/proj-42?fields=id,trashed')) {
        return jsonResponse({ id: 'proj-42', trashed: false });
      }
      if (method === 'GET' && url.includes('application%2Fpdf')) {
        return jsonResponse({
          files: [
            { id: 'pdf-1', name: 'vatapi.pdf', modifiedTime: '2026-12-07T10:00:00Z' },
            { id: 'pdf-2', name: 'vatapi-kn.pdf', modifiedTime: '2026-12-07T09:00:00Z' },
          ],
        });
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    });

    vi.stubGlobal('fetch', fetchMock);

    const res = await listProjectPdfs('fake-token', {
      project: { id: 'proj-42', name: 'Vātāpi' },
      rootFolderName: 'Carnatic Notation Studio',
    });
    expect(res.folderPath).toBe('Carnatic Notation Studio/Vātāpi');
    expect(res.files.map((f) => f.name)).toEqual(['vatapi.pdf', 'vatapi-kn.pdf']);
  });
});
