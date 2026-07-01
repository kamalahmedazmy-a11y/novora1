import mongoose from 'mongoose';

const schoolSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    subdomain: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true,
        match: [/^[a-z0-9-]+$/, 'Subdomain can only contain lowercase letters, numbers, and hyphens']
    },
    subscriptionPlan: {
        type: String,
        enum: ['free', 'basic', 'premium', 'enterprise'],
        default: 'free'
    },
    // Phase 4 — commercial layer. Mirror of the current Subscription state for
    // quick reads/guards; the authoritative billing record lives in Subscription.
    subscriptionStatus: {
        type: String,
        enum: ['trialing', 'active', 'past_due', 'canceled'],
        default: 'active'
    },
    trialEndsAt: { type: Date, default: null },
    // Phase 4.5 — white-labeling. Per-school brand color (logoUrl lives in settings).
    brandColor: { type: String, default: '' },
    isActive: {
        type: Boolean,
        default: true
    },
    settings: {
        maxStudents: { type: Number, default: 100 },
        maxTeachers: { type: Number, default: 10 },
        features: {
            attendance: { type: Boolean, default: true },
            exams: { type: Boolean, default: true },
            ranking: { type: Boolean, default: true },
            badges: { type: Boolean, default: true }
        },
        // Phase 2.7 — school profile / branding settings
        logoUrl: { type: String, default: '' },
        academicYearLabel: { type: String, default: '' },
        bellTimes: {
            type: [{
                _id: false,
                label: { type: String, default: '' },
                time: { type: String, default: '' }
            }],
            default: []
        }
    }
}, { timestamps: true });

const School = mongoose.model('School', schoolSchema);

export default School;
