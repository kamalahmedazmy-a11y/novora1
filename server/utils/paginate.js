// Opt-in pagination helper for list endpoints.
//
// Endpoints stay backward compatible: callers that pass neither `page` nor
// `limit` keep receiving the raw array they always did. When either query
// param is present, the route returns the `{ items, total, page, limit, pages }`
// envelope instead.

/**
 * True when the request explicitly asked for pagination.
 * @param {object} reqQuery - Express `req.query`
 */
export function isPaginated(reqQuery) {
    return reqQuery?.page !== undefined || reqQuery?.limit !== undefined;
}

/**
 * Run a paginated find against a Mongoose model.
 *
 * @param {import('mongoose').Model} model
 * @param {object} filter - Mongo filter (already tenant/role-scoped by caller)
 * @param {object} reqQuery - Express `req.query` (reads `page`, `limit`)
 * @param {object} [opts]
 * @param {number} [opts.defaultLimit=20]
 * @param {number} [opts.maxLimit=100]
 * @param {object} [opts.sort={createdAt:-1}]
 * @param {*} [opts.populate] - passed to `.populate()` if provided
 * @param {*} [opts.select] - passed to `.select()` if provided
 * @returns {Promise<{items: any[], total: number, page: number, limit: number, pages: number}>}
 */
export async function paginate(model, filter, reqQuery, opts = {}) {
    const defaultLimit = opts.defaultLimit ?? 20;
    const maxLimit = opts.maxLimit ?? 100;

    const rawPage = parseInt(reqQuery?.page, 10);
    const rawLimit = parseInt(reqQuery?.limit, 10);

    const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
    let limit = Number.isFinite(rawLimit) ? rawLimit : defaultLimit;
    limit = Math.min(Math.max(limit, 1), maxLimit);

    let query = model
        .find(filter)
        .sort(opts.sort || { createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit);

    if (opts.populate) query = query.populate(opts.populate);
    if (opts.select) query = query.select(opts.select);

    // Use a shallow clone of the filter for the count so a mutated query object
    // is never reused.
    const items = await query;
    const total = await model.countDocuments({ ...filter });

    return {
        items,
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
    };
}
