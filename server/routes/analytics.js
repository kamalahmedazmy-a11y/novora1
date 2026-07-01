import express from 'express';
import * as XLSX from 'xlsx';
import Attendance from '../models/Attendance.js';
import ExamAttempt from '../models/ExamAttempt.js';
import Invoice from '../models/Invoice.js';
import User from '../models/User.js';
import Classroom from '../models/Classroom.js';
import protect from '../middleware/authMiddleware.js';
import { allowRoles } from '../middleware/roleMiddleware.js';

// Phase 4.6 — analytics & reports.
// These routes are mounted at /api/analytics WITHOUT tenantMiddleware, so we
// scope every query explicitly by req.user.schoolId.
const router = express.Router();
router.use(protect);

const schoolOf = (req) => req.user.schoolId;

// Parse an optional date range from the query string. Falls back to the last
// 30 days when nothing is supplied. Returns Date objects (start inclusive, end
// exclusive-ish — we use $lte on end-of-day).
function parseRange(req) {
    const now = new Date();
    let end = req.query.endDate ? new Date(req.query.endDate) : now;
    let start = req.query.startDate ? new Date(req.query.startDate) : new Date(now.getTime() - 30 * 86400000);
    if (isNaN(end.getTime())) end = now;
    if (isNaN(start.getTime())) start = new Date(end.getTime() - 30 * 86400000);
    // Normalize to day bounds (UTC) so a single-day range still matches records.
    start.setUTCHours(0, 0, 0, 0);
    end.setUTCHours(23, 59, 59, 999);
    return { start, end };
}

// Compute the KPI summary object for a school + date range.
async function computeSummary(schoolId, start, end) {
    const dateFilter = { date: { $gte: start, $lte: end } };

    const [
        studentCount,
        teacherCount,
        attendanceAgg,
        examAgg,
        invoiceAgg,
    ] = await Promise.all([
        User.countDocuments({ schoolId, role: 'student', isActive: { $ne: false } }),
        User.countDocuments({ schoolId, role: 'teacher', isActive: { $ne: false } }),
        // Attendance: count present/total in range.
        Attendance.aggregate([
            { $match: { schoolId, ...dateFilter } },
            {
                $group: {
                    _id: null,
                    total: { $sum: 1 },
                    present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
                    late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
                    absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
                    excused: { $sum: { $cond: [{ $eq: ['$status', 'excused'] }, 1, 0] } },
                },
            },
        ]),
        // Exam attempts: average score in range (by takenAt).
        ExamAttempt.aggregate([
            { $match: { schoolId, takenAt: { $gte: start, $lte: end } } },
            {
                $group: {
                    _id: null,
                    avgScore: { $avg: '$score' },
                    attempts: { $sum: 1 },
                    passed: { $sum: { $cond: ['$passed', 1, 0] } },
                },
            },
        ]),
        // Invoices: paid vs outstanding. Not date-filtered (finance is cumulative).
        Invoice.aggregate([
            { $match: { schoolId } },
            {
                $group: {
                    _id: null,
                    invoiced: { $sum: '$amount' },
                    collected: { $sum: '$paidAmount' },
                    count: { $sum: 1 },
                    overdue: { $sum: { $cond: [{ $eq: ['$status', 'overdue'] }, 1, 0] } },
                },
            },
        ]),
    ]);

    const att = attendanceAgg[0] || { total: 0, present: 0, late: 0, absent: 0, excused: 0 };
    const exam = examAgg[0] || { avgScore: null, attempts: 0, passed: 0 };
    const fin = invoiceAgg[0] || { invoiced: 0, collected: 0, count: 0, overdue: 0 };

    const attendanceRate = att.total > 0 ? Math.round((att.present / att.total) * 1000) / 10 : 0;
    const outstanding = Math.max(0, (fin.invoiced || 0) - (fin.collected || 0));

    return {
        range: { startDate: start.toISOString(), endDate: end.toISOString() },
        students: studentCount,
        teachers: teacherCount,
        attendance: {
            rate: attendanceRate,          // percentage present of all records
            total: att.total,
            present: att.present,
            late: att.late,
            absent: att.absent,
            excused: att.excused,
        },
        exams: {
            averageScore: exam.avgScore != null ? Math.round(exam.avgScore * 10) / 10 : null,
            attempts: exam.attempts,
            passed: exam.passed,
            passRate: exam.attempts > 0 ? Math.round((exam.passed / exam.attempts) * 1000) / 10 : 0,
        },
        finance: {
            invoiced: Math.round((fin.invoiced || 0) * 100) / 100,
            collected: Math.round((fin.collected || 0) * 100) / 100,
            outstanding: Math.round(outstanding * 100) / 100,
            invoices: fin.count,
            overdue: fin.overdue,
        },
    };
}

// @route   GET /api/analytics/summary
// @access  school_admin
router.get('/summary', allowRoles('school_admin', 'super_admin'), async (req, res) => {
    try {
        const schoolId = schoolOf(req);
        if (!schoolId) return res.status(400).json({ message: 'User is not associated with any school' });
        const { start, end } = parseRange(req);
        const summary = await computeSummary(schoolId, start, end);
        res.json(summary);
    } catch (e) {
        res.status(500).json({ message: e.message });
    }
});

// @route   GET /api/analytics/attendance
// @access  school_admin
// Attendance breakdown for charts: per-classroom present/total, plus a
// per-month present-rate series over the range.
router.get('/attendance', allowRoles('school_admin', 'super_admin'), async (req, res) => {
    try {
        const schoolId = schoolOf(req);
        if (!schoolId) return res.status(400).json({ message: 'User is not associated with any school' });
        const { start, end } = parseRange(req);
        const dateFilter = { date: { $gte: start, $lte: end } };

        const [perClassRaw, perMonthRaw, classrooms] = await Promise.all([
            Attendance.aggregate([
                { $match: { schoolId, ...dateFilter } },
                {
                    $group: {
                        _id: '$classroomId',
                        total: { $sum: 1 },
                        present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
                    },
                },
            ]),
            Attendance.aggregate([
                { $match: { schoolId, ...dateFilter } },
                {
                    $group: {
                        _id: { y: { $year: '$date' }, m: { $month: '$date' } },
                        total: { $sum: 1 },
                        present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
                    },
                },
                { $sort: { '_id.y': 1, '_id.m': 1 } },
            ]),
            Classroom.find({ schoolId }).select('name').lean(),
        ]);

        const classMap = Object.fromEntries(classrooms.map((c) => [String(c._id), c.name]));

        const byClassroom = perClassRaw.map((r) => ({
            classroomId: r._id,
            classroom: classMap[String(r._id)] || '—',
            total: r.total,
            present: r.present,
            rate: r.total > 0 ? Math.round((r.present / r.total) * 1000) / 10 : 0,
        })).sort((a, b) => b.rate - a.rate);

        const byMonth = perMonthRaw.map((r) => ({
            label: `${r._id.y}-${String(r._id.m).padStart(2, '0')}`,
            total: r.total,
            present: r.present,
            rate: r.total > 0 ? Math.round((r.present / r.total) * 1000) / 10 : 0,
        }));

        res.json({ byClassroom, byMonth });
    } catch (e) {
        res.status(500).json({ message: e.message });
    }
});

// @route   GET /api/analytics/export.xlsx
// @access  school_admin
// Build an Excel workbook (SheetJS) of the KPI summary + attendance-by-class
// and stream the buffer back with the correct headers.
router.get('/export.xlsx', allowRoles('school_admin', 'super_admin'), async (req, res) => {
    try {
        const schoolId = schoolOf(req);
        if (!schoolId) return res.status(400).json({ message: 'User is not associated with any school' });
        const { start, end } = parseRange(req);
        const summary = await computeSummary(schoolId, start, end);

        // Per-classroom attendance for a second sheet.
        const dateFilter = { date: { $gte: start, $lte: end } };
        const [perClassRaw, classrooms] = await Promise.all([
            Attendance.aggregate([
                { $match: { schoolId, ...dateFilter } },
                {
                    $group: {
                        _id: '$classroomId',
                        total: { $sum: 1 },
                        present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
                    },
                },
            ]),
            Classroom.find({ schoolId }).select('name').lean(),
        ]);
        const classMap = Object.fromEntries(classrooms.map((c) => [String(c._id), c.name]));

        const wb = XLSX.utils.book_new();

        // Sheet 1 — KPI summary (label/value rows).
        const summaryRows = [
            { Metric: 'Report period start', Value: start.toISOString().slice(0, 10) },
            { Metric: 'Report period end', Value: end.toISOString().slice(0, 10) },
            { Metric: 'Students', Value: summary.students },
            { Metric: 'Teachers', Value: summary.teachers },
            { Metric: 'Attendance rate (%)', Value: summary.attendance.rate },
            { Metric: 'Attendance records', Value: summary.attendance.total },
            { Metric: 'Present', Value: summary.attendance.present },
            { Metric: 'Absent', Value: summary.attendance.absent },
            { Metric: 'Late', Value: summary.attendance.late },
            { Metric: 'Excused', Value: summary.attendance.excused },
            { Metric: 'Average exam score', Value: summary.exams.averageScore ?? 'N/A' },
            { Metric: 'Exam attempts', Value: summary.exams.attempts },
            { Metric: 'Exam pass rate (%)', Value: summary.exams.passRate },
            { Metric: 'Invoiced', Value: summary.finance.invoiced },
            { Metric: 'Collected', Value: summary.finance.collected },
            { Metric: 'Outstanding', Value: summary.finance.outstanding },
            { Metric: 'Invoices', Value: summary.finance.invoices },
            { Metric: 'Overdue invoices', Value: summary.finance.overdue },
        ];
        const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
        XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

        // Sheet 2 — attendance by classroom.
        const attRows = perClassRaw.map((r) => ({
            Classroom: classMap[String(r._id)] || '—',
            Present: r.present,
            Total: r.total,
            'Rate (%)': r.total > 0 ? Math.round((r.present / r.total) * 1000) / 10 : 0,
        }));
        const wsAtt = XLSX.utils.json_to_sheet(attRows.length ? attRows : [{ Classroom: 'No data', Present: 0, Total: 0, 'Rate (%)': 0 }]);
        XLSX.utils.book_append_sheet(wb, wsAtt, 'Attendance by Class');

        const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
        const fname = `novora-report-${start.toISOString().slice(0, 10)}_${end.toISOString().slice(0, 10)}.xlsx`;
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${fname}"`);
        res.send(buf);
    } catch (e) {
        res.status(500).json({ message: e.message });
    }
});

export default router;
