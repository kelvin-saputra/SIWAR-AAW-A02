import { Kafka } from 'kafkajs';
import { db } from './db';
import { courses, enrollments } from './db/schema';
import { eq } from 'drizzle-orm';
import crypto from 'node:crypto';

const kafka = new Kafka({
  clientId: 'enrollment-worker',
  brokers: [process.env.KAFKA_BROKER || 'localhost:9092']
});

const consumer = kafka.consumer({ groupId: 'enrollment-processing-group' });

const producer = kafka.producer();

const startWorker = async () => {
  await consumer.connect();
  await producer.connect();
  
  await consumer.subscribe({ topic: 'enrollment.requested', fromBeginning: true });

  console.log('👷 [Enrollment Worker] Ready and listening for events...');

  await consumer.run({
    eachMessage: async ({ topic, partition, message }) => {
      if (!message.value) return;

      const eventData = JSON.parse(message.value.toString());
      console.log(`\n📥 [Worker] Received enrollment request: ${eventData.enrollmentId}`);
      
      const existingEnrollments = await db.select().from(enrollments).where(eq(enrollments.messageId, eventData.enrollmentId));
      if (existingEnrollments.length === 0) {
          await db.insert(enrollments).values({
              id: crypto.randomUUID(),
              messageId: eventData.enrollmentId,
              studentName: eventData.studentName,
              courseCode: eventData.courseId,
              status: 'PENDING'
          });
      }

      console.log(`[Worker] ⏳ Checking database via Drizzle for course capacity ${eventData.courseId}...`);
      await new Promise(resolve => setTimeout(resolve, 800)); 
      
      let finalStatus = 'REJECTED';
      let reason: string | null = null;

      const courseList = await db.select().from(courses).where(eq(courses.code, eventData.courseId));
      const course = courseList[0];

      if (!course) {
          reason = 'Course not found!';
      } else if (course.capacity <= 0) {
          reason = 'Course capacity is full!';
      } else {
          await db.update(courses)
            .set({ capacity: course.capacity - 1 })
            .where(eq(courses.code, eventData.courseId));
          
          finalStatus = 'CONFIRMED';
      }

      await db.update(enrollments)
        .set({ status: finalStatus, reason, updatedAt: new Date() })
        .where(eq(enrollments.messageId, eventData.enrollmentId));

      const processedEvent = {
        ...eventData,
        status: finalStatus,
        reason,
        courseCredits: course ? course.credits : 0,
        courseName: course ? course.name : '',
        processedAt: new Date().toISOString()
      };

      await producer.send({
        topic: 'enrollment.processed',
        messages: [{
            key: eventData.enrollmentId,
            value: JSON.stringify(processedEvent)
        }]
      });

      console.log(`📤 [Worker] Finished processing. Result: ${finalStatus}. Drizzle DB updated!`);
    },
  });
};

startWorker().catch(console.error);

process.on('SIGINT', async () => {
    await consumer.disconnect();
    await producer.disconnect();
    process.exit(0);
});
