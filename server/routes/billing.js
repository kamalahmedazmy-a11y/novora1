import express from 'express';
import Subscription from '../models/Subscription.js';
import School from '../models/School.js';
import protect from '../middleware/authMiddleware.js';
import { allowRoles } from '../middleware/roleMiddleware.js';
import { PLANS, priceForPlan } from '../config/plans.js';

// Phase 4.1 — subscription & billing routes.
//
// This router is mounted at /api/billing WITHOUT tenantMiddleware, so queries
// here are NOT auto-scoped to a school. Every Subscription/School lookup MUST be
// filtered by the resolved schoolId (see resolveSchoolId below), and a
// school_admin may only ever touch their own school.
//
// The webhook route is PUBLIC (declared before `router.use(protect)`) so a
// payment provider can call it; everything else is protected.
const router = express.Router();

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

// Resolve which school this request acts on and authorize the caller.
// - school_admin → always their own req.user.schoolId (any body/query schoolId is ignored).
// - super_admin  → must pass schoolId in body or query.
// Returns { schoolId } on success or { error: { status, message } } to 4xx.
const resolveSchoolId = (req) => {
    if (req.user.role === 'super_admin') {
        const schoolId = req.body?.schoolId || req.query?.schoolId;
        if (!schoolId) {
            return { error: { status: 400, message: 'schoolId is required for super_admin' } };
        }
        return { schoolId: String(schoolId) };
    }
    // school_admin (or any non-super role that reaches here): locked to own school.
    if (!req.user.schoolId) {
        return { error: { status: 403, message: 'No school associated with this account' } };
    }
    // Defense in depth: reject an explicit attempt to act on another school.
    const requested = req.body?.schoolId || req.query?.schoolId;
    if (requested && String(requested) !== String(req.user.schoolId)) {
        return { error: { status: 403, message: 'You cannot manage billing for another school' } };
    }
    return { schoolId: String(req.user.schoolId) };
};

// Fetch (or lazily create) the school's subscription. Defaults to a free plan.
const getOrCreateSubscription = async (schoolId) => {
    let sub = await Subscription.findOne({ schoolId });
    if (!sub) {
        sub = await Subscription.create({
            schoolId,
            plan: 'free',
            status: 'active',
            priceMonthly: 0,
            currentPeriodEnd: null,
            provider: 'manual',
        });
    }
    return sub;
};

const publicView = (sub) => ({
    plan: sub.plan,
    status: sub.status,
    priceMonthly: sub.priceMonthly,
    currentPeriodEnd: sub.currentPeriodEnd,
    provider: sub.provider,
});

// ==========================================================================
// PUBLIC WEBHOOK — declared BEFORE protect so no auth is required.
// ==========================================================================
// @desc    Receive a payment-provider event and idempotently sync status.
// @route   POST /api/billing/webhook
// @access  Public
// Accepts a JSON event { type, schoolId, data }. Safe to call repeatedly.
//
// Phase 3 TODO: verify the real Stripe signature here
//   (stripe.webhooks.constructEvent(rawBody, sig, endpointSecret)) BEFORE
//   trusting the payload, and derive schoolId from the Stripe customer/metadata
//   rather than the request body.
router.post('/webhook', async (req, res) => {
    try {
        const { type, schoolId, data } = req.body || {};
        if (!type || !schoolId) {
            return res.status(400).json({ message: 'type and schoolId are required' });
        }

        const sub = await Subscription.findOne({ schoolId });
        if (!sub) {
            // Unknown school: acknowledge so the provider stops retrying, but do nothing.
            return res.status(200).json({ received: true, applied: false });
        }

        let applied = true;
        switch (type) {
            case 'invoice.paid': {
                sub.status = 'active';
                // Extend the period: from the later of now / current end + 30d.
                const base = sub.currentPeriodEnd && sub.currentPeriodEnd > new Date()
                    ? sub.currentPeriodEnd
                    : new Date();
                sub.currentPeriodEnd = new Date(base.getTime() + THIRTY_DAYS_MS);
                break;
            }
            case 'invoice.payment_failed':
                sub.status = 'past_due';
                break;
            case 'customer.subscription.deleted':
                sub.status = 'canceled';
                break;
            default:
                applied = false; // unrecognized event type — ignore idempotently
        }

        if (applied) {
            if (data?.providerSubscriptionId) sub.providerSubscriptionId = data.providerSubscriptionId;
            if (data?.providerCustomerId) sub.providerCustomerId = data.providerCustomerId;
            await sub.save();
            // Mirror status onto School for fast guard reads.
            await School.updateOne({ _id: schoolId }, { $set: { subscriptionStatus: sub.status } });
        }

        return res.status(200).json({ received: true, applied });
    } catch (error) {
        return res.status(500).json({ message: error.message });
    }
});

// ==========================================================================
// Everything below requires authentication.
// ==========================================================================
router.use(protect);

// @desc    Get the plan catalog (prices + feature keys).
// @route   GET /api/billing/plans
// @access  Private (any authenticated user)
router.get('/plans', (req, res) => {
    res.json(PLANS);
});

// @desc    Get the caller's school subscription (creates a default free one).
// @route   GET /api/billing/subscription
// @access  Private (school_admin, super_admin with schoolId)
router.get('/subscription', allowRoles('school_admin', 'super_admin'), async (req, res) => {
    try {
        const { schoolId, error } = resolveSchoolId(req);
        if (error) return res.status(error.status).json({ message: error.message });

        const sub = await getOrCreateSubscription(schoolId);
        res.json(publicView(sub));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @desc    Set / change the school's plan (manual phase — no real charge yet).
// @route   POST /api/billing/subscribe
// @access  Private (school_admin, or super_admin with schoolId in body)
router.post('/subscribe', allowRoles('school_admin', 'super_admin'), async (req, res) => {
    try {
        const { plan } = req.body;
        if (!plan || !PLANS[plan]) {
            return res.status(400).json({ message: 'Invalid or missing plan' });
        }

        const { schoolId, error } = resolveSchoolId(req);
        if (error) return res.status(error.status).json({ message: error.message });

        const school = await School.findById(schoolId);
        if (!school) return res.status(404).json({ message: 'School not found' });

        // Phase 3 TODO: instead of activating immediately, create a Stripe Checkout
        // session here and only flip the plan to 'active' once the corresponding
        // invoice.paid webhook arrives. For now we activate directly (manual phase).
        const sub = await getOrCreateSubscription(schoolId);
        sub.plan = plan;
        sub.status = 'active';
        sub.priceMonthly = priceForPlan(plan);
        sub.currentPeriodEnd = new Date(Date.now() + THIRTY_DAYS_MS);
        await sub.save();

        // Mirror onto the School document for fast guard reads.
        school.subscriptionPlan = plan;
        school.subscriptionStatus = 'active';
        await school.save();

        res.json(publicView(sub));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @desc    Cancel the school's subscription (access retained until period end).
// @route   POST /api/billing/cancel
// @access  Private (school_admin, or super_admin with schoolId)
router.post('/cancel', allowRoles('school_admin', 'super_admin'), async (req, res) => {
    try {
        const { schoolId, error } = resolveSchoolId(req);
        if (error) return res.status(error.status).json({ message: error.message });

        const school = await School.findById(schoolId);
        if (!school) return res.status(404).json({ message: 'School not found' });

        const sub = await getOrCreateSubscription(schoolId);
        // Keep plan + currentPeriodEnd so access can persist until the period ends;
        // only the status flips to canceled.
        sub.status = 'canceled';
        await sub.save();

        school.subscriptionStatus = 'canceled';
        await school.save();

        res.json(publicView(sub));
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

export default router;
