import { db } from './index';
import { courses } from './schema';
import crypto from 'node:crypto';

async function main() {
  console.log('🌱 Seeding database...');

  await db.insert(courses).values([
    {
      id: crypto.randomUUID(),
      code: 'CS101',
      name: 'Programming Foundations',
      credits: 4,
      capacity: 2
    },
    {
      id: crypto.randomUUID(),
      code: 'CS102',
      name: 'Data Structures and Algorithms',
      credits: 4,
      capacity: 3
    },
    {
      id: crypto.randomUUID(),
      code: 'CS201',
      name: 'Object Oriented Programming',
      credits: 3,
      capacity: 2
    },
    {
      id: crypto.randomUUID(),
      code: 'CS202',
      name: 'Database Systems',
      credits: 4,
      capacity: 1
    },
    {
      id: crypto.randomUUID(),
      code: 'CS301',
      name: 'Operating Systems',
      credits: 3,
      capacity: 4
    },
    {
      id: crypto.randomUUID(),
      code: 'CS302',
      name: 'Computer Networks',
      credits: 3,
      capacity: 2
    },
    {
      id: crypto.randomUUID(),
      code: 'CS401',
      name: 'Artificial Intelligence',
      credits: 3,
      capacity: 1
    },
    {
      id: crypto.randomUUID(),
      code: 'CS402',
      name: 'Software Engineering',
      credits: 4,
      capacity: 5
    }
  ]).onConflictDoNothing({ target: courses.code });

  console.log('✅ Database seeded!');
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Database seed failed:", err);
  process.exit(1);
});
