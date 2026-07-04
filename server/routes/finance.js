import express from 'express';
import FeeStructure from '../models/FeeStructure.js';
import Invoice from '../models/Invoice.js';
import Enrollment from '../models/Enrollment.js';
import Classroom from '../models/Classroom.js';
import protect from '../middleware/authMiddleware.js';
import { allowRoles } from '../middleware/roleMiddleware.js';
import { schoolOf } from '../utils/requestContext.js';
import { isPaginated } from '../utils/paginate.js';
import { createCheckoutSession, verifyAndParseWebhook } from '../utils/payments.js';

const router = express.Router();

// Mark an invoice paid idempotently. Shared by the webhook.
async function markInvoicePaid(invoice) {
    if (invoice.status === 'paid') return invoice; // idempotent no-op
    invoice.paidAmount = invoice.amount;
    invoice.status = 'paid';
    invoice.paidAt = new Date();
    await invoice.save();
    return invoice;
}

// PUBLIC payment webhook — declared BEFORE `router.use(protect)` so it is
// unauthenticated. In sandbox mode this is how a payment "completes"; a client
// POSTs { invoiceId } (optionally with query ?invoiceId=) and the referenced
// invoice is marked paid idempotently. For Stripe, signature verification is a
// production TODO inside verifyAndParseWebhook.
// POST /api/finance/webhook
router.post('/webhook', async (req, res) => {
    try {
        const signature = req.headers['stripe-signature'];
        const parsed = verifyAndParseWebhook(req.body, signature);
        const invoiceId = parsed.invoiceId || req.query.invoiceId;
        if (!parsed.paid || !invoiceId) {
            return res.status(200).json({ received: true, applied: false });
        }

        // The webhook is unauthenticated so there is no tenant context; query by
        // _id only (invoice ids are unguessable ObjectIds).
        const invoice = await Invoice.findById(invoiceId);
        if (!invoice) return res.status(200).json({ received: true, applied: false });

        await markInvoicePaid(invoice);
        return res.status(200).json({ received: true, applied: true, invoiceId: String(invoice._id) });
    } catch (e) {
        // Always 200 so providers don't retry-storm on our bugs.
        return res.status(200).json({ received: true, applied: false, error: e.message });
    }
});

router.use(protect);


// Find active students whose classroom is at the given grade level.
// Classroom has no gradeLevel field — grade is encoded in the name ("Grade N-X"),
// so we match by an explicit gradeLevel field if present, else by the name pattern.
async function studentsAtGrade(schoolId, gradeLevel) {
    const namePattern = new RegExp(`^Grade\\s*${gradeLevel}[-\\s]`, 'i');
    let classrooms = await Classroom.find({
        schoolId, $or: [{ gradeLevel }, { name: namePattern }],
    }).select('_id').lean();
    if (!classrooms.length) return [];
    const classroomIds = classrooms.map(c => c._id);
    const enrollments = await Enrollment.find({
        schoolId, classroomId: { $in: classroomIds }, status: 'active',
    }).select('studentId').lean();
    return [...new Set(enrollments.map(e => String(e.studentId)))];
}

// Create a fee structure (admin)
// POST /api/finance/fees { gradeLevel, term, label, amount }
router.post('/fees', allowRoles('school_admin', 'super_admin'), async (req, res) => {
    try {
        const schoolId = schoolOf(req);
        const { gradeLevel, term, label = 'Tuition', amount } = req.body;
        if (gradeLevel == null || !term || amount == null) {
            return res.status(400).json({ message: 'gradeLevel, term and amount are required' });
        }
        const fee = await FeeStructure.create({ schoolId, gradeLevel, term, label, amount });
        res.status(201).json(fee);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

// List fee structures (admin)
// GET /api/finance/fees
router.get('/fees', allowRoles('school_admin', 'super_admin'), async (req, res) => {
    try {
        const schoolId = schoolOf(req);
        const list = await FeeStructure.find({ schoolId }).sort({ gradeLevel: 1, term: 1, label: 1 }).lean();
        res.json(list);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

// Generate invoices for all active students at a grade (admin)
// POST /api/finance/invoices/generate { feeStructureId } OR { gradeLevel, term, amount, description, dueDate }
router.post('/invoices/generate', allowRoles('school_admin', 'super_admin'), async (req, res) => {
    try {
        const schoolId = schoolOf(req);
        let { feeStructureId, gradeLevel, term, amount, description, dueDate } = req.body;

        let feeStructure = null;
        if (feeStructureId) {
            feeStructure = await FeeStructure.findOne({ _id: feeStructureId, schoolId }).lean();
            if (!feeStructure) return res.status(404).json({ message: 'Fee structure not found' });
            gradeLevel = feeStructure.gradeLevel;
            term = feeStructure.term;
            amount = feeStructure.amount;
            description = description || `${feeStructure.label} - ${feeStructure.term}`;
        }

        if (gradeLevel == null || amount == null) {
            return res.status(400).json({ message: 'gradeLevel and amount are required' });
        }
        if (!description) description = term ? `Fee - ${term}` : 'Fee';
        const due = dueDate ? new Date(dueDate) : new Date();

        const studentIds = await studentsAtGrade(schoolId, Number(gradeLevel));

        let created = 0;
        for (const studentId of studentIds) {
            const exists = await Invoice.findOne({
                schoolId, studentId, description, status: 'unpaid',
            }).lean();
            if (exists) continue;
            await Invoice.create({
                schoolId, studentId,
                feeStructureId: feeStructure ? feeStructure._id : null,
                description, amount, dueDate: due,
            });
            created += 1;
        }
        res.status(201).json({ created });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

// List invoices — scoped by role (admin: all; parent: own children; student: self)
// GET /api/finance/invoices?status=&studentId=
router.get('/invoices', async (req, res) => {
    try {
        const schoolId = schoolOf(req);
        const role = req.user.role;
        const query = { schoolId };

        if (role === 'school_admin' || role === 'super_admin') {
            if (req.query.status) query.status = req.query.status;
            if (req.query.studentId) query.studentId = req.query.studentId;
        } else if (role === 'parent') {
            query.studentId = { $in: req.user.parentOf || [] };
        } else if (role === 'student') {
            query.studentId = req.user._id;
        } else {
            return res.status(403).json({ message: 'Access denied: insufficient permissions' });
        }

        // Opt-in pagination. Preserves the .lean() shape, populate, sort and
        // the on-read overdue reconciliation.
        const paginated = isPaginated(req.query);
        let page = 1;
        let limit = 20;
        let total = 0;
        if (paginated) {
            const rawPage = parseInt(req.query.page, 10);
            const rawLimit = parseInt(req.query.limit, 10);
            page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
            limit = Number.isFinite(rawLimit) ? rawLimit : 20;
            limit = Math.min(Math.max(limit, 1), 100);
            total = await Invoice.countDocuments({ ...query });
        }

        let listQuery = Invoice.find(query).sort({ dueDate: 1, createdAt: -1 })
            .populate('studentId', 'name');
        if (paginated) listQuery = listQuery.skip((page - 1) * limit).limit(limit);
        const list = await listQuery.lean();

        const now = new Date();
        const overdueIds = [];
        for (const inv of list) {
            if (inv.status === 'unpaid' && inv.dueDate && new Date(inv.dueDate) < now) {
                inv.status = 'overdue';
                overdueIds.push(inv._id);
            }
        }
        if (overdueIds.length) {
            await Invoice.updateMany({ _id: { $in: overdueIds } }, { $set: { status: 'overdue' } });
        }

        if (paginated) {
            return res.json({ items: list, total, page, limit, pages: Math.ceil(total / limit) });
        }
        res.json(list);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

// Record a payment against an invoice (admin)
// PATCH /api/finance/invoices/:id/pay { amount }
router.patch('/invoices/:id/pay', allowRoles('school_admin', 'super_admin'), async (req, res) => {
    try {
        const schoolId = schoolOf(req);
        const { amount } = req.body;
        if (amount == null) return res.status(400).json({ message: 'amount is required' });

        const invoice = await Invoice.findOne({ _id: req.params.id, schoolId });
        if (!invoice) return res.status(404).json({ message: 'Not found' });

        invoice.paidAmount = (invoice.paidAmount || 0) + Number(amount);
        if (invoice.paidAmount >= invoice.amount) {
            invoice.status = 'paid';
            invoice.paidAt = new Date();
        } else {
            invoice.status = 'partial';
        }
        await invoice.save();
        res.json(invoice);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

// Finance summary across the school (admin)
// GET /api/finance/summary
router.get('/summary', allowRoles('school_admin', 'super_admin'), async (req, res) => {
    try {
        const schoolId = schoolOf(req);
        const sid = typeof schoolId === 'string'
            ? new (await import('mongoose')).default.Types.ObjectId(schoolId)
            : schoolId;

        const now = new Date();
        const [agg] = await Invoice.aggregate([
            { $match: { schoolId: sid } },
            {
                $group: {
                    _id: null,
                    totalInvoiced: { $sum: '$amount' },
                    totalCollected: { $sum: '$paidAmount' },
                    overdueCount: {
                        $sum: {
                            $cond: [
                                {
                                    $or: [
                                        { $eq: ['$status', 'overdue'] },
                                        { $and: [{ $eq: ['$status', 'unpaid'] }, { $lt: ['$dueDate', now] }] },
                                    ],
                                },
                                1, 0,
                            ],
                        },
                    },
                },
            },
        ]);

        const totalInvoiced = agg ? agg.totalInvoiced : 0;
        const totalCollected = agg ? agg.totalCollected : 0;
        res.json({
            totalInvoiced,
            totalCollected,
            totalOutstanding: totalInvoiced - totalCollected,
            overdueCount: agg ? agg.overdueCount : 0,
        });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

// Start online checkout for a single invoice (parent pays own child's, or
// student self, or admin). Returns a payment session; the invoice is marked paid
// later by POST /api/finance/webhook. In sandbox mode (no STRIPE_SECRET_KEY) the
// returned url points back at the webhook so payment is fully testable with zero
// external accounts.
// POST /api/finance/invoices/:id/checkout { successUrl?, cancelUrl? }
router.post('/invoices/:id/checkout', async (req, res) => {
    try {
        const schoolId = schoolOf(req);
        const invoice = await Invoice.findOne({ _id: req.params.id, schoolId });
        if (!invoice) return res.status(404).json({ message: 'Invoice not found' });

        // authorization
        const role = req.user.role;
        const ownsIt =
            role === 'school_admin' || role === 'super_admin' ||
            (role === 'parent' && (req.user.parentOf || []).map(String).includes(String(invoice.studentId))) ||
            (role === 'student' && String(invoice.studentId) === String(req.user._id));
        if (!ownsIt) return res.status(403).json({ message: 'Not allowed to pay this invoice' });

        if (invoice.status === 'paid') {
            return res.status(400).json({ message: 'Invoice is already paid' });
        }

        const due = invoice.amount - (invoice.paidAmount || 0);
        const session = await createCheckoutSession({
            invoiceId: String(invoice._id),
            amount: due,
            currency: process.env.PAYMENT_CURRENCY || 'usd',
            schoolId: String(schoolId),
            successUrl: req.body.successUrl,
            cancelUrl: req.body.cancelUrl,
        });

        res.json({
            url: session.url,
            sessionId: session.sessionId,
            provider: session.provider,
            sandbox: session.sandbox,
        });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

export default router;
