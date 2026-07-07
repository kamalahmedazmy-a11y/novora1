import express from 'express';
import mongoose from 'mongoose';
import Subject from '../models/Subject.js';
import Chapter from '../models/Chapter.js';
import Progress from '../models/Progress.js';
import StarEvent from '../models/StarEvent.js';
import Enrollment from '../models/Enrollment.js';
import Schedule from '../models/Schedule.js';
import User from '../models/User.js';
import { allowRoles } from '../middleware/roleMiddleware.js';
import { requireKidsEligible, requireTeacherOfClassroom } from '../middleware/kidsMiddleware.js';
import { notifyUser } from '../utils/notify.js';

const router = express.Router();

// Fixed avatar registry — keys into the frontend's small avatar art set.
// Keep this in sync with src/constants/kids.js.
export const KIDS_AVATAR_IDS = ['default', 'robot', 'fox', 'cat', 'bear', 'owl', 'panda'];

const LESSON_COMPLETE_BONUS = 10;
const EXAM_PASS_BONUS = 20;

// Monday 00:00 UTC of the current ISO week.
const startOfIsoWeek = () => {
    const now = new Date();
    const day = now.getUTCDay() || 7; // Sunday -> 7
    const monday = new Date(now);
    monday.setUTCDate(now.getUTCDate() - day + 1);
    monday.setUTCHours(0, 0, 0, 0);
    return monday;
};

const getStarTotals = async (schoolId, userId) => {
    const [totalAgg, weeklyAgg] = await Promise.all([
        StarEvent.aggregate([
            { $match: { schoolId, userId } },
            { $group: { _id: null, total: { $sum: '$amount' } } }
        ]),
        StarEvent.aggregate([
            { $match: { schoolId, userId, createdAt: { $gte: startOfIsoWeek() } } },
            { $group: { _id: null, total: { $sum: '$amount' } } }
        ])
    ]);
    return { total: totalAgg[0]?.total || 0, weekly: weeklyAgg[0]?.total || 0 };
};

// ==========================================
// STUDENT ENDPOINTS
// ==========================================

// @desc    Kids-eligible subjects with per-subject lesson/star progress
// @route   GET /api/kids/subjects
// @access  Private (student, KG-2)
router.get('/subjects', allowRoles('student'), requireKidsEligible, async (req, res) => {
    try {
        const subjects = await Subject.find({ schoolId: req.user.schoolId, isKidsSubject: true, isActive: true });

        const results = await Promise.all(subjects.map(async (subject) => {
            const chapters = await Chapter.find({ subjectId: subject._id }).select('_id');
            const chapterIds = chapters.map(c => c._id);

            const completedChapters = chapterIds.length
                ? await Progress.countDocuments({
                    schoolId: req.user.schoolId,
                    userId: req.user._id,
                    chapterId: { $in: chapterIds },
                    completionPercent: 100
                })
                : 0;

            const starsAgg = await StarEvent.aggregate([
                { $match: { schoolId: req.user.schoolId, userId: req.user._id, subjectId: subject._id } },
                { $group: { _id: null, total: { $sum: '$amount' } } }
            ]);

            return {
                ...subject.toObject(),
                totalChapters: chapterIds.length,
                completedChapters,
                starsEarned: starsAgg[0]?.total || 0
            };
        }));

        res.json(results);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @desc    This student's total + this-week star count
// @route   GET /api/kids/stars/me
// @access  Private (student, KG-2)
router.get('/stars/me', allowRoles('student'), requireKidsEligible, async (req, res) => {
    try {
        const totals = await getStarTotals(req.user.schoolId, req.user._id);
        res.json(totals);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @desc    Set the student's chosen avatar
// @route   POST /api/kids/avatar
// @access  Private (student, KG-2)
router.post('/avatar', allowRoles('student'), requireKidsEligible, async (req, res) => {
    try {
        const { avatarId } = req.body;
        if (!KIDS_AVATAR_IDS.includes(avatarId)) {
            return res.status(400).json({ message: 'Invalid avatar' });
        }
        await User.findByIdAndUpdate(req.user._id, { avatarId });
        res.json({ avatarId });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @desc    Award stars for a live in-lesson step (e.g. one correct drag)
// @route   POST /api/kids/lessons/:chapterId/star
// @access  Private (student, KG-2)
router.post('/lessons/:chapterId/star', allowRoles('student'), requireKidsEligible, async (req, res) => {
    try {
        const { amount, activityType, stepIndex } = req.body;
        const chapter = await Chapter.findById(req.params.chapterId);
        if (!chapter) return res.status(404).json({ message: 'Chapter not found' });

        const subject = await Subject.findOne({ _id: chapter.subjectId, isKidsSubject: true });
        if (!subject) return res.status(404).json({ message: 'Not a Kids lesson' });

        await StarEvent.create({
            schoolId: req.user.schoolId,
            userId: req.user._id,
            classroomId: req.kidsClassroom._id,
            subjectId: subject._id,
            chapterId: chapter._id,
            amount: Math.max(1, Number(amount) || 1),
            source: 'lesson_step',
            note: activityType ? `${activityType}#${stepIndex ?? ''}` : ''
        });

        const totals = await getStarTotals(req.user.schoolId, req.user._id);
        res.json(totals);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @desc    Complete a lesson chapter (unlocks the next one) + bonus stars
// @route   POST /api/kids/lessons/:chapterId/complete
// @access  Private (student, KG-2)
router.post('/lessons/:chapterId/complete', allowRoles('student'), requireKidsEligible, async (req, res) => {
    try {
        const chapter = await Chapter.findById(req.params.chapterId);
        if (!chapter) return res.status(404).json({ message: 'Chapter not found' });

        const subject = await Subject.findOne({ _id: chapter.subjectId, isKidsSubject: true });
        if (!subject) return res.status(404).json({ message: 'Not a Kids lesson' });

        await Progress.findOneAndUpdate(
            { userId: req.user._id, chapterId: chapter._id },
            { schoolId: req.user.schoolId, classroomId: req.kidsClassroom._id, completionPercent: 100 },
            { upsert: true, new: true }
        );

        await StarEvent.create({
            schoolId: req.user.schoolId,
            userId: req.user._id,
            classroomId: req.kidsClassroom._id,
            subjectId: subject._id,
            chapterId: chapter._id,
            amount: LESSON_COMPLETE_BONUS,
            source: 'lesson_complete'
        });

        const totals = await getStarTotals(req.user.schoolId, req.user._id);
        res.json({ ...totals, bonus: LESSON_COMPLETE_BONUS });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @desc    Star leaderboard for a classroom (role-aware, mirrors ranking.js)
// @route   GET /api/kids/leaderboard
// @access  Private (role-aware)
router.get('/leaderboard', async (req, res) => {
    const { classroomId } = req.query;

    try {
        if (!classroomId || !mongoose.Types.ObjectId.isValid(classroomId)) {
            return res.status(400).json({ message: 'Valid Classroom ID is required' });
        }
        const classroomObjectId = new mongoose.Types.ObjectId(classroomId);

        const userRole = req.user.role;
        let authorized = false;

        if (userRole === 'super_admin' || userRole === 'school_admin') {
            authorized = true;
        } else if (userRole === 'teacher') {
            const schedule = await Schedule.findOne({
                schoolId: req.user.schoolId,
                teacherId: req.user._id,
                classroomId: classroomObjectId
            });
            if (schedule) authorized = true;
        } else if (userRole === 'student') {
            const enrollment = await Enrollment.findOne({
                schoolId: req.user.schoolId,
                studentId: req.user._id,
                classroomId: classroomObjectId,
                status: 'active'
            });
            if (enrollment) authorized = true;
        } else if (userRole === 'parent') {
            const enrollment = await Enrollment.findOne({
                schoolId: req.user.schoolId,
                studentId: { $in: req.user.parentOf },
                classroomId: classroomObjectId,
                status: 'active'
            });
            if (enrollment) authorized = true;
        }

        if (!authorized) {
            return res.status(403).json({ message: 'Access denied: You do not have permission to view this leaderboard' });
        }

        const [starsAgg, enrollments] = await Promise.all([
            StarEvent.aggregate([
                { $match: { schoolId: req.user.schoolId, classroomId: classroomObjectId } },
                { $group: { _id: '$userId', total: { $sum: '$amount' } } }
            ]),
            Enrollment.find({ schoolId: req.user.schoolId, classroomId: classroomObjectId, status: 'active' })
                .populate('studentId', 'name email avatarId')
        ]);

        const starsMap = Object.fromEntries(starsAgg.map(s => [s._id.toString(), s.total]));

        const rankings = enrollments
            .filter(e => e.studentId)
            .map(e => ({
                userId: e.studentId._id.toString(),
                name: e.studentId.name,
                avatarId: e.studentId.avatarId,
                stars: starsMap[e.studentId._id.toString()] || 0,
                isCurrentUser: e.studentId._id.toString() === req.user._id.toString()
            }))
            .sort((a, b) => b.stars - a.stars);

        rankings.forEach((r, i) => { r.isTop = i === 0 && r.stars > 0; });

        res.json({ rankings });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// ==========================================
// TEACHER ENDPOINTS
// ==========================================

// @desc    Grant stars to one student or the whole classroom
// @route   POST /api/kids/teacher/grant-stars
// @access  Private (teacher of the classroom)
router.post('/teacher/grant-stars', allowRoles('teacher'), requireTeacherOfClassroom, async (req, res) => {
    try {
        const { classroomId, studentId, amount, note } = req.body;
        const amt = Number(amount);
        if (!amt || amt <= 0) {
            return res.status(400).json({ message: 'Amount must be a positive number' });
        }

        let targetIds;
        if (studentId) {
            targetIds = [studentId];
        } else {
            const enrollments = await Enrollment.find({ schoolId: req.user.schoolId, classroomId, status: 'active' }).select('studentId');
            targetIds = enrollments.map(e => e.studentId.toString());
        }
        if (!targetIds.length) {
            return res.status(404).json({ message: 'No active students found in this classroom' });
        }

        const docs = targetIds.map(sid => ({
            schoolId: req.user.schoolId,
            userId: sid,
            classroomId,
            amount: amt,
            source: 'teacher_grant',
            grantedBy: req.user._id,
            note: note || ''
        }));
        await StarEvent.insertMany(docs);

        await Promise.all(targetIds.map(sid => notifyUser(req.user.schoolId, sid, {
            type: 'general',
            title: `⭐ You earned ${amt} stars!`,
            body: note || 'Great work in Novora Kids!',
            link: '/kids'
        })));

        res.json({ message: 'Stars granted', count: targetIds.length });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @desc    Unlock the next locked chapter for one student or the whole classroom
// @route   POST /api/kids/teacher/unlock-next
// @access  Private (teacher of the classroom)
router.post('/teacher/unlock-next', allowRoles('teacher'), requireTeacherOfClassroom, async (req, res) => {
    try {
        const { classroomId, subjectId, studentId } = req.body;
        if (!subjectId) {
            return res.status(400).json({ message: 'Subject ID is required' });
        }

        let targetIds;
        if (studentId) {
            targetIds = [studentId];
        } else {
            const enrollments = await Enrollment.find({ schoolId: req.user.schoolId, classroomId, status: 'active' }).select('studentId');
            targetIds = enrollments.map(e => e.studentId.toString());
        }
        if (!targetIds.length) {
            return res.status(404).json({ message: 'No active students found in this classroom' });
        }

        const chapters = await Chapter.find({ subjectId }).sort({ order: 1, id: 1 });
        if (!chapters.length) {
            return res.status(404).json({ message: 'No chapters found for this subject' });
        }
        const chapterIds = chapters.map(c => c._id);

        let unlockedCount = 0;
        for (const sid of targetIds) {
            const progressDocs = await Progress.find({ schoolId: req.user.schoolId, userId: sid, chapterId: { $in: chapterIds } });
            const completed = new Set(progressDocs.filter(p => p.completionPercent === 100).map(p => p.chapterId.toString()));

            const nextIndex = chapters.findIndex(c => !completed.has(c._id.toString()));
            // nextIndex === -1: every chapter already completed, nothing to unlock.
            // nextIndex === 0: chapter 1 is unlocked by default already — nothing locked yet to open.
            if (nextIndex <= 0) continue;

            const prevChapter = chapters[nextIndex - 1];
            await Progress.findOneAndUpdate(
                { userId: sid, chapterId: prevChapter._id },
                { schoolId: req.user.schoolId, classroomId, completionPercent: 100 },
                { upsert: true, new: true }
            );
            unlockedCount++;

            await notifyUser(req.user.schoolId, sid, {
                type: 'general',
                title: '🔓 New lesson unlocked!',
                body: 'Your teacher unlocked the next Novora Kids lesson for you.',
                link: '/kids'
            });
        }

        if (!unlockedCount) {
            return res.status(409).json({ message: 'Nothing left to unlock for the selected student(s)' });
        }
        res.json({ message: 'Unlocked next lesson', count: unlockedCount });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

export default router;
