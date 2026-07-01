// Phase 4.2 — feature gating by subscription plan.
//
// `requireFeature(featureKey)` returns Express middleware that allows the request
// only when the caller's school plan includes the feature AND the subscription is
// in good standing. super_admin bypasses all gating.
import School from '../models/School.js';
import { planIncludes } from '../config/plans.js';

// Statuses that block feature access even if the plan technically includes it.
const BLOCKED_STATUSES = new Set(['canceled', 'past_due']);

export const requireFeature = (featureKey) => async (req, res, next) => {
    try {
        // super_admin is never gated.
        if (req.user?.role === 'super_admin') return next();

        const schoolId = req.user?.schoolId;
        if (!schoolId) {
            return res.status(403).json({ message: 'No school associated with this account' });
        }

        const school = await School.findById(schoolId).select('subscriptionPlan subscriptionStatus');
        if (!school) {
            return res.status(403).json({ message: 'School not found' });
        }

        const plan = school.subscriptionPlan;
        const status = school.subscriptionStatus;

        if (BLOCKED_STATUSES.has(status) || !planIncludes(plan, featureKey)) {
            return res.status(403).json({
                message: 'This feature requires a higher plan',
                feature: featureKey,
                plan,
            });
        }

        next();
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

export default requireFeature;
