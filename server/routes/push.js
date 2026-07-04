import express from 'express';
import protect from '../middleware/authMiddleware.js';
import DeviceToken from '../models/DeviceToken.js';
import { schoolOf } from '../utils/requestContext.js';

// Phase 3.4 — device-token registration for push notifications (FCM).
// Clients register their FCM/web-push token here; notify.js fans push out to
// every registered device of a recipient. School-scoped by req.user.schoolId.
const router = express.Router();
router.use(protect);

// Register (or refresh) a device token for the current user.
// POST /api/push/register { token, platform }
router.post('/register', async (req, res) => {
    try {
        const schoolId = schoolOf(req);
        const { token, platform } = req.body;
        if (!token) return res.status(400).json({ message: 'token is required' });

        const allowed = ['web', 'android', 'ios'];
        const plat = allowed.includes(platform) ? platform : 'web';

        // Upsert by token so re-registering (same or new owner/device) is idempotent.
        const doc = await DeviceToken.findOneAndUpdate(
            { token },
            { $set: { schoolId, userId: req.user._id, platform: plat } },
            { new: true, upsert: true, setDefaultsOnInsert: true },
        );
        res.status(201).json(doc);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

// Unregister a device token (e.g. on logout).
// POST /api/push/unregister { token }
router.post('/unregister', async (req, res) => {
    try {
        const { token } = req.body;
        if (!token) return res.status(400).json({ message: 'token is required' });
        await DeviceToken.deleteOne({ token, userId: req.user._id });
        res.json({ ok: true });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

export default router;
