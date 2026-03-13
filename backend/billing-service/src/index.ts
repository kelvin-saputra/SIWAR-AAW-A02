import { Kafka } from 'kafkajs';

const kafka = new Kafka({
  clientId: 'billing-service',
  brokers: [process.env.KAFKA_BROKER || 'localhost:9092']
});

const consumer = kafka.consumer({ groupId: 'billing-group' });

const startService = async () => {
  await consumer.connect();
  
  await consumer.subscribe({ topic: 'enrollment.processed', fromBeginning: true });

  console.log('💳 [Billing Service] (BOP/SKS Billing System) Ready to calculate bills...');

  await consumer.run({
    eachMessage: async ({ topic, partition, message }) => {
      if (!message.value) return;

      const data = JSON.parse(message.value.toString());
      
      if (data.status === 'CONFIRMED') {
          console.log(`\n📥 [Billing Service] Student ${data.studentName} successfully enrolled in ${data.courseId} (${data.courseName}).`);
          console.log(`[Billing Service] ⏳ Calculating SKS bill for ${data.courseCredits} credits...`);
          
          await new Promise(resolve => setTimeout(resolve, 1500));
          
          const pricePerCredit = 500000;
          const totalBill = data.courseCredits * pricePerCredit;
          
          console.log(`[Billing Service] ✅ New Bill: Rp ${totalBill.toLocaleString('id-ID')} (Invoice: INV-${data.enrollmentId.substr(0,6)}) issued for ${data.studentName}.`);
      }
    },
  });
};

startService().catch(console.error);

process.on('SIGINT', async () => {
    await consumer.disconnect();
    process.exit(0);
});
