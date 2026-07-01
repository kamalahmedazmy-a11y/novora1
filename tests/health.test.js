import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../server/app.js';

describe('health & framework-level responses', () => {
    it('GET /api/health returns 200 with db connected in tests', async () => {
        const res = await request(app).get('/api/health');
        expect(res.status).toBe(200);
        expect(res.body.status).toBe('ok');
        expect(res.body.db).toBe('connected');
        expect(typeof res.body.uptime).toBe('number');
        expect(typeof res.body.timestamp).toBe('string');
    });

    it('unknown /api route returns a JSON 404 (never HTML)', async () => {
        const res = await request(app).get('/api/does-not-exist');
        expect(res.status).toBe(404);
        expect(res.headers['content-type']).toMatch(/json/);
        expect(res.body.message).toMatch(/Route not found/);
    });
});
