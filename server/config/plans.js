// Phase 4 — single source of truth for subscription plans, prices, and feature keys.
// Imported by billing.js, planGuard.js, and admin.js. Must match the frontend
// plan catalog and the other agent's white-labeling/analytics gating exactly.
//
// Plans + monthly price (USD) + feature keys:
//   free    = $0   → attendance, messaging, homework
//   basic   = $29  → all free features + exams, ranking, badges
//   premium = $99  → all basic features + transport, analytics, whatsapp

export const PLANS = {
    free: {
        key: 'free',
        name: 'Free',
        priceMonthly: 0,
        features: ['attendance', 'messaging', 'homework'],
    },
    basic: {
        key: 'basic',
        name: 'Basic',
        priceMonthly: 29,
        features: ['attendance', 'messaging', 'homework', 'exams', 'ranking', 'badges'],
    },
    premium: {
        key: 'premium',
        name: 'Premium',
        priceMonthly: 99,
        features: [
            'attendance', 'messaging', 'homework',
            'exams', 'ranking', 'badges',
            'transport', 'analytics', 'whatsapp',
        ],
    },
};

// Ordered list of billable plan keys (ascending by price).
export const PLAN_KEYS = Object.keys(PLANS);

// The monthly price for a plan key ($0 for unknown/enterprise so MRR never NaNs).
export const priceForPlan = (plan) => PLANS[plan]?.priceMonthly ?? 0;

// True when `plan` includes `featureKey`. Unknown plans include nothing.
export const planIncludes = (plan, featureKey) =>
    !!PLANS[plan] && PLANS[plan].features.includes(featureKey);

export default PLANS;
