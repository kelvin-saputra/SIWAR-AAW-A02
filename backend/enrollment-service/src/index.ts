import { Elysia, t } from 'elysia';
import { cors } from '@elysiajs/cors';
import { Kafka } from 'kafkajs';
import { db } from './db';
import { courses, enrollments } from './db/schema';
import { eq } from 'drizzle-orm';

const kafka = new Kafka({
  clientId: 'enrollment-api',
  brokers: [process.env.KAFKA_BROKER || 'localhost:9092']
});

const producer = kafka.producer();

const startProducer = async () => {
  await producer.connect();
  console.log('✅ [Enrollment API] Connected to Kafka Broker (Producer is Ready)');
};

startProducer().catch(console.error);

const app = new Elysia()
  .use(cors())
  .get('/api/courses', async () => {
    try {
      const allCourses = await db.select().from(courses);
      return allCourses;
    } catch (error) {
      console.error('❌ [Enrollment API] Failed to fetch courses:', error);
      return [];
    }
  })
  .get('/api/enrollments/:id', async ({ params }) => {
    try {
      const result = await db.select().from(enrollments).where(eq(enrollments.messageId, params.id));
      if (result.length === 0) return { status: 'PENDING', message: 'Request is still in queue or not found.' };
      return result[0];
    } catch (error) {
      return { status: 'ERROR', message: 'Failed to fetch status' };
    }
  })
  .post('/api/enrollments', async ({ body, set }) => {
    const enrollmentId = crypto.randomUUID(); 
    
    const eventPayload = {
      enrollmentId,
      studentName: body.studentName,
      courseId: body.courseId,
      timestamp: new Date().toISOString()
    };

    try {
      await producer.send({
        topic: 'enrollment.requested',
        messages: [{ 
            key: enrollmentId, 
            value: JSON.stringify(eventPayload) 
        }],
      });

      console.log(`📤 [Enrollment API] Published 'enrollment.requested' event for ${body.studentName}`);
      
      set.status = 202;
      return { 
        status: 'success', 
        message: 'Your enrollment request has been received and is being processed in the background.',
        data: { enrollmentId }
      };
    } catch (error) {
      console.error('❌ [Enrollment API] Failed to publish message:', error);
      set.status = 500;
      return { status: 'error', message: 'Internal Server Error' };
    }
  }, {
    body: t.Object({
      studentName: t.String(),
      courseId: t.String()
    })
  })
  .listen(3000);

console.log(`🚀 [Enrollment API] HTTP Server listening on port ${app.server?.port}`);

process.on('SIGINT', async () => {
    await producer.disconnect();
    process.exit(0);
});
