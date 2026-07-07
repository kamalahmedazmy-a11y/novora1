// Ships the two required Novora Kids math lessons out of the box, per school,
// so no admin authoring is needed before the module can be used. Idempotent
// (findOne before insert), mirrors 20260629000000-add-default-school.cjs's
// native-driver style.
//
// Deliberately does NOT create a final Exam here: Exam requires a specific
// classroomId + teacherId (it's inherently classroom/teacher-scoped), and no
// classroom has gradeLevel set to a Kids grade until a school_admin opts one
// in via PATCH /api/school/classrooms/:id. Once a teacher is scheduled for a
// Kids-grade classroom, they create the final exam the same way as any other
// exam, via the existing (reused) exam authoring flow, selecting this subject.

const SUBJECT_TITLE = 'Math (Kids)';

const CHAPTERS = [
  {
    id: 1,
    title: 'Addition',
    order: 1,
    description: 'Drag apples into the basket to practice addition.',
    content: JSON.stringify({
      version: 1,
      activityType: 'addition',
      instructions: {
        en: 'Drag apples into the basket!',
        ar: 'اسحب التفاحات إلى السلة!',
      },
      config: { imageKey: 'apple', sceneKey: 'tree_basket', operandStart: 4, operandDelta: 3, starsPerStep: 1 },
    }),
  },
  {
    id: 2,
    title: 'Subtraction',
    order: 2,
    description: 'Take apples out of the basket to practice subtraction.',
    content: JSON.stringify({
      version: 1,
      activityType: 'subtraction',
      instructions: {
        en: 'Take apples out of the basket!',
        ar: 'أخرج التفاحات من السلة!',
      },
      config: { imageKey: 'apple', sceneKey: 'tree_basket', operandStart: 10, operandDelta: -3, starsPerStep: 1 },
    }),
  },
];

module.exports = {
  async up(db) {
    const schools = db.collection('schools');
    const subjects = db.collection('subjects');
    const chapters = db.collection('chapters');

    const allSchools = await schools.find({}).toArray();

    for (const school of allSchools) {
      let subject = await subjects.findOne({ schoolId: school._id, title: SUBJECT_TITLE });
      if (!subject) {
        const now = new Date();
        const res = await subjects.insertOne({
          schoolId: school._id,
          title: SUBJECT_TITLE,
          description: 'Interactive addition and subtraction lessons for Novora Kids.',
          isActive: true,
          isKidsSubject: true,
          createdAt: now,
          updatedAt: now,
        });
        subject = { _id: res.insertedId };
      }

      for (const ch of CHAPTERS) {
        const exists = await chapters.findOne({ subjectId: subject._id, id: ch.id });
        if (exists) continue;
        const now = new Date();
        await chapters.insertOne({
          subjectId: subject._id,
          id: ch.id,
          title: ch.title,
          description: ch.description,
          content: ch.content,
          contentType: 'interactive',
          order: ch.order,
          createdAt: now,
          updatedAt: now,
        });
      }
    }
  },

  async down(db) {
    const subjects = db.collection('subjects');
    const chapters = db.collection('chapters');

    const kidsSubjects = await subjects.find({ title: SUBJECT_TITLE }).toArray();
    for (const subject of kidsSubjects) {
      await chapters.deleteMany({ subjectId: subject._id, id: { $in: CHAPTERS.map(c => c.id) } });
      await subjects.deleteOne({ _id: subject._id });
    }
  },
};
