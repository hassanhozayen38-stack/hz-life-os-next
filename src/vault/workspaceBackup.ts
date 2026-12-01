import type { JournalPhoto } from '../types/lifeos';
import { decodeRecord, encodeRecord, indexFiles, type VaultFile } from './markdown';

export type BackupPhoto = { id: string; dataUrl: string; label: string };

const driveRef = /^[A-Za-z0-9_-]{12,150}$/;
const photoData = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

function journalPhotos(file: VaultFile): JournalPhoto[] {
  const { kind, record } = decodeRecord(file);
  return kind === 'journalEntries' ? record.photos as JournalPhoto[] : [];
}

export function workspacePhotoReferences(files: VaultFile[]) {
  const refs = new Map<string, string>();
  for (const file of files) for (const photo of journalPhotos(file)) {
    if (photo?.driveFileId && driveRef.test(photo.driveFileId)) refs.set(photo.driveFileId, photo.label);
  }
  return refs;
}

export function parseWorkspaceBackup(text: string) {
  const data = JSON.parse(text);
  if (!['hz-markdown-backup-v1', 'hz-workspace-backup-v2'].includes(data?.format) || !Array.isArray(data.files)) {
    throw new Error('ملف النسخة الاحتياطية غير صالح');
  }
  const files = data.files as VaultFile[];
  indexFiles(files);
  if (data.format === 'hz-markdown-backup-v1') return { files, photos: [] as BackupPhoto[] };
  const refs = workspacePhotoReferences(files);
  const photos = data.photos as BackupPhoto[];
  if (!Array.isArray(photos) || photos.length !== refs.size || new Set(photos.map(photo => photo?.id)).size !== refs.size ||
      photos.some(photo => !photo || !refs.has(photo.id) || typeof photo.label !== 'string' ||
        typeof photo.dataUrl !== 'string' || photo.dataUrl.length > 2_800_035 || !photoData.test(photo.dataUrl))) {
    throw new Error('مرفقات النسخة الاحتياطية غير صالحة أو ناقصة');
  }
  return { files, photos };
}

export function replaceWorkspacePhotos(files: VaultFile[], moved: ReadonlyMap<string, string>) {
  return files.map(file => {
    const photos = journalPhotos(file);
    if (!photos.some(photo => photo?.driveFileId && moved.has(photo.driveFileId))) return file;
    const { kind, record } = decodeRecord(file);
    if (kind !== 'journalEntries') return file;
    return encodeRecord(kind, { ...record, photos: photos.map(photo => {
      const id = photo?.driveFileId && moved.get(photo.driveFileId);
      return id ? { ...photo, driveFileId: id } : photo;
    }) }, file.path);
  });
}
