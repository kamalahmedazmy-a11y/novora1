import mongoose from 'mongoose';

// Phase 4.1 — authoritative billing record for a school's subscription.
// One active subscription per school (unique index on schoolId; we upsert by it).
// Provider-agnostic now; the `provider*` fields are the seam for Stripe Billing
// in Phase 3 (providerCustomerId / providerSubscriptionId map to Stripe ids).
const subscriptionSchema = new mongoose.Schema({
    schoolId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'School',
        required: true,
        unique: true,
        index: true,
    },
    plan: { type: String, enum: ['free', 'basic', 'premium'], default: 'free' },
    status: { type: String, enum: ['trialing', 'active', 'past_due', 'canceled'], default: 'active' },
    priceMonthly: { type: Number, default: 0 },
    currentPeriodEnd: { type: Date, default: null },
    provider: { type: String, default: 'manual' },
    providerCustomerId: { type: String, default: '' },
    providerSubscriptionId: { type: String, default: '' },
}, { timestamps: true });

const Subscription = mongoose.model('Subscription', subscriptionSchema);
export default Subscription;
