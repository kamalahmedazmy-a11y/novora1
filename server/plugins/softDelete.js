// Soft-delete plugin (Phase 1, task 1.7).
//
// Adds `isDeleted` / `deletedAt` fields to every schema it is applied to, and
// transparently filters out soft-deleted documents from reads/updates unless a
// query opts in via `.setOptions({ withDeleted: true })`.
//
// Registered globally in app.js AFTER the tenant plugin. Both plugins add pre
// hooks on the same query ops; every hook here always calls next() so the
// tenant plugin's hooks still run.

function softDeletePlugin(schema) {
    // Idempotent: if this plugin was already applied to the schema (e.g. the
    // plugin got registered globally more than once), don't stack a second set
    // of fields/hooks.
    if (schema.path('isDeleted')) return;

    schema.add({
        isDeleted: { type: Boolean, default: false, index: true },
        deletedAt: { type: Date, default: null },
    });

    // Mongoose 9 query middleware is sync/promise-style and is NOT passed a
    // `next` callback — a sync hook that returns is the correct form. Returning
    // early (without modifying the query) opts the caller into seeing deleted docs.
    const applySoftDeleteFilter = function () {
        if (this.getOptions().withDeleted) return;
        this.where({ isDeleted: { $ne: true } });
    };

    schema.pre('find', applySoftDeleteFilter);
    schema.pre('findOne', applySoftDeleteFilter);
    schema.pre('findOneAndUpdate', applySoftDeleteFilter);
    schema.pre('countDocuments', applySoftDeleteFilter);
    schema.pre('count', applySoftDeleteFilter);
    schema.pre('updateMany', applySoftDeleteFilter);
    schema.pre('updateOne', applySoftDeleteFilter);

    schema.methods.softDelete = function () {
        this.isDeleted = true;
        this.deletedAt = new Date();
        return this.save();
    };

    schema.methods.restore = function () {
        this.isDeleted = false;
        this.deletedAt = null;
        return this.save();
    };

    schema.statics.findDeleted = function (filter = {}) {
        return this.find({ ...filter, isDeleted: true }).setOptions({ withDeleted: true });
    };
}

export default softDeletePlugin;
