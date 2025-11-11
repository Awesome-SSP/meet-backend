import mongoose, { Schema, Document, Types } from 'mongoose';
import bcrypt from 'bcryptjs';

// User Interface
export interface IUser extends Document {
  _id: Types.ObjectId;
  email: string;
  username: string;
  password: string;
  phone?: string;
  coins: number;
  profile: {
    firstName: string;
    lastName: string;
    phoneNumber?: string;
    dateOfBirth: Date;
    gender: 'male' | 'female' | 'non-binary' | 'other';
    bio?: string;
    interests: string[];
    photos: Array<{
      url: string;
      isMain: boolean;
      order: number;
    }>;
    location?: {
      type: 'Point';
      coordinates: [number, number]; // [longitude, latitude]
      address?: string;
      city?: string;
      country?: string;
    };
    preferences: {
      ageRange: {
        min: number;
        max: number;
      };
      maxDistance: number;
      genderPreference: string[];
    };
    // Admin / moderation fields
    role?: 'user' | 'moderator' | 'admin';
    isAdmin?: boolean;
    status?: 'active' | 'banned' | 'pending';
    bannedAt?: Date;
    bannedBy?: Types.ObjectId;
    banReason?: string;
  };
  verification: {
    email: boolean;
    phone: boolean;
    identity: boolean;
  };
  subscription: {
    type: 'free' | 'premium' | 'vip';
    expiresAt?: Date;
    features: string[];
  };
  settings: {
    visibility: boolean;
    showAge: boolean;
    showDistance: boolean;
    notifications: {
      matches: boolean;
      messages: boolean;
      likes: boolean;
      video: boolean;
    };
  };
  lastSeen: Date;
  lastActive?: Date;
  isOnline: boolean;
  blockedUsers: Types.ObjectId[];
  reportedUsers: Types.ObjectId[];
  deviceTokens: string[]; // For push notifications
  createdAt: Date;
  updatedAt: Date;
  comparePassword(candidatePassword: string): Promise<boolean>;
}

// User Schema
const UserSchema = new Schema<IUser>({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  username: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    minlength: 3,
    maxlength: 30,
    match: /^[a-z0-9_]+$/,
  },
  password: {
    type: String,
    required: true,
    minlength: 6,
  },
  coins: {
    type: Number,
    default: 1000,
    min: 0,
  },
  phone: {
    type: String,
    sparse: true,
    unique: true,
  },
  profile: {
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    phoneNumber: { type: String, sparse: true },
    dateOfBirth: { type: Date, required: true },
    gender: {
      type: String,
      enum: ['male', 'female', 'non-binary', 'other'],
      required: true,
    },
    bio: { type: String, maxlength: 500 },
    interests: [{ type: String, trim: true }],
    photos: [{
      url: { type: String, required: true },
      isMain: { type: Boolean, default: false },
      order: { type: Number, default: 0 },
    }],
    location: {
      type: {
        type: String,
        enum: ['Point'],
      },
      coordinates: {
        type: [Number],
        index: '2dsphere',
      },
      address: String,
      city: String,
      country: String,
    },
    preferences: {
      ageRange: {
        min: { type: Number, default: 18, min: 18 },
        max: { type: Number, default: 50, max: 100 },
      },
      maxDistance: { type: Number, default: 50, max: 500 },
      genderPreference: [{ type: String }],
    },
    // Admin / moderation fields
    role: { type: String, enum: ['user', 'moderator', 'admin'], default: 'user' },
    isAdmin: { type: Boolean, default: false },
    status: { type: String, enum: ['active', 'banned', 'pending'], default: 'active' },
    bannedAt: { type: Date },
    bannedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    banReason: { type: String },
  },
  verification: {
    email: { type: Boolean, default: false },
    phone: { type: Boolean, default: false },
    identity: { type: Boolean, default: false },
  },
  subscription: {
    type: {
      type: String,
      enum: ['free', 'premium', 'vip'],
      default: 'free',
    },
    expiresAt: Date,
    features: [{ type: String }],
  },
  settings: {
    visibility: { type: Boolean, default: true },
    showAge: { type: Boolean, default: true },
    showDistance: { type: Boolean, default: true },
    notifications: {
      matches: { type: Boolean, default: true },
      messages: { type: Boolean, default: true },
      likes: { type: Boolean, default: true },
      video: { type: Boolean, default: true },
    },
  },
  lastSeen: { type: Date, default: Date.now },
  // Last active timestamp (admin routes expect this field)
  lastActive: { type: Date, default: Date.now },
  isOnline: { type: Boolean, default: false },
  blockedUsers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  reportedUsers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  deviceTokens: [{ type: String }],
}, {
  timestamps: true,
  toJSON: {
    transform: function(doc: any, ret: any) {
      ret.id = ret._id;
      delete ret._id;
      delete ret.password;
      delete ret.__v;
      return ret;
    },
  },
});

// Indexes (email and phone already have unique indexes from schema definition)
UserSchema.index({ 'profile.location': '2dsphere' });
UserSchema.index({ lastSeen: 1 });
UserSchema.index({ 'profile.dateOfBirth': 1 });

// Password hashing middleware
UserSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error: any) {
    next(error);
  }
});

// Compare password method
UserSchema.methods.comparePassword = async function(candidatePassword: string): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password);
};

export const User = mongoose.model<IUser>('User', UserSchema);