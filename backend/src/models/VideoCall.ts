import mongoose, { Schema, Document, Types } from 'mongoose';

// Video Call Interface
export interface IVideoCall extends Document {
  _id: Types.ObjectId;
  matchId: Types.ObjectId;
  caller: Types.ObjectId;
  receiver: Types.ObjectId;
  twilioRoomSid?: string;
  twilioRoomName: string;
  status: 'initiated' | 'ringing' | 'answered' | 'ended' | 'missed' | 'rejected' | 'busy';
  startedAt?: Date;
  endedAt?: Date;
  duration?: number; // in seconds
  quality: {
    rating?: number; // 1-5 stars
    feedback?: string;
    issues?: string[];
  };
  participants: Array<{
    user: Types.ObjectId;
    joinedAt?: Date;
    leftAt?: Date;
    connectionQuality?: 'poor' | 'fair' | 'good' | 'excellent';
  }>;
  recording?: {
    enabled: boolean;
    url?: string;
    duration?: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

// Notification Interface
export interface INotification extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  type: 'match' | 'like' | 'super_like' | 'message' | 'video_call' | 'system' | 'promotion';
  title: string;
  message: string;
  data?: {
    matchId?: Types.ObjectId;
    messageId?: Types.ObjectId;
    callId?: Types.ObjectId;
    fromUser?: Types.ObjectId;
    deepLink?: string;
    imageUrl?: string;
  };
  isRead: boolean;
  readAt?: Date;
  createdAt: Date;
  expiresAt?: Date;
}

// Report Interface
export interface IReport extends Document {
  _id: Types.ObjectId;
  reporter: Types.ObjectId;
  reportedUser: Types.ObjectId;
  reason: 'inappropriate_content' | 'fake_profile' | 'harassment' | 'spam' | 'underage' | 'other';
  description?: string;
  evidence?: {
    screenshots: string[];
    messages: Types.ObjectId[];
  };
  status: 'pending' | 'investigating' | 'resolved' | 'dismissed';
  adminNotes?: string;
  actionTaken?: string;
  createdAt: Date;
  updatedAt: Date;
}

// Video Call Schema
const VideoCallSchema = new Schema<IVideoCall>({
  matchId: {
    type: Schema.Types.ObjectId,
    ref: 'Match',
    required: true,
  },
  caller: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  receiver: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  twilioRoomSid: String,
  twilioRoomName: {
    type: String,
    required: true,
    unique: true,
  },
  status: {
    type: String,
    enum: ['initiated', 'ringing', 'answered', 'ended', 'missed', 'rejected', 'busy'],
    default: 'initiated',
  },
  startedAt: Date,
  endedAt: Date,
  duration: Number,
  quality: {
    rating: {
      type: Number,
      min: 1,
      max: 5,
    },
    feedback: String,
    issues: [String],
  },
  participants: [{
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    joinedAt: Date,
    leftAt: Date,
    connectionQuality: {
      type: String,
      enum: ['poor', 'fair', 'good', 'excellent'],
    },
  }],
  recording: {
    enabled: {
      type: Boolean,
      default: false,
    },
    url: String,
    duration: Number,
  },
}, {
  timestamps: true,
});

// Notification Schema
const NotificationSchema = new Schema<INotification>({
  userId: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  type: {
    type: String,
    enum: ['match', 'like', 'super_like', 'message', 'video_call', 'system', 'promotion'],
    required: true,
  },
  title: {
    type: String,
    required: true,
    maxlength: 100,
  },
  message: {
    type: String,
    required: true,
    maxlength: 500,
  },
  data: {
    matchId: {
      type: Schema.Types.ObjectId,
      ref: 'Match',
    },
    messageId: {
      type: Schema.Types.ObjectId,
      ref: 'Message',
    },
    callId: {
      type: Schema.Types.ObjectId,
      ref: 'VideoCall',
    },
    fromUser: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    deepLink: String,
    imageUrl: String,
  },
  isRead: {
    type: Boolean,
    default: false,
  },
  readAt: Date,
  expiresAt: {
    type: Date,
    default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
  },
}, {
  timestamps: true,
});

// Report Schema
const ReportSchema = new Schema<IReport>({
  reporter: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  reportedUser: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  reason: {
    type: String,
    enum: ['inappropriate_content', 'fake_profile', 'harassment', 'spam', 'underage', 'other'],
    required: true,
  },
  description: String,
  evidence: {
    screenshots: [String],
    messages: [{
      type: Schema.Types.ObjectId,
      ref: 'Message',
    }],
  },
  status: {
    type: String,
    enum: ['pending', 'investigating', 'resolved', 'dismissed'],
    default: 'pending',
  },
  adminNotes: String,
  actionTaken: String,
}, {
  timestamps: true,
});

// Indexes
VideoCallSchema.index({ matchId: 1 });
VideoCallSchema.index({ caller: 1 });
VideoCallSchema.index({ receiver: 1 });
VideoCallSchema.index({ status: 1 });
VideoCallSchema.index({ createdAt: -1 });

NotificationSchema.index({ userId: 1, createdAt: -1 });
NotificationSchema.index({ userId: 1, isRead: 1 });
NotificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

ReportSchema.index({ reportedUser: 1 });
ReportSchema.index({ status: 1 });
ReportSchema.index({ createdAt: -1 });

export const VideoCall = mongoose.model<IVideoCall>('VideoCall', VideoCallSchema);
export const Notification = mongoose.model<INotification>('Notification', NotificationSchema);
export const Report = mongoose.model<IReport>('Report', ReportSchema);