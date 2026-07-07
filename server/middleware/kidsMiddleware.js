import Enrollment from '../models/Enrollment.js';
import Schedule from '../models/Schedule.js';
import { isKidsGrade } from '../utils/kidsGrades.js';

// Backend half of the Kids grade gate — a frontend redirect alone doesn't
// block direct API/URL access. Loads the student's active enrollment and
// 403s unless their classroom's gradeLevel is KG/1/2. Attaches the
// classroom to req.kidsClassroom for downstream handlers.
export const requireKidsEligible = async (req, res, next) => {
    try {
        const enrollment = await Enrollment.findOne({
            schoolId: req.user.schoolId,
            studentId: req.user._id,
            status: 'active'
        }).populate('classroomId');

        const classroom = enrollment?.classroomId;
        if (!classroom || !isKidsGrade(classroom.gradeLevel)) {
            return res.status(403).json({ message: 'Novora Kids is only available for KG–2nd grade students' });
        }

        req.kidsClassroom = classroom;
        next();
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Teacher equivalent of ranking.js's Schedule-ownership check. Admins bypass.
export const requireTeacherOfClassroom = async (req, res, next) => {
    try {
        const classroomId = req.body.classroomId || req.query.classroomId || req.params.classroomId;
        if (!classroomId) {
            return res.status(400).json({ message: 'Classroom ID is required' });
        }

        if (req.user.role === 'school_admin' || req.user.role === 'super_admin') {
            return next();
        }

        const schedule = await Schedule.findOne({
            schoolId: req.user.schoolId,
            teacherId: req.user._id,
            classroomId
        });

        if (!schedule) {
            return res.status(403).json({ message: 'Access denied: You are not assigned to this classroom' });
        }

        next();
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};
