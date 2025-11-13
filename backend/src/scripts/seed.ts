import { databaseService } from '../services/database';
import { User } from '../models';

// Development-only seed for admin user
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@site.com';
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'AdminPass123!';

async function seedAdmin() {
  try {
    console.log('Connecting to database for seeding...');
    await databaseService.connect();

    // Check if admin already exists
    const existing = await User.findOne({ email: ADMIN_EMAIL });
    if (existing) {
      console.log(`Admin user already exists: ${ADMIN_EMAIL}`);
      process.exit(0);
    }

    // Create admin user
    const admin = new User({
      email: ADMIN_EMAIL,
      username: ADMIN_USERNAME,
      password: ADMIN_PASSWORD,
      profile: {
        firstName: 'Admin',
        lastName: 'User',
        dateOfBirth: new Date('1990-01-01'),
        gender: 'other',
        interests: [],
        photos: [],
        preferences: {
          ageRange: { min: 18, max: 99 },
          maxDistance: 500,
          genderPreference: ['male', 'female', 'non-binary', 'other']
        },
        role: 'admin',
        isAdmin: true,
        status: 'active'
      },
      settings: {
        visibility: true,
        showAge: true,
        showDistance: true,
        notifications: {
          matches: true,
          messages: true,
          likes: true,
          video: true,
        }
      },
      verification: { email: true, phone: false, identity: false },
      coins: 1000,
    });

    await admin.save();
    console.log(`Created admin user: ${ADMIN_EMAIL} / password: ${ADMIN_PASSWORD}`);
    process.exit(0);
  } catch (error) {
    console.error('Seed failed:', error);
    process.exit(1);
  }
}

seedAdmin();
