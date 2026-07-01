// Ports server/migrations/001_add_default_school.js into migrate-mongo format.
//
// Uses the raw native MongoDB driver `db` handle (NOT mongoose models) because
// migrate-mongo passes a driver Db instance. `up` is idempotent; `down` only
// reverses what is safe (removes the default school/subject it created and
// unsets the schoolId it stamped onto users — never deletes user records).

const SCHOOL_SUBDOMAIN = 'novora';
const SCHOOL_NAME = 'Novora Academy';
const SUBJECT_TITLE = 'Theory of Computation';

module.exports = {
  async up(db) {
    // 1. Create or find the default School.
    const schools = db.collection('schools');
    let defaultSchool = await schools.findOne({ subdomain: SCHOOL_SUBDOMAIN });
    if (!defaultSchool) {
      const now = new Date();
      const res = await schools.insertOne({
        name: SCHOOL_NAME,
        subdomain: SCHOOL_SUBDOMAIN,
        subscriptionPlan: 'enterprise',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });
      defaultSchool = { _id: res.insertedId };
    }

    // 2. Assign schoolId to all non-super_admin users that lack one.
    await db.collection('users').updateMany(
      {
        role: { $ne: 'super_admin' },
        $or: [{ schoolId: null }, { schoolId: { $exists: false } }],
      },
      { $set: { schoolId: defaultSchool._id } },
    );

    // 3. Create or find the default Subject for this school.
    const subjects = db.collection('subjects');
    let defaultSubject = await subjects.findOne({
      schoolId: defaultSchool._id,
      title: SUBJECT_TITLE,
    });
    if (!defaultSubject) {
      const now = new Date();
      const res = await subjects.insertOne({
        schoolId: defaultSchool._id,
        title: SUBJECT_TITLE,
        description:
          'Introduction to DFAs, NFAs, Turing Machines, and computability theory.',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });
      defaultSubject = { _id: res.insertedId };
    }

    // 4. Attach orphaned chapters to the default subject.
    await db.collection('chapters').updateMany(
      { $or: [{ subjectId: null }, { subjectId: { $exists: false } }] },
      { $set: { subjectId: defaultSubject._id } },
    );
  },

  async down(db) {
    // Conservative reversal: only undo the structural objects this migration
    // created. We do NOT delete users, chapters, or progress data.
    const schools = db.collection('schools');
    const defaultSchool = await schools.findOne({ subdomain: SCHOOL_SUBDOMAIN });
    if (!defaultSchool) return;

    // Unset schoolId on users that point at the default school.
    await db.collection('users').updateMany(
      { schoolId: defaultSchool._id },
      { $set: { schoolId: null } },
    );

    // Remove the default subject created for this school (if still present).
    await db.collection('subjects').deleteOne({
      schoolId: defaultSchool._id,
      title: SUBJECT_TITLE,
    });

    // Finally remove the default school itself.
    await schools.deleteOne({ _id: defaultSchool._id });
  },
};
