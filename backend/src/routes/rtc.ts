/**
 * Unified Real-Time Communication Service
 * Handles calls, streams, and presence with optimized Firebase RTDB sync
 */
import express from 'express';
import { authenticateToken, AuthRequest } from '../middleware/auth';

const router = express.Router();

// In-memory state (use Redis in production for horizontal scaling)
interface CallState {
  callId: string;
  callerId: string;
  receiverId: string;
  callType: 'audio' | 'video';
  status: 'ringing' | 'accepted' | 'ended';
  startedAt: Date;
  duration?: number;
}

interface StreamState {
  streamId: string;
  hostId: string;
  hostName: string;
  title: string;
  viewerCount: number;
  likeCount: number;
  status: 'live' | 'ended';
  startedAt: Date;
  endedAt?: Date;
}

const activeCalls = new Map<string, CallState>();
const activeStreams = new Map<string, StreamState>();
const streamViewers = new Map<string, Set<string>>(); // streamId -> Set<userId>

// =====================
// CALL ENDPOINTS
// =====================

/**
 * POST /api/rtc/call/initiate
 */
router.post('/call/initiate', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const { callId, receiverId, callType } = req.body;
    const callerId = req.userId || req.user?.id;
    
    if (!callerId) return res.status(401).json({ message: 'Unauthorized' });
    if (!callId || !receiverId || !callType) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    activeCalls.set(callId, {
      callId,
      callerId,
      receiverId,
      callType,
      status: 'ringing',
      startedAt: new Date()
    });

    // TODO: Send FCM push notification
    
    res.json({ success: true, callId });
  } catch (error) {
    console.error('Call initiate error:', error);
    res.status(500).json({ message: 'Failed to initiate call' });
  }
});

/**
 * POST /api/rtc/call/:callId/end
 */
router.post('/call/:callId/end', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const { callId } = req.params;
    const userId = req.userId || req.user?.id;
    const call = activeCalls.get(callId);

    if (!call) return res.status(404).json({ message: 'Call not found' });
    if (call.callerId !== userId && call.receiverId !== userId) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    call.status = 'ended';
    call.duration = Date.now() - call.startedAt.getTime();
    
    // TODO: Log to database
    
    activeCalls.delete(callId);
    res.json({ success: true, duration: call.duration });
  } catch (error) {
    console.error('Call end error:', error);
    res.status(500).json({ message: 'Failed to end call' });
  }
});

// =====================
// STREAM ENDPOINTS
// =====================

/**
 * POST /api/rtc/stream/start
 */
router.post('/stream/start', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const { streamId, title } = req.body;
    const hostId = req.userId || req.user?.id;
    const hostName = req.user?.profile?.firstName || 'Unknown';
    
    if (!hostId) return res.status(401).json({ message: 'Unauthorized' });
    if (!streamId || !title) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    // Check for existing stream
    const existingStream = Array.from(activeStreams.values())
      .find(s => s.hostId === hostId && s.status === 'live');
    
    if (existingStream) {
      return res.status(400).json({ 
        message: 'Stream already active',
        streamId: existingStream.streamId
      });
    }

    activeStreams.set(streamId, {
      streamId,
      hostId,
      hostName,
      title,
      viewerCount: 0,
      likeCount: 0,
      status: 'live',
      startedAt: new Date()
    });

    streamViewers.set(streamId, new Set());

    // TODO: Notify followers
    
    res.json({ success: true, streamId });
  } catch (error) {
    console.error('Stream start error:', error);
    res.status(500).json({ message: 'Failed to start stream' });
  }
});

/**
 * POST /api/rtc/stream/:streamId/end
 */
router.post('/stream/:streamId/end', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const { streamId } = req.params;
    const userId = req.userId || req.user?.id;
    const stream = activeStreams.get(streamId);

    if (!stream) return res.status(404).json({ message: 'Stream not found' });
    if (stream.hostId !== userId) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    stream.status = 'ended';
    stream.endedAt = new Date();
    
    const duration = stream.endedAt.getTime() - stream.startedAt.getTime();

    // TODO: Log to database

    setTimeout(() => {
      activeStreams.delete(streamId);
      streamViewers.delete(streamId);
    }, 5000);

    res.json({ 
      success: true, 
      stats: { 
        duration, 
        viewerCount: stream.viewerCount, 
        likeCount: stream.likeCount 
      } 
    });
  } catch (error) {
    console.error('Stream end error:', error);
    res.status(500).json({ message: 'Failed to end stream' });
  }
});

/**
 * POST /api/rtc/stream/:streamId/join
 */
router.post('/stream/:streamId/join', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const { streamId } = req.params;
    const userId = req.userId || req.user?.id;
    const stream = activeStreams.get(streamId);

    if (!stream) return res.status(404).json({ message: 'Stream not found' });
    if (stream.status !== 'live') {
      return res.status(400).json({ message: 'Stream is not live' });
    }

    const viewers = streamViewers.get(streamId);
    if (viewers && !viewers.has(userId!)) {
      viewers.add(userId!);
      stream.viewerCount = viewers.size;
    }

    res.json({ 
      success: true, 
      stream: {
        streamId: stream.streamId,
        hostId: stream.hostId,
        hostName: stream.hostName,
        title: stream.title,
        viewerCount: stream.viewerCount,
        likeCount: stream.likeCount
      }
    });
  } catch (error) {
    console.error('Stream join error:', error);
    res.status(500).json({ message: 'Failed to join stream' });
  }
});

/**
 * POST /api/rtc/stream/:streamId/leave
 */
router.post('/stream/:streamId/leave', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const { streamId } = req.params;
    const userId = req.userId || req.user?.id;
    const stream = activeStreams.get(streamId);
    const viewers = streamViewers.get(streamId);

    if (stream && viewers && viewers.has(userId!)) {
      viewers.delete(userId!);
      stream.viewerCount = viewers.size;
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Stream leave error:', error);
    res.status(500).json({ message: 'Failed to leave stream' });
  }
});

/**
 * POST /api/rtc/stream/:streamId/like
 */
router.post('/stream/:streamId/like', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const { streamId } = req.params;
    const stream = activeStreams.get(streamId);

    if (!stream) return res.status(404).json({ message: 'Stream not found' });

    stream.likeCount++;
    res.json({ success: true, likeCount: stream.likeCount });
  } catch (error) {
    console.error('Stream like error:', error);
    res.status(500).json({ message: 'Failed to like stream' });
  }
});

// =====================
// QUERY ENDPOINTS
// =====================

/**
 * GET /api/rtc/streams/live
 */
router.get('/streams/live', async (req, res) => {
  try {
    const liveStreams = Array.from(activeStreams.values())
      .filter(s => s.status === 'live')
      .map(s => ({
        streamId: s.streamId,
        hostId: s.hostId,
        hostName: s.hostName,
        title: s.title,
        viewerCount: s.viewerCount,
        likeCount: s.likeCount,
        startedAt: s.startedAt
      }))
      .sort((a, b) => b.viewerCount - a.viewerCount);

    res.json({ streams: liveStreams, total: liveStreams.length });
  } catch (error) {
    console.error('Get streams error:', error);
    res.status(500).json({ message: 'Failed to get streams' });
  }
});

/**
 * GET /api/rtc/stream/:streamId
 */
router.get('/stream/:streamId', async (req, res) => {
  try {
    const { streamId } = req.params;
    const stream = activeStreams.get(streamId);

    if (!stream) return res.status(404).json({ message: 'Stream not found' });

    const duration = stream.endedAt 
      ? stream.endedAt.getTime() - stream.startedAt.getTime()
      : Date.now() - stream.startedAt.getTime();

    res.json({
      streamId: stream.streamId,
      hostId: stream.hostId,
      hostName: stream.hostName,
      title: stream.title,
      viewerCount: stream.viewerCount,
      likeCount: stream.likeCount,
      status: stream.status,
      startedAt: stream.startedAt,
      endedAt: stream.endedAt,
      duration
    });
  } catch (error) {
    console.error('Get stream error:', error);
    res.status(500).json({ message: 'Failed to get stream' });
  }
});

/**
 * GET /api/rtc/health
 */
router.get('/health', (req, res) => {
  res.json({
    success: true,
    stats: {
      activeCalls: activeCalls.size,
      activeStreams: activeStreams.size,
      totalViewers: Array.from(streamViewers.values())
        .reduce((sum, viewers) => sum + viewers.size, 0)
    }
  });
});

export default router;
