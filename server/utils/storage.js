// Cloud file storage abstraction with a working local-disk fallback.
//
// Two providers:
//   - local (default): writes the uploaded buffer under server/uploads and lets
//     the caller stream it back with res.download. getSignedDownloadUrl → null.
//   - s3   (when AWS_S3_BUCKET + AWS creds are set): lazily imports the AWS SDK,
//     uploads the buffer, and produces a time-limited signed download URL.
//
// The AWS SDK is intentionally NOT a dependency of this project. Activation
// later is: `npm i @aws-sdk/client-s3 @aws-sdk/s3-request-presigner` + set the
// env vars below. Until then every code path stays on local disk and no SDK is
// ever imported.

import path from 'path';
import fs from 'fs';

// Uploads directory (kept identical to the previous files.js behavior).
const uploadsDir = path.join(process.cwd(), 'server', 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

// Sanitize an arbitrary name into a safe, predictable stored name.
const sanitize = (name) => String(name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');

// S3 is "active" only when a bucket AND credentials are configured. We check
// credentials explicitly so a half-configured env silently falls back to local
// rather than throwing at request time.
export function isS3Enabled() {
    return Boolean(
        process.env.AWS_S3_BUCKET &&
        process.env.AWS_ACCESS_KEY_ID &&
        process.env.AWS_SECRET_ACCESS_KEY,
    );
}

const region = () => process.env.AWS_REGION || 'us-east-1';

// Lazily build (and cache) an S3 client. Dynamic import keeps the SDK optional.
let _s3ClientPromise = null;
async function getS3Client() {
    if (!_s3ClientPromise) {
        _s3ClientPromise = (async () => {
            const { S3Client } = await import('@aws-sdk/client-s3');
            return new S3Client({ region: region() });
        })();
    }
    return _s3ClientPromise;
}

// Upload a file. Returns { provider, key } where `key` is what should be
// persisted on the Attachment (in its `filename` field) and later handed back
// to getSignedDownloadUrl / used to locate the local file.
export async function putObject({ buffer, filename, mimeType }) {
    const key = Date.now() + '-' + sanitize(filename);

    if (isS3Enabled()) {
        const { PutObjectCommand } = await import('@aws-sdk/client-s3');
        const client = await getS3Client();
        await client.send(new PutObjectCommand({
            Bucket: process.env.AWS_S3_BUCKET,
            Key: key,
            Body: buffer,
            ContentType: mimeType || 'application/octet-stream',
        }));
        return { provider: 's3', key };
    }

    // Local fallback: write the buffer to disk under server/uploads.
    fs.writeFileSync(path.join(uploadsDir, key), buffer);
    return { provider: 'local', key };
}

// Produce a time-limited signed download URL for an S3 object, or null for the
// local provider (in which case the caller streams the file from disk).
export async function getSignedDownloadUrl(key, { expiresIn = 300 } = {}) {
    if (!isS3Enabled()) return null;
    const { GetObjectCommand } = await import('@aws-sdk/client-s3');
    const { getSignedUrl } = await import('@aws-sdk/s3-request-presigner');
    const client = await getS3Client();
    return getSignedUrl(
        client,
        new GetObjectCommand({ Bucket: process.env.AWS_S3_BUCKET, Key: key }),
        { expiresIn },
    );
}

// Absolute path to a locally-stored file (used by the download route).
export function localPath(key) {
    return path.join(uploadsDir, key);
}

export { uploadsDir };
