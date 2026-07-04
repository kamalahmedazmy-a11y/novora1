import mongoose from 'mongoose';

// A push-notification device token registered by a user's client (web / mobile).
// One user may have several tokens (multiple devices/browsers). Tokens are unique
// across the collection so a token can be re-owned by upserting on the token value.
// The global tenant + soft-delete plugins are applied automatically.
const deviceTokenSchema = new mongoose.Schema({
    schoolId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'School',
        required: true,
        index: true,
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true,
    },
    token: { type: String, required: true, unique: true },
    platform: {
        type: String,
        enum: ['web', 'android', 'ios'],
        default: 'web',
    },
}, { timestamps: true });

export default mongoose.model('DeviceToken', deviceTokenSchema);
