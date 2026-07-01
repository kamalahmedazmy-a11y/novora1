import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import School from '../server/models/School.js';
import User from '../server/models/User.js';

// Mint an access token shaped exactly like server/routes/auth.js issues
// (payload { id, schoolId, role }) so authMiddleware accepts it.
export const tokenFor = (user) =>
    jwt.sign(
        { id: user._id, schoolId: user.schoolId || null, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: '15m' },
    );

export const hash = (pw) => bcrypt.hashSync(pw, 8);

// Create a school. Tenant plugin scopes most queries by schoolId, so tests
// generally create their data under a known school.
export const makeSchool = (overrides = {}) =>
    School.create({ name: 'Test School', subdomain: `s-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, ...overrides });

// Create a user (password pre-hashed) under a school.
export const makeUser = ({ school, role = 'student', email, password = 'Password123!', ...rest }) =>
    User.create({
        schoolId: school ? school._id : null,
        name: rest.name || `${role}-user`,
        email: email || `${role}-${Math.random().toString(36).slice(2, 8)}@test.io`,
        password: hash(password),
        role,
        isVerified: true,
        ...rest,
    });

// Convenience: make a school + an admin user + their token in one call.
export const makeSchoolWithAdmin = async () => {
    const school = await makeSchool();
    const admin = await makeUser({ school, role: 'school_admin', email: `admin-${Date.now()}@test.io` });
    return { school, admin, token: tokenFor(admin) };
};
