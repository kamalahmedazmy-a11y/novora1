import express from 'express';
import School from '../models/School.js';
import User from '../models/User.js';
import Subscription from '../models/Subscription.js';
import protect from '../middleware/authMiddleware.js';
import { allowRoles } from '../middleware/roleMiddleware.js';
import { PLAN_KEYS, priceForPlan } from '../config/plans.js';

const router = express.Router();

// Apply auth protection & role restriction to all admin routes
router.use(protect);
router.use(allowRoles('super_admin'));

// @desc    Platform-wide overview: schools, users, and revenue metrics.
// @route   GET /api/admin/overview
// @access  Private (super_admin)
// super_admin is not tenant-scoped (tenantMiddleware sets schoolId=null), so
// these counts/reads span every school.
router.get('/overview', async (req, res) => {
    try {
        const [
            totalSchools,
            activeSchools,
            suspendedSchools,
            totalUsers,
            totalStudents,
            totalTeachers,
            subscriptions,
        ] = await Promise.all([
            School.countDocuments({}),
            School.countDocuments({ isActive: true }),
            School.countDocuments({ isActive: false }),
            User.countDocuments({}),
            User.countDocuments({ role: 'student' }),
            User.countDocuments({ role: 'teacher' }),
            Subscription.find({}).select('plan status priceMonthly').lean(),
        ]);

        // Per-plan counts + MRR from active/trialing subscriptions only.
        const planCounts = Object.fromEntries(PLAN_KEYS.map((k) => [k, 0]));
        let mrr = 0;
        for (const sub of subscriptions) {
            if (sub.plan in planCounts) planCounts[sub.plan] += 1;
            if (sub.status === 'active' || sub.status === 'trialing') {
                // Prefer the stored price; fall back to the catalog price for the plan.
                mrr += sub.priceMonthly || priceForPlan(sub.plan);
            }
        }

        res.json({
            schools: { total: totalSchools, active: activeSchools, suspended: suspendedSchools },
            users: { total: totalUsers, students: totalStudents, teachers: totalTeachers },
            revenue: { mrr, currency: 'USD', planCounts },
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @desc    List all schools with basic stats
// @route   GET /api/admin/schools
// @access  Private (super_admin)
router.get('/schools', async (req, res) => {
    try {
        const schools = await School.find({});

        // Authoritative subscription state per school (keyed by schoolId).
        const subs = await Subscription.find({}).select('schoolId plan status priceMonthly currentPeriodEnd').lean();
        const subBySchool = Object.fromEntries(subs.map((s) => [String(s.schoolId), s]));

        // Fetch student and teacher counts for each school
        const schoolsWithStats = await Promise.all(schools.map(async (school) => {
            const studentCount = await User.countDocuments({ schoolId: school._id, role: 'student' });
            const teacherCount = await User.countDocuments({ schoolId: school._id, role: 'teacher' });
            const sub = subBySchool[String(school._id)];

            return {
                ...school.toObject(),
                // Prefer the authoritative Subscription status when present,
                // else fall back to the mirrored School.subscriptionStatus.
                subscriptionStatus: sub?.status || school.subscriptionStatus,
                subscription: sub
                    ? {
                        plan: sub.plan,
                        status: sub.status,
                        priceMonthly: sub.priceMonthly,
                        currentPeriodEnd: sub.currentPeriodEnd,
                    }
                    : null,
                stats: {
                    students: studentCount,
                    teachers: teacherCount
                }
            };
        }));
        
        res.json(schoolsWithStats);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @desc    Create a new school
// @route   POST /api/admin/schools
// @access  Private (super_admin)
router.post('/schools', async (req, res) => {
    const { name, subdomain, subscriptionPlan, settings } = req.body;
    try {
        const schoolExists = await School.findOne({ subdomain: subdomain.toLowerCase() });
        if (schoolExists) {
            return res.status(400).json({ message: 'Subdomain already exists' });
        }

        const school = await School.create({
            name,
            subdomain: subdomain.toLowerCase(),
            subscriptionPlan: subscriptionPlan || 'free',
            settings: settings || {}
        });

        res.status(201).json(school);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @desc    Update school status (activate/suspend)
// @route   PATCH /api/admin/schools/:id/status
// @access  Private (super_admin)
router.patch('/schools/:id/status', async (req, res) => {
    const { isActive } = req.body;
    try {
        const school = await School.findById(req.params.id);
        if (!school) {
            return res.status(404).json({ message: 'School not found' });
        }

        school.isActive = isActive !== undefined ? isActive : school.isActive;
        await school.save();

        res.json(school);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

export default router;
