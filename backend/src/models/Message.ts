import mongoose, { Schema, Document, Types } from 'mongoose';

// Message Interface
export interface IMessage extends Document {
  _id: Types.ObjectId;
  matchId: Types.ObjectId;
  sender: Types.ObjectId;
  receiver: Types.ObjectId;
  content: {
    type: 'text' | 'image' | 'video' | 'audio' | 'gif' | 'location' | 'contact';
    text?: string;
    mediaUrl?: string;
    mediaMetadata?: {
      duration?: number;
      size?: number;
      dimensions?: { width: number; height: number };
    };
    location?: {
      latitude: number;
      longitude: number;
      address?: string;
    };
  };
  readBy: Array<{
    user: Types.ObjectId;
    readAt: Date;
  }>;
  reactions: Array<{
    user: Types.ObjectId;
    emoji: string;
    createdAt: Date;
  }>;
  replyTo?: Types.ObjectId;
  isDeleted: boolean;
  deletedFor: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

// Conversation Interface
export interface IConversation extends Document {
  _id: Types.ObjectId;
  matchId: Types.ObjectId;
  participants: Types.ObjectId[];
  lastMessage?: {
    content: string;
    sender: Types.ObjectId;
    timestamp: Date;
    messageType: string;
  };
  unreadCount: Map<string, number>;
  isActive: boolean;
  mutedBy: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

// Message Schema
const MessageSchema = new Schema<IMessage>({
  matchId: {
    type: Schema.Types.ObjectId,
    ref: 'Match',
    required: true,
  },
  sender: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  receiver: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  content: {
    type: {
      type: String,
      enum: ['text', 'image', 'video', 'audio', 'gif', 'location', 'contact'],
      required: true,
    },
    text: String,
    mediaUrl: String,
    mediaMetadata: {
      duration: Number,
      size: Number,
      dimensions: {
        width: Number,
        height: Number,
      },
    },
    location: {
      latitude: Number,
      longitude: Number,
      address: String,
    },
  },
  readBy: [{
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    readAt: {
      type: Date,
      default: Date.now,
    },
  }],
  reactions: [{
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    emoji: {
      type: String,
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  }],
  replyTo: {
    type: Schema.Types.ObjectId,
    ref: 'Message',
  },
  isDeleted: {
    type: Boolean,
    default: false,
  },
  deletedFor: [{
    type: Schema.Types.ObjectId,
    ref: 'User',
  }],
}, {
  timestamps: true,
});

// Conversation Schema
const ConversationSchema = new Schema<IConversation>({
  matchId: {
    type: Schema.Types.ObjectId,
    ref: 'Match',
    required: true,
    unique: true,
  },
  participants: [{
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  }],
  lastMessage: {
    content: String,
    sender: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    timestamp: Date,
    messageType: String,
  },
  unreadCount: {
    type: Map,
    of: Number,
    default: new Map(),
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  mutedBy: [{
    type: Schema.Types.ObjectId,
    ref: 'User',
  }],
}, {
  timestamps: true,
});

// Indexes
MessageSchema.index({ matchId: 1, createdAt: -1 });
MessageSchema.index({ sender: 1 });
MessageSchema.index({ receiver: 1 });

ConversationSchema.index({ participants: 1 });
ConversationSchema.index({ 'lastMessage.timestamp': -1 });

// Ensure JSON output includes legacy `lastMessage.type` for backward compatibility
ConversationSchema.set('toJSON', {
  transform: function(doc: any, ret: any) {
    if (ret.lastMessage && ret.lastMessage.messageType) {
      ret.lastMessage.type = ret.lastMessage.messageType;
    }
    return ret;
  }
});

export const Message = mongoose.model<IMessage>('Message', MessageSchema);
export const Conversation = mongoose.model<IConversation>('Conversation', ConversationSchema);