import mongoose from 'mongoose';
import { User } from '../src/models/User';
import dotenv from 'dotenv';

dotenv.config();

async function cleanupTestUsers() {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/shallmeet';
    console.log('Connecting to MongoDB:', mongoUri);
    
    await mongoose.connect(mongoUri);
    console.log('Connected to MongoDB');

    // Delete test users (you can modify this email list as needed)
    const testEmails = [
      'saurabhparmar2105@gmail.com',
      'test@example.com',
      'demo@test.com'
    ];

    for (const email of testEmails) {
      const result = await User.deleteOne({ email });
      console.log(`Deleted user ${email}:`, result.deletedCount > 0 ? 'SUCCESS' : 'NOT FOUND');
    }

    console.log('Cleanup completed');
    process.exit(0);
  } catch (error) {
    console.error('Error during cleanup:', error);
    process.exit(1);
  }
}

cleanupTestUsers();