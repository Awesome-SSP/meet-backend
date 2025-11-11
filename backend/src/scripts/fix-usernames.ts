/**
 * Migration script to fix users missing username field
 * Run this once to update existing users
 */

import mongoose from 'mongoose';
import { config } from '../config/environment';
import { User } from '../models/User';
import { logger } from '../services';

async function fixMissingUsernames() {
  try {
    // Connect to database
    await mongoose.connect(config.mongodb.uri);
    logger.info('Connected to MongoDB for user migration');

    // Find users without username or with empty username
    const usersWithoutUsername = await User.find({
      $or: [
        { username: { $exists: false } },
        { username: null },
        { username: '' }
      ]
    });

    logger.info(`Found ${usersWithoutUsername.length} users without username`);

    for (const user of usersWithoutUsername) {
      // Generate username from email
      const emailPrefix = user.email.split('@')[0];
      let baseUsername = emailPrefix.toLowerCase().replace(/[^a-z0-9_]/g, '_');
      
      // Ensure username is unique
      let username = baseUsername;
      let counter = 1;
      
      while (await User.findOne({ username })) {
        username = `${baseUsername}_${counter}`;
        counter++;
      }

      // Update user with new username using updateOne to bypass validation
      await User.updateOne(
        { _id: user._id },
        { $set: { username } }
      );

      logger.info(`Updated user ${user.email} with username: ${username}`);
    }

    logger.info('User migration completed successfully');
    await mongoose.disconnect();
    
  } catch (error) {
    logger.error('Migration failed:', error);
    throw error;
  }
}

// Run migration if called directly
if (require.main === module) {
  fixMissingUsernames()
    .then(() => {
      console.log('Migration completed successfully');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Migration failed:', error);
      process.exit(1);
    });
}

export { fixMissingUsernames };