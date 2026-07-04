import express from 'express';
import multer from 'multer';
import Attachment from '../models/Attachment.js';
import protect from '../middleware/authMiddleware.js';
import { putObject, getSignedDownloadUrl, localPath, isS3Enabled } from '../utils/storage.js';

const router = express.Router();

// Buffer the upload in memory so we can hand the same buffer to either the S3
// uploader or the local-disk writer. The 10MB cap is unchanged.
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

const schoolOf = (req) => req.user.schoolId || req.body.schoolId;

// Convention for distinguishing storage backends WITHOUT touching the Attachment
// model: an S3-backed attachment stores its key in `filename` prefixed with
// "s3:". Local attachments store the bare on-disk name (unchanged behavior), so
// existing local files keep downloading exactly as before.
const S3_PREFIX = 's3:';

router.use(protect);

// POST /api/files/upload — multipart/form-data with field `file`; optional body { context, refId }
router.post('/upload', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
        const schoolId = schoolOf(req);

        const { provider, key } = await putObject({
            buffer: req.file.buffer,
            filename: req.file.originalname,
            mimeType: req.file.mimetype,
        });

        // Persist the storage location inside the existing `filename` field.
        const storedName = provider === 's3' ? S3_PREFIX + key : key;

        const att = await Attachment.create({
            schoolId,
            uploaderId: req.user._id,
            filename: storedName,
            originalName: req.file.originalname,
            mimeType: req.file.mimetype,
            size: req.file.size,
            context: req.body.context || 'general',
            refId: req.body.refId || '',
        });
        res.status(201).json({
            _id: att._id,
            originalName: att.originalName,
            mimeType: att.mimeType,
            size: att.size,
            url: '/api/files/' + att._id + '/download',
        });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

// GET /api/files/:id/download — download the stored file (school-scoped).
// S3-backed files 302-redirect to a short-lived signed URL; local files stream
// from disk exactly as before.
router.get('/:id/download', async (req, res) => {
    try {
        const schoolId = schoolOf(req);
        const att = await Attachment.findOne({ _id: req.params.id, schoolId });
        if (!att) return res.status(404).json({ message: 'Not found' });

        const stored = att.filename || '';
        if (stored.startsWith(S3_PREFIX) && isS3Enabled()) {
            const key = stored.slice(S3_PREFIX.length);
            const url = await getSignedDownloadUrl(key);
            if (url) return res.redirect(302, url);
            return res.status(502).json({ message: 'Storage temporarily unavailable' });
        }

        // Local (default): stream from disk.
        res.download(localPath(stored), att.originalName);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

// GET /api/files — list attachments for the school (optional ?context=&refId=), newest first
router.get('/', async (req, res) => {
    try {
        const schoolId = schoolOf(req);
        const query = { schoolId };
        if (req.query.context) query.context = req.query.context;
        if (req.query.refId) query.refId = req.query.refId;
        const list = await Attachment.find(query).sort({ createdAt: -1 }).limit(100).lean();
        res.json(list);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

export default router;
