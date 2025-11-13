import { Router, Request, Response, NextFunction } from 'express';
import { Conversation } from '../models/Message';
import { authenticateToken } from '../middleware/auth-new';

const router = Router();

// GET /api/conversations
router.get('/', authenticateToken, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = req.userId!;

    const convos = await Conversation.find({ participants: userId })
      .sort({ 'lastMessage.timestamp': -1 })
      .lean();

    const mapped = convos.map((c) => ({
      id: c._id.toString(),
      matchId: c.matchId ? c.matchId.toString() : null,
      lastMessage: c.lastMessage,
      unread: (c.unreadCount && (c.unreadCount as any)?.[userId]) || 0,
      participants: (c.participants || []).map((p: any) => p.toString()),
      updatedAt: c.updatedAt,
    }));

    res.json({ success: true, conversations: mapped });
  } catch (e) {
    next(e);
  }
});

export default router;
