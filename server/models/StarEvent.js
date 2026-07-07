import mongoose from 'mongoose';

// Append-only audit log of every star a Kids student earns or is granted.
// Kept separate from Progress.xp (which is one row per user+chapter, written
// once on completion) since stars need to support a weekly counter,
// teacher ad-hoc grants with no chapter, and live per-drag-step increments.
const starEventSchema = new mongoose.Schema({
    schoolId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'School',
        required: true,
        index: true
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    classroomId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Classroom',
        required: true,
        index: true
    },
    subjectId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Subject',
        default: null
    },
    chapterId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Chapter',
        default: null
    },
    amount: {
        type: Number,
        required: true
    },
    source: {
        type: String,
        enum: ['lesson_step', 'lesson_complete', 'exam_pass', 'teacher_grant'],
        required: true
    },
    grantedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    },
    note: {
        type: String,
        default: ''
    }
}, { timestamps: true });

starEventSchema.index({ schoolId: 1, userId: 1, createdAt: -1 });
starEventSchema.index({ schoolId: 1, classroomId: 1, createdAt: -1 });

const StarEvent = mongoose.model('StarEvent', starEventSchema);

export default StarEvent;
