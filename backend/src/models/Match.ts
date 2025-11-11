import mongoose, { Schema, Document, Types } from 'mongoose';

// Match Interface
export interface IMatch extends Document {
  _id: Types.ObjectId;
  users: [Types.ObjectId, Types.ObjectId];
  status: 'pending' | 'matched' | 'unmatched' | 'blocked';
  initiatedBy: Types.ObjectId;
  matchedAt?: Date;
  lastActivity: Date;
  createdAt: Date;
  updatedAt: Date;
}

// Like Interface
export interface ILike extends Document {
  _id: Types.ObjectId;
  fromUser: Types.ObjectId;
  toUser: Types.ObjectId;
  type: 'like' | 'super_like' | 'pass';
  createdAt: Date;
}

// Match Schema
const MatchSchema = new Schema<IMatch>({
  users: {
    type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    required: true,
    validate: {
      validator: function(v: Types.ObjectId[]) {
        return v.length === 2;
      },
      message: 'Match must have exactly 2 users',
    },
  },
  status: {
    type: String,
    enum: ['pending', 'matched', 'unmatched', 'blocked'],
    default: 'pending',
  },
  initiatedBy: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  matchedAt: Date,
  lastActivity: {
    type: Date,
    default: Date.now,
  },
}, {
  timestamps: true,
});

// Like Schema
const LikeSchema = new Schema<ILike>({
  fromUser: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  toUser: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  type: {
    type: String,
    enum: ['like', 'super_like', 'pass'],
    required: true,
  },
}, {
  timestamps: true,
});

// Indexes
MatchSchema.index({ users: 1 });
MatchSchema.index({ status: 1 });
MatchSchema.index({ lastActivity: -1 });

LikeSchema.index({ fromUser: 1, toUser: 1 }, { unique: true });
LikeSchema.index({ toUser: 1 });
LikeSchema.index({ createdAt: -1 });

export const Match = mongoose.model<IMatch>('Match', MatchSchema);
export const Like = mongoose.model<ILike>('Like', LikeSchema);