import {
  buildRfc2822EmailRaw,
  CalendarEventDraft,
  extractGoogleDocId,
  SlideDraft,
} from '../utils/workspaceBuilders';

export class WorkspaceApiError extends Error {
  status: number;
  requiresReauth: boolean;

  constructor(message: string, status: number, requiresReauth = false) {
    super(message);
    this.name = 'WorkspaceApiError';
    this.status = status;
    this.requiresReauth = requiresReauth;
  }
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
  ownerName?: string;
}

export interface CreatedGoogleDoc {
  documentId: string;
  title: string;
  webViewLink: string;
}

export interface GoogleDocSummary {
  documentId: string;
  title: string;
  textPreview: string;
  webViewLink: string;
}

export interface CreatedSlidesDeck {
  presentationId: string;
  title: string;
  slideCount: number;
  webViewLink: string;
}

export interface GoogleCalendarEventItem {
  id: string;
  summary: string;
  startLabel: string;
  htmlLink?: string;
  description?: string;
}

export interface CreatedGmailResult {
  id: string;
  mode: 'draft' | 'sent';
  to: string;
  subject: string;
}

async function parseGoogleJson<T>(res: Response, serviceLabel: string): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string; status?: string };
  };
  if (!res.ok) {
    const msg = data?.error?.message || `${serviceLabel} API error (${res.status})`;
    const requiresReauth =
      res.status === 401 ||
      (res.status === 403 && /insufficient|scope|permission|auth/i.test(msg));
    throw new WorkspaceApiError(msg, res.status, requiresReauth);
  }
  return data as T;
}

/* -------------------------------------------------------------------------- */
/* Google Drive API (v3)                                                      */
/* -------------------------------------------------------------------------- */

export async function listDriveFiles(
  accessToken: string,
  options?: {
    search?: string;
    mimeFilter?: 'all' | 'folder' | 'doc' | 'slides' | 'sheet';
    pageSize?: number;
  }
): Promise<DriveFileItem[]> {
  const clauses: string[] = ['trashed = false'];
  if (options?.search?.trim()) {
    const escaped = options.search.trim().replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    clauses.push(`name contains '${escaped}'`);
  }
  if (options?.mimeFilter && options.mimeFilter !== 'all') {
    const mimeMap = {
      folder: 'application/vnd.google-apps.folder',
      doc: 'application/vnd.google-apps.document',
      slides: 'application/vnd.google-apps.presentation',
      sheet: 'application/vnd.google-apps.spreadsheet',
    };
    clauses.push(`mimeType = '${mimeMap[options.mimeFilter]}'`);
  }

  const params = new URLSearchParams({
    q: clauses.join(' and '),
    pageSize: String(options?.pageSize ?? 24),
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink,owners(displayName))',
  });

  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const data = await parseGoogleJson<{
    files?: Array<{
      id: string;
      name: string;
      mimeType: string;
      modifiedTime?: string;
      webViewLink?: string;
      owners?: Array<{ displayName?: string }>;
    }>;
  }>(res, 'Google Drive');

  return (data.files || []).map((f) => ({
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    modifiedTime: f.modifiedTime,
    webViewLink: f.webViewLink,
    ownerName: f.owners?.[0]?.displayName,
  }));
}

export async function createDriveFolder(
  accessToken: string,
  name: string,
  parentId?: string
): Promise<DriveFileItem> {
  const body: Record<string, unknown> = {
    name: name.trim().slice(0, 140),
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) {
    body.parents = [parentId];
  }

  const res = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType,modifiedTime,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );

  return parseGoogleJson<DriveFileItem>(res, 'Google Drive');
}

export async function provisionProjectDriveFolderKit(
  accessToken: string,
  projectName: string,
  clientName: string
): Promise<{ rootFolder: DriveFileItem; subfolders: DriveFileItem[] }> {
  const rootFolder = await createDriveFolder(
    accessToken,
    `${clientName} — ${projectName} (ERP Hub)`
  );
  const subfolderNames = [
    '01_Charters_&_SOPs',
    '02_Marketing_&_Creative_Assets',
    '03_Client_Decks_&_Reports',
  ];
  const subfolders = await Promise.all(
    subfolderNames.map((sub) => createDriveFolder(accessToken, sub, rootFolder.id))
  );
  return { rootFolder, subfolders };
}

export async function trashDriveFile(accessToken: string, fileId: string): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ trashed: true }),
    }
  );
  await parseGoogleJson(res, 'Google Drive');
}

export async function moveDriveFileToFolder(
  accessToken: string,
  fileId: string,
  folderId: string
): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?addParents=${encodeURIComponent(folderId)}&fields=id,parents`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    }
  );
  await parseGoogleJson(res, 'Google Drive');
}

/* -------------------------------------------------------------------------- */
/* Google Docs API (v1)                                                       */
/* -------------------------------------------------------------------------- */

export async function createGoogleDoc(
  accessToken: string,
  title: string,
  bodyText: string,
  parentFolderId?: string
): Promise<CreatedGoogleDoc> {
  const createRes = await fetch('https://docs.googleapis.com/v1/documents', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title: title.trim().slice(0, 160) }),
  });

  const created = await parseGoogleJson<{ documentId: string; title: string }>(
    createRes,
    'Google Docs'
  );

  if (bodyText.trim()) {
    const updateRes = await fetch(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(created.documentId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: [
            {
              insertText: {
                location: { index: 1 },
                text: bodyText,
              },
            },
          ],
        }),
      }
    );
    await parseGoogleJson(updateRes, 'Google Docs');
  }

  if (parentFolderId) {
    await moveDriveFileToFolder(accessToken, created.documentId, parentFolderId).catch(() => {});
  }

  return {
    documentId: created.documentId,
    title: created.title || title,
    webViewLink: `https://docs.google.com/document/d/${created.documentId}/edit`,
  };
}

export async function readGoogleDocSummary(
  accessToken: string,
  docUrlOrId: string
): Promise<GoogleDocSummary> {
  const documentId = extractGoogleDocId(docUrlOrId);
  const res = await fetch(
    `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  const data = await parseGoogleJson<{
    documentId: string;
    title?: string;
    body?: {
      content?: Array<{
        paragraph?: {
          elements?: Array<{ textRun?: { content?: string } }>;
        };
      }>;
    };
  }>(res, 'Google Docs');

  const chunks: string[] = [];
  for (const block of data.body?.content || []) {
    for (const el of block.paragraph?.elements || []) {
      if (el.textRun?.content) chunks.push(el.textRun.content);
    }
  }

  return {
    documentId: data.documentId,
    title: data.title || 'Untitled Document',
    textPreview: chunks.join('').trim().slice(0, 1800) || '(Document currently has no body text)',
    webViewLink: `https://docs.google.com/document/d/${data.documentId}/edit`,
  };
}

/* -------------------------------------------------------------------------- */
/* Google Slides API (v1)                                                     */
/* -------------------------------------------------------------------------- */

export async function createGoogleSlidesDeck(
  accessToken: string,
  title: string,
  slides: SlideDraft[],
  parentFolderId?: string
): Promise<CreatedSlidesDeck> {
  const createRes = await fetch('https://slides.googleapis.com/v1/presentations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title: title.trim().slice(0, 160) }),
  });

  const created = await parseGoogleJson<{
    presentationId: string;
    title?: string;
    slides?: Array<{ objectId: string }>;
  }>(createRes, 'Google Slides');

  const defaultSlideId = created.slides?.[0]?.objectId;
  const requests: Array<Record<string, unknown>> = [];

  slides.forEach((slide, idx) => {
    const slideId = `erp_slide_${idx}_${Date.now().toString(36)}`;
    const titleObjId = `erp_title_${idx}_${Date.now().toString(36)}`;
    const bodyObjId = `erp_body_${idx}_${Date.now().toString(36)}`;
    const isCover = idx === 0;

    requests.push({
      createSlide: {
        objectId: slideId,
        insertionIndex: idx,
        slideLayoutReference: {
          predefinedLayout: isCover ? 'TITLE' : 'TITLE_AND_BODY',
        },
        placeholderIdMappings: [
          {
            layoutPlaceholder: {
              type: isCover ? 'CENTERED_TITLE' : 'TITLE',
              index: 0,
            },
            objectId: titleObjId,
          },
          {
            layoutPlaceholder: {
              type: isCover ? 'SUBTITLE' : 'BODY',
              index: 0,
            },
            objectId: bodyObjId,
          },
        ],
      },
    });

    requests.push({
      insertText: {
        objectId: titleObjId,
        text: slide.title,
      },
    });

    const bodyLines = isCover
      ? [slide.subtitle || '', '', ...slide.bullets.map((b) => `• ${b}`)]
          .filter((l, i, arr) => l || (i > 0 && arr[i - 1]))
          .join('\n')
      : slide.bullets.map((b) => `• ${b}`).join('\n');

    if (bodyLines.trim()) {
      requests.push({
        insertText: {
          objectId: bodyObjId,
          text: bodyLines,
        },
      });
    }
  });

  if (defaultSlideId && slides.length > 0) {
    requests.push({
      deleteObject: {
        objectId: defaultSlideId,
      },
    });
  }

  if (requests.length > 0) {
    const batchRes = await fetch(
      `https://slides.googleapis.com/v1/presentations/${encodeURIComponent(created.presentationId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requests }),
      }
    );
    await parseGoogleJson(batchRes, 'Google Slides');
  }

  if (parentFolderId) {
    await moveDriveFileToFolder(accessToken, created.presentationId, parentFolderId).catch(
      () => {}
    );
  }

  return {
    presentationId: created.presentationId,
    title: created.title || title,
    slideCount: slides.length,
    webViewLink: `https://docs.google.com/presentation/d/${created.presentationId}/edit`,
  };
}

/* -------------------------------------------------------------------------- */
/* Google Calendar API (v3)                                                   */
/* -------------------------------------------------------------------------- */

export async function listUpcomingCalendarEvents(
  accessToken: string,
  maxResults = 12
): Promise<GoogleCalendarEventItem[]> {
  const params = new URLSearchParams({
    timeMin: new Date().toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: String(maxResults),
  });

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  const data = await parseGoogleJson<{
    items?: Array<{
      id: string;
      summary?: string;
      description?: string;
      htmlLink?: string;
      start?: { date?: string; dateTime?: string };
    }>;
  }>(res, 'Google Calendar');

  return (data.items || []).map((ev) => ({
    id: ev.id,
    summary: ev.summary || '(Untitled Event)',
    startLabel: ev.start?.date || (ev.start?.dateTime ? ev.start.dateTime.slice(0, 16).replace('T', ' ') : 'Scheduled'),
    htmlLink: ev.htmlLink,
    description: ev.description,
  }));
}

export async function createCalendarEvent(
  accessToken: string,
  draft: CalendarEventDraft
): Promise<GoogleCalendarEventItem> {
  const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      summary: draft.summary,
      description: draft.description,
      start: { date: draft.startDate },
      end: { date: draft.endDate },
    }),
  });

  const created = await parseGoogleJson<{
    id: string;
    summary?: string;
    htmlLink?: string;
    description?: string;
    start?: { date?: string };
  }>(res, 'Google Calendar');

  return {
    id: created.id,
    summary: created.summary || draft.summary,
    startLabel: created.start?.date || draft.startDate,
    htmlLink: created.htmlLink,
    description: created.description,
  };
}

export async function deleteCalendarEvent(accessToken: string, eventId: string): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok && res.status !== 204) {
    await parseGoogleJson(res, 'Google Calendar');
  }
}

/* -------------------------------------------------------------------------- */
/* Gmail API (v1)                                                             */
/* -------------------------------------------------------------------------- */

export async function createGmailDraft(
  accessToken: string,
  input: { to: string; subject: string; body: string }
): Promise<CreatedGmailResult> {
  const raw = buildRfc2822EmailRaw(input);
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/drafts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ message: { raw } }),
  });

  const data = await parseGoogleJson<{ id: string }>(res, 'Gmail');
  return {
    id: data.id,
    mode: 'draft',
    to: input.to.trim(),
    subject: input.subject.trim(),
  };
}

export async function sendGmailMessage(
  accessToken: string,
  input: { to: string; subject: string; body: string }
): Promise<CreatedGmailResult> {
  const raw = buildRfc2822EmailRaw(input);
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });

  const data = await parseGoogleJson<{ id: string }>(res, 'Gmail');
  return {
    id: data.id,
    mode: 'sent',
    to: input.to.trim(),
    subject: input.subject.trim(),
  };
}
