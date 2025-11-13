import { databaseService } from '../services/database';
import mongoose from 'mongoose';
import { User } from '../models';
import { Match, Like } from '../models/Match';
import { Message, Conversation } from '../models/Message';

// Demo users to seed
const demoUsers = [
  {
    email: 'alice@example.com',
    username: 'alice',
    password: 'Password1!',
    firstName: 'Alice',
    lastName: 'Anderson',
    gender: 'female',
    dob: '1995-05-15',
    phoneNumber: '+15550000001',
  },
  {
    email: 'bob@example.com',
    username: 'bob',
    password: 'Password1!',
    firstName: 'Bob',
    lastName: 'Brown',
    gender: 'male',
    dob: '1992-03-22',
    phoneNumber: '+15550000002',
  },
  {
    email: 'carol@example.com',
    username: 'carol',
    password: 'Password1!',
    firstName: 'Carol',
    lastName: 'Clark',
    gender: 'female',
    dob: '1990-08-09',
    phoneNumber: '+15550000003',
  },
  {
    email: 'dave@example.com',
    username: 'dave',
    password: 'Password1!',
    firstName: 'Dave',
    lastName: 'Dawson',
    gender: 'male',
    dob: '1988-12-01',
    phoneNumber: '+15550000004',
  },
  {
    email: 'eve@example.com',
    username: 'eve',
    password: 'Password1!',
    firstName: 'Eve',
    lastName: 'Edwards',
    gender: 'non-binary',
    dob: '1997-07-07',
    phoneNumber: '+15550000005',
  },
];

async function seedDemo() {
  try {
    console.log('Connecting to database for seeding...');
    await databaseService.connect();

    const createdUsers: any[] = [];

    for (const u of demoUsers) {
      const existing = await User.findOne({ email: u.email });
      if (existing) {
        console.log(`User exists: ${u.email}`);
        createdUsers.push(existing);
        continue;
      }

      const user = new User({
        email: u.email,
        username: u.username,
        password: u.password,
        profile: {
          firstName: u.firstName,
          lastName: u.lastName,
          phoneNumber: u.phoneNumber,
          dateOfBirth: new Date(u.dob),
          gender: u.gender,
          bio: `Hi, I'm ${u.firstName}. Looking to meet new people.`,
          interests: ['music', 'travel', 'food'],
          photos: [{ url: `https://picsum.photos/seed/${u.username}/400/400`, isMain: true, order: 0 }],
          preferences: {
            ageRange: { min: 18, max: 50 },
            maxDistance: 100,
            genderPreference: ['male', 'female', 'non-binary', 'other'],
          },
        },
        verification: { email: true, phone: false, identity: false },
        settings: {
          visibility: true,
          showAge: true,
          showDistance: true,
          notifications: { matches: true, messages: true, likes: true, video: true },
        },
        coins: 500,
      });

      await user.save();
      console.log(`Created user: ${u.email}`);
      createdUsers.push(user);
    }

    // Create a match between first two users if not exists
    const [userA, userB] = createdUsers;
    if (userA && userB) {
      const existingMatch = await Match.findOne({ users: { $all: [userA._id, userB._id] } });
      let match;
      if (!existingMatch) {
        match = new Match({ users: [userA._id, userB._id], status: 'matched', initiatedBy: userA._id, matchedAt: new Date(), lastActivity: new Date() });
        await match.save();
        console.log(`Created match between ${userA.email} and ${userB.email}`);
      } else {
        match = existingMatch;
        console.log('Match already exists between first two users');
      }

      // Create conversation and some messages
      const existingConvo = await Conversation.findOne({ matchId: match._id });
      let convo;
      if (!existingConvo) {
  convo = new Conversation({ matchId: match._id, participants: [userA._id, userB._id], lastMessage: { content: 'Hey! Nice to meet you', sender: userA._id, timestamp: new Date(), messageType: 'text' }, unreadCount: new Map([[userB._id.toString(), 1]]) });
        await convo.save();
        console.log('Created conversation for match');
      } else {
        convo = existingConvo;
      }

      const msgCount = await Message.countDocuments({ matchId: match._id });
      if (msgCount === 0) {
        const m1 = new Message({ matchId: match._id, sender: userA._id, receiver: userB._id, content: { type: 'text', text: 'Hey! Nice to meet you' } });
        const m2 = new Message({ matchId: match._id, sender: userB._id, receiver: userA._id, content: { type: 'text', text: 'Nice to meet you too! How are you?' } });
        await m1.save();
        await m2.save();
        console.log('Seeded messages for the match');
      }
    }

    console.log('Seeding complete.');
    process.exit(0);
  } catch (error) {
    console.error('Seed failed:', error);
    process.exit(1);
  }
}

seedDemo();
