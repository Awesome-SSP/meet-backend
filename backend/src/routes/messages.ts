import { Router, Request, Response } from 'express';
import { Types } from 'mongoose';
import { authenticateToken } from '../middleware/auth-new';
import { Message, Conversation } from '../models/Message';
import { Match } from '../models/Match';

const router = Router();

// Ensure the requester is a participant of the match and the match is active/matched
async function assertMatchAccess(userId: string, matchId: string) {
  const match = await Match.findOne({
    _id: matchId,
    users: userId,
    status: 'matched',
  });
  return !!match;
}

// GET /api/messages/:matchId?before=<ISO>&limit=<n>
router.get('/:matchId', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const { matchId } = req.params;
    const before = req.query.before ? new Date(String(req.query.before)) : new Date();
    const limit = Math.min(parseInt(String(req.query.limit || '50'), 10) || 50, 100);

    const allowed = await assertMatchAccess(userId, matchId);
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    const docs = await Message.find({
      matchId: new Types.ObjectId(matchId),
      createdAt: { $lt: before },
      deletedFor: { $ne: new Types.ObjectId(userId) },
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    const messages = docs.map((m) => ({
      id: m._id.toString(),
      matchId: m.matchId.toString(),
      sender: m.sender.toString(),
      receiver: m.receiver.toString(),
      content: m.content,
      createdAt: m.createdAt,
      readBy: m.readBy?.map((r) => ({ user: r.user.toString(), readAt: r.readAt })) || [],
    }));

    const nextCursor = messages.length ? messages[messages.length - 1].createdAt : null;

    res.json({ success: true, messages, nextCursor });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Failed to load messages' });
  }
});

// POST /api/messages/:matchId/read { messageIds: string[] }
router.post('/:matchId/read', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const { matchId } = req.params;
    const { messageIds } = req.body as { messageIds: string[] };

    const allowed = await assertMatchAccess(userId, matchId);
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    if (!Array.isArray(messageIds) || messageIds.length === 0) {
      return res.status(400).json({ success: false, message: 'messageIds required' });
    }

    // Mark messages read (for messages received by this user)
    await Message.updateMany(
      { _id: { $in: messageIds.map((id) => new Types.ObjectId(id)) }, receiver: userId },
      { $addToSet: { readBy: { user: new Types.ObjectId(userId), readAt: new Date() } } }
    );

    // Zero out unread count for this user in the conversation
    await Conversation.findOneAndUpdate(
      { matchId },
      { $set: { [`unreadCount.${userId}`]: 0 } },
      { upsert: false }
    );

    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Failed to mark read' });
  }
});

// GET /api/conversations
router.get('/conversations', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;

    const convos = await Conversation.find({ participants: userId })
      .sort({ 'lastMessage.timestamp': -1 })
      .lean();

    const mapped = convos.map((c) => ({
      id: c._id.toString(),
      matchId: c.matchId.toString(),
      lastMessage: c.lastMessage,
      unread: (c.unreadCount && (c.unreadCount as any).get?.(userId)) || (c.unreadCount as any)?.[userId] || 0,
      participants: (c.participants || []).map((p: any) => p.toString()),
      updatedAt: c.updatedAt,
    }));

    res.json({ success: true, conversations: mapped });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Failed to load conversations' });
  }
});

// GET /api/messages/unread/count - Get count of unread messages for current user
router.get('/unread/count', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;

    // Count messages where user is receiver and hasn't read the message
    const unreadCount = await Message.countDocuments({
      receiver: new Types.ObjectId(userId),
      'readBy.user': { $ne: new Types.ObjectId(userId) },
      deletedFor: { $ne: new Types.ObjectId(userId) },
    });

    res.json({ 
      success: true, 
      data: { count: unreadCount } 
    });
  } catch (e) {
    res.status(500).json({ 
      success: false, 
      message: 'Failed to get unread message count' 
    });
  }
});

export default router;
