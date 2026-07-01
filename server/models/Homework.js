import mongoose from 'mongoose';

// A homework / assignment posted by a teacher to a classroom.
const homeworkSchema = new mongoose.Schema({
    schoolId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'School',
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
        ref: 'Subject'
    },
    teacherId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    title: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        default: ''
    },
    dueDate: {
        type: Date
    },
    attachmentId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Attachment',
        default: null
    }
}, { timestamps: true });

// Homework is listed per classroom, ordered by due date
homeworkSchema.index({ schoolId: 1, classroomId: 1, dueDate: 1 });

const Homework = mongoose.model('Homework', homeworkSchema);

export default Homework;
