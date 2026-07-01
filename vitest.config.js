import { defineConfig } from 'vitest/config';

// Backend test config. The React app is tested separately (none yet); here we
// focus on the Express API + Mongoose layer against an in-memory MongoDB.
export default defineConfig({
    test: {
        environment: 'node',
        globals: true,
        include: ['tests/**/*.test.js'],
        setupFiles: ['tests/setup.js'],
        // mongodb-memory-server can take a few seconds to download/boot the first time.
        testTimeout: 30000,
        hookTimeout: 60000,
        // Run serially to keep a single shared in-memory Mongo instance deterministic.
        pool: 'forks',
        poolOptions: { forks: { singleFork: true } },
        coverage: {
            provider: 'v8',
            reporter: ['text', 'text-summary', 'html'],
            // Phase 1 gate scope: the security-critical routes (auth, school) plus
            // the whole reliability layer (middleware, soft-delete plugin, pagination,
            // logger). The remaining role routes are exercised by the Phase 2 E2E gate.
            include: [
                'server/routes/auth.js',
                'server/routes/school.js',
                'server/middleware/**',
                'server/plugins/softDelete.js',
                'server/utils/paginate.js',
                'server/utils/logger.js',
            ],
            exclude: ['server/seed*.js', 'server/migrations/**', 'server/**/*.test.js'],
            // Phase 1 gate: ≥60% on the critical routes/reliability layer.
            thresholds: { lines: 60, functions: 60, statements: 60, branches: 50 },
        },
    },
});
