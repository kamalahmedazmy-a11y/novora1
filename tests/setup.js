import { beforeAll, afterAll, afterEach } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { tenantPlugin } from '../server/middleware/tenantMiddleware.js';
import softDeletePlugin from '../server/plugins/softDelete.js';

// Ensure the app sees a JWT secret and test mode before anything imports it.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-phase1';
process.env.LOG_LEVEL = 'silent';
// No SENTRY_DSN in tests → Sentry stays a no-op.
delete process.env.SENTRY_DSN;

// Register the global Mongoose plugins BEFORE any model is compiled. In the real
// app this happens in server/app.js, but unit tests may import models directly
// without importing app.js — and a model is compiled (and its plugins frozen)
// exactly once. Registering here guarantees every model gets tenant + soft-delete
// behavior regardless of which test file loads it first. Guarded so repeated
// setup-file runs don't stack duplicate registrations.
if (!globalThis.__novoraPluginsRegistered) {
    mongoose.plugin(tenantPlugin);
    mongoose.plugin(softDeletePlugin);
    globalThis.__novoraPluginsRegistered = true;
}

let mongod;

beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    const uri = mongod.getUri();
    await mongoose.connect(uri);
});

afterEach(async () => {
    // Clean every collection between tests for isolation.
    const { collections } = mongoose.connection;
    for (const key of Object.keys(collections)) {
        await collections[key].deleteMany({});
    }
});

afterAll(async () => {
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
});
