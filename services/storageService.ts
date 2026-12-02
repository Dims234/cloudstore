import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';

export interface UploadedImageResult {
  imageUrl: string;
  imageKey: string | null;
  driver: 'local' | 's3';
}

const LOCAL_UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'uploads');

function ensureLocalUploadDir(): void {
  if (!fs.existsSync(LOCAL_UPLOAD_DIR)) {
    fs.mkdirSync(LOCAL_UPLOAD_DIR, { recursive: true });
  }
}

export function getStorageDriver(): 'local' | 's3' {
  const driver = (process.env.STORAGE_DRIVER || 'local').toLowerCase().trim();
  if (driver === 's3' && process.env.AWS_S3_BUCKET) {
    return 's3';
  }
  return 'local';
}

function createS3Client(): S3Client {
  const region = process.env.AWS_REGION || 'ap-southeast-1';
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;

  // If explicit credentials are not provided in .env, AWS SDK automatically
  // falls back to the EC2 / Elastic Beanstalk IAM Instance Profile Role.
  if (accessKeyId && secretAccessKey) {
    return new S3Client({
      region,
      credentials: { accessKeyId, secretAccessKey },
    });
  }

  return new S3Client({ region });
}

function getSafeExtension(mimeType: string, originalName: string): string {
  if (mimeType === 'image/png') return '.png';
  if (mimeType === 'image/webp') return '.webp';
  if (mimeType === 'image/jpeg') return '.jpg';
  const ext = path.extname(originalName).toLowerCase();
  if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) return ext;
  return '.jpg';
}

/**
 * Uploads an image buffer to either Local Disk (/public/uploads) or Amazon S3,
 * controlled transparently via STORAGE_DRIVER environment variable.
 */
export async function uploadProductImage(
  file: Express.Multer.File
): Promise<UploadedImageResult> {
  const driver = getStorageDriver();
  const ext = getSafeExtension(file.mimetype, file.originalname);
  const uniqueName = `prod-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;

  if (driver === 's3') {
    const bucket = process.env.AWS_S3_BUCKET as string;
    const region = process.env.AWS_REGION || 'ap-southeast-1';
    const key = `products/${uniqueName}`;
    const s3 = createS3Client();

    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
        CacheControl: 'public, max-age=31536000',
      })
    );

    const imageUrl = `https://${bucket}.s3.${region}.amazonaws.com/${key}`;
    return { imageUrl, imageKey: key, driver: 's3' };
  }

  ensureLocalUploadDir();
  const targetPath = path.resolve(LOCAL_UPLOAD_DIR, uniqueName);
  if (!targetPath.startsWith(LOCAL_UPLOAD_DIR + path.sep)) {
    throw new Error('Invalid upload target path');
  }

  await fs.promises.writeFile(targetPath, file.buffer);
  return {
    imageUrl: `/uploads/${uniqueName}`,
    imageKey: `uploads/${uniqueName}`,
    driver: 'local',
  };
}

/**
 * Deletes an uploaded product image from Local Disk or Amazon S3.
 * Built-in catalog assets (/src/assets/images/* or svg:*) are preserved.
 */
export async function deleteProductImage(
  imageUrl?: string | null,
  imageKey?: string | null
): Promise<void> {
  if (!imageUrl || imageUrl.startsWith('svg:') || imageUrl.startsWith('/src/assets/')) {
    return;
  }

  const driver = getStorageDriver();

  if (driver === 's3' && imageKey && process.env.AWS_S3_BUCKET) {
    try {
      const s3 = createS3Client();
      await s3.send(
        new DeleteObjectCommand({
          Bucket: process.env.AWS_S3_BUCKET,
          Key: imageKey,
        })
      );
    } catch (err) {
      console.error('[StorageService] S3 delete warning:', err);
    }
    return;
  }

  if (imageUrl.startsWith('/uploads/')) {
    const filename = path.basename(imageUrl);
    const resolved = path.resolve(LOCAL_UPLOAD_DIR, filename);
    if (resolved.startsWith(LOCAL_UPLOAD_DIR + path.sep) && fs.existsSync(resolved)) {
      try {
        await fs.promises.unlink(resolved);
      } catch (err) {
        console.error('[StorageService] Local file delete warning:', err);
      }
    }
  }
}
