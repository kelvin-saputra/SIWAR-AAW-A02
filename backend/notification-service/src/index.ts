import { Kafka } from 'kafkajs';

const kafka = new Kafka({
  clientId: 'notification-service',
  brokers: [process.env.KAFKA_BROKER || 'localhost:9092']
});

const consumer = kafka.consumer({ groupId: 'notification-group' });

const startService = async () => {
  await consumer.connect();
  
  await consumer.subscribe({ topic: 'enrollment.processed', fromBeginning: true });

  console.log('📧 [Notification Service] Ready to send notifications...');

  await consumer.run({
    eachMessage: async ({ message }) => {
      if (!message.value) return;

      const data = JSON.parse(message.value.toString());
      console.log(`\n📥 [Notification Service] Received processed event for ${data.enrollmentId}`);
      
      if (data.status === 'CONFIRMED') {
          console.log(`[Notification Service] ✅ Sending SUCCESS notification to ${data.studentName}: "Welcome! Your enrollment for ${data.courseId} is confirmed."`);
      } else {
          console.log(`[Notification Service] ❌ Sending REJECTION notification to ${data.studentName}: "Sorry, your enrollment for ${data.courseId} was rejected. Reason: ${data.reason}"`);
      }
    },
  });
};

startService().catch(console.error);

process.on('SIGINT', async () => {
    await consumer.disconnect();
    process.exit(0);
});
