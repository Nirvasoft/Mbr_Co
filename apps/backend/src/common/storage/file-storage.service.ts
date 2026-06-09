import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

// ============================================================
// File Storage Service — local disk with S3/DO-Spaces-ready interface
// ============================================================

export interface StorageFile {
  fileKey:  string;    // Storage-agnostic key (relative path or S3 key)
  fileName: string;
  mimeType: string;
  fileSize: number;
  url:      string;    // Accessible URL / presigned URL
}

const UPLOAD_DIR = process.env.UPLOAD_DIR ?? path.join(process.cwd(), 'uploads');

class FileStorageService {
  constructor() {
    // Ensure upload directory exists on startup
    if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }

  /**
   * Save a file buffer to local disk.
   * Replace this method body with S3/DO Spaces SDK call when upgrading to cloud storage.
   */
  async save(
    buffer: Buffer,
    originalName: string,
    mimeType: string,
    folder = 'documents',
  ): Promise<StorageFile> {
    const ext = path.extname(originalName);
    const hash = crypto.randomBytes(12).toString('hex');
    const fileName = `${Date.now()}-${hash}${ext}`;
    const fileKey  = `${folder}/${fileName}`;
    const fullPath = path.join(UPLOAD_DIR, folder, fileName);

    // Ensure sub-folder exists
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, buffer);

    return {
      fileKey,
      fileName: originalName,
      mimeType,
      fileSize: buffer.length,
      url: `/api/v1/files/${fileKey}`,  // served by Express static or a dedicated route
    };
  }

  /**
   * Read a file by key.
   * Replace with S3 getObject when upgrading to cloud storage.
   */
  read(fileKey: string): Buffer {
    const fullPath = path.join(UPLOAD_DIR, fileKey);
    if (!fs.existsSync(fullPath)) throw Object.assign(new Error('File not found'), { statusCode: 404, code: 'FILE_NOT_FOUND' });
    return fs.readFileSync(fullPath);
  }

  /**
   * Delete a file by key.
   * Replace with S3 deleteObject when upgrading to cloud storage.
   */
  delete(fileKey: string): void {
    const fullPath = path.join(UPLOAD_DIR, fileKey);
    if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
  }

  /**
   * Get a temporary presigned URL (stub — returns local URL).
   * Replace with S3 getSignedUrl when upgrading to cloud storage.
   */
  getPresignedUrl(fileKey: string, _expiresInSeconds = 3600): string {
    return `/api/v1/files/${fileKey}`;
  }
}

export const fileStorageService = new FileStorageService();
