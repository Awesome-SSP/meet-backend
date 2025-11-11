import { Router, Request, Response, NextFunction } from 'express';
import { body, validationResult } from 'express-validator';
import { VideoCall, Match, User } from '../models';
import { twilioService, logger } from '../services';

const router = Router();

/**
 * @route   POST /api/video/initiate
 * @desc    Initiate a video call
 * @access  Private
 */
router.post('/initiate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).userId;
    const { matchId, receiverId, recipientId, callType } = req.body as any;

    // Support either (matchId + receiverId) or (recipientId) inputs
    const resolvedReceiverId: string | undefined = receiverId || recipientId;
    if (!matchId && !resolvedReceiverId) {
      return res.status(400).json({ success: false, message: 'receiverId or recipientId is required' });
    }

    // Verify match exists and user is part of it
    let match = null as any;
    if (matchId && resolvedReceiverId) {
      match = await Match.findOne({ _id: matchId, users: { $all: [userId, resolvedReceiverId] }, status: 'matched' });
    } else if (resolvedReceiverId) {
      match = await Match.findOne({ users: { $all: [userId, resolvedReceiverId] }, status: 'matched' });
    }

    if (!match) {
      return res.status(404).json({
        success: false,
        message: 'Match not found or not authorized',
      });
    }

    // Check if receiver exists and is online
    const receiver = await User.findById(resolvedReceiverId);
    if (!receiver) {
      return res.status(404).json({
        success: false,
        message: 'Receiver not found',
      });
    }

    // Generate unique room name
  const roomName = twilioService.generateRoomName(match._id.toString());

    // Create video call record
    const videoCall = new VideoCall({
      matchId,
      caller: userId,
      receiver: resolvedReceiverId,
      twilioRoomName: roomName,
      status: 'initiated',
      participants: [
        { user: userId },
        { user: resolvedReceiverId }
      ]
    });

    await videoCall.save();

    // Create Twilio room
    try {
      const twilioRoom = await twilioService.createRoom({
        uniqueName: roomName,
        type: 'peer-to-peer',
        maxParticipants: 2
      });

      videoCall.twilioRoomSid = twilioRoom.sid;
      await videoCall.save();

      logger.info(`Video call initiated: ${videoCall._id}`);

      // Generate access token for the caller to join immediately
      const accessToken = twilioService.generateAccessToken({
        identity: userId,
        roomName,
      });

      res.status(201).json({
        success: true,
        message: 'Video call initiated',
        data: {
          callId: videoCall._id,
          roomName: roomName,
          roomSid: twilioRoom.sid,
          accessToken,
        },
      });
    } catch (twilioError) {
      // If Twilio room creation fails, update call status
      videoCall.status = 'ended';
      await videoCall.save();

      throw twilioError;
    }
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/video/join
 * @desc    Join a call by room name and get access token
 * @access  Private
 */
router.post('/join', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).userId;
    const { roomName } = req.body as any;

    if (!roomName) {
      return res.status(400).json({ success: false, message: 'roomName is required' });
    }

    const videoCall = await VideoCall.findOne({ twilioRoomName: roomName });
    if (!videoCall) {
      return res.status(404).json({ success: false, message: 'Video call not found' });
    }

    const isParticipant = videoCall.participants.some(p => p.user.toString() === userId);
    if (!isParticipant) {
      return res.status(403).json({ success: false, message: 'Not authorized to join this call' });
    }

    const accessToken = twilioService.generateAccessToken({ identity: userId, roomName });

    // Optionally update status to ringing/answered when first join occurs
    if (!videoCall.startedAt) {
      videoCall.status = 'ringing';
      await videoCall.save();
    }

    return res.status(200).json({ success: true, data: { accessToken } });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/video/:callId/token
 * @desc    Get access token for video call
 * @access  Private
 */
router.post('/:callId/token', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).userId;
    const callId = req.params.callId;

    const videoCall = await VideoCall.findById(callId);
    if (!videoCall) {
      return res.status(404).json({
        success: false,
        message: 'Video call not found',
      });
    }

    // Check if user is part of this call
    const isParticipant = videoCall.participants.some(p => p.user.toString() === userId);
    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to join this call',
      });
    }

    // Generate access token
    const accessToken = twilioService.generateAccessToken({
      identity: userId,
      roomName: videoCall.twilioRoomName,
    });

    res.status(200).json({
      success: true,
      data: {
        accessToken,
        roomName: videoCall.twilioRoomName,
        callId: videoCall._id,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/video/:callId/answer
 * @desc    Answer a video call
 * @access  Private
 */
router.post('/:callId/answer', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).userId;
    const callId = req.params.callId;

    const videoCall = await VideoCall.findById(callId);
    if (!videoCall) {
      return res.status(404).json({
        success: false,
        message: 'Video call not found',
      });
    }

    // Check if user is the receiver
    if (videoCall.receiver.toString() !== userId) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to answer this call',
      });
    }

    // Update call status
    videoCall.status = 'answered';
    videoCall.startedAt = new Date();

    // Update receiver's participant info
    const receiverParticipant = videoCall.participants.find(p => p.user.toString() === userId);
    if (receiverParticipant) {
      receiverParticipant.joinedAt = new Date();
    }

    await videoCall.save();

    logger.info(`Video call answered: ${callId}`);

    res.status(200).json({
      success: true,
      message: 'Call answered',
      data: { videoCall },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/video/:callId/reject
 * @desc    Reject a video call
 * @access  Private
 */
router.post('/:callId/reject', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).userId;
    const callId = req.params.callId;

    const videoCall = await VideoCall.findById(callId);
    if (!videoCall) {
      return res.status(404).json({
        success: false,
        message: 'Video call not found',
      });
    }

    // Check if user is the receiver
    if (videoCall.receiver.toString() !== userId) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to reject this call',
      });
    }

    // Update call status
    videoCall.status = 'rejected';
    videoCall.endedAt = new Date();
    await videoCall.save();

    // End Twilio room
    if (videoCall.twilioRoomSid) {
      await twilioService.endRoom(videoCall.twilioRoomSid);
    }

    logger.info(`Video call rejected: ${callId}`);

    res.status(200).json({
      success: true,
      message: 'Call rejected',
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/video/:callId/end
 * @desc    End a video call
 * @access  Private
 */
router.post('/:callId/end', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).userId;
    const callId = req.params.callId;

    const videoCall = await VideoCall.findById(callId);
    if (!videoCall) {
      return res.status(404).json({
        success: false,
        message: 'Video call not found',
      });
    }

    // Check if user is part of this call
    const isParticipant = videoCall.participants.some(p => p.user.toString() === userId);
    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to end this call',
      });
    }

    // Update call status
    videoCall.status = 'ended';
    videoCall.endedAt = new Date();

    // Calculate duration if call was answered
    if (videoCall.startedAt) {
      videoCall.duration = Math.floor((videoCall.endedAt.getTime() - videoCall.startedAt.getTime()) / 1000);
    }

    // Update participant's left time
    const participant = videoCall.participants.find(p => p.user.toString() === userId);
    if (participant) {
      participant.leftAt = new Date();
    }

    await videoCall.save();

    // End Twilio room
    if (videoCall.twilioRoomSid) {
      await twilioService.endRoom(videoCall.twilioRoomSid);
    }

    logger.info(`Video call ended: ${callId} (Duration: ${videoCall.duration}s)`);

    res.status(200).json({
      success: true,
      message: 'Call ended',
      data: {
        duration: videoCall.duration,
        endedAt: videoCall.endedAt,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/video/call/:callId/end
 * @desc    Alias for ending a call (for client compatibility)
 * @access  Private
 */
router.post('/call/:callId/end', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).userId;
    const callId = req.params.callId;

    const videoCall = await VideoCall.findById(callId);
    if (!videoCall) {
      return res.status(404).json({ success: false, message: 'Video call not found' });
    }

    const isParticipant = videoCall.participants.some(p => p.user.toString() === userId);
    if (!isParticipant) {
      return res.status(403).json({ success: false, message: 'Not authorized to end this call' });
    }

    videoCall.status = 'ended';
    videoCall.endedAt = new Date();
    if (videoCall.startedAt) {
      videoCall.duration = Math.floor((videoCall.endedAt.getTime() - videoCall.startedAt.getTime()) / 1000);
    }
    const participant = videoCall.participants.find(p => p.user.toString() === userId);
    if (participant) participant.leftAt = new Date();
    await videoCall.save();

    if (videoCall.twilioRoomSid) {
      await twilioService.endRoom(videoCall.twilioRoomSid);
    }

    logger.info(`Video call ended (alias): ${callId}`);
    res.status(200).json({ success: true, message: 'Call ended', data: { duration: videoCall.duration, endedAt: videoCall.endedAt } });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/video/calls/history
 * @desc    Get call history for current user
 * @access  Private
 */
router.get('/calls/history', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).userId;
    const calls = await VideoCall.find({ 'participants.user': userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .select('-quality -recording');

    res.status(200).json({ success: true, data: { calls } });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/video/:callId/status
 * @desc    Get video call status
 * @access  Private
 */
router.get('/:callId/status', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).userId;
    const callId = req.params.callId;

    const videoCall = await VideoCall.findById(callId)
      .populate('caller', 'profile.firstName profile.photos')
      .populate('receiver', 'profile.firstName profile.photos');

    if (!videoCall) {
      return res.status(404).json({
        success: false,
        message: 'Video call not found',
      });
    }

    // Check if user is part of this call
    const isParticipant = videoCall.participants.some(p => p.user.toString() === userId);
    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this call',
      });
    }

    res.status(200).json({
      success: true,
      data: { videoCall },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/video/:callId/quality
 * @desc    Submit call quality feedback
 * @access  Private
 */
router.post('/:callId/quality', [
  body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
  body('feedback').optional().isLength({ max: 500 }),
  body('issues').optional().isArray(),
], async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).userId;
    const callId = req.params.callId;
    const { rating, feedback, issues } = req.body;

    const videoCall = await VideoCall.findById(callId);
    if (!videoCall) {
      return res.status(404).json({
        success: false,
        message: 'Video call not found',
      });
    }

    // Check if user is part of this call
    const isParticipant = videoCall.participants.some(p => p.user.toString() === userId);
    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to rate this call',
      });
    }

    // Update quality feedback
    videoCall.quality = {
      rating,
      feedback,
      issues: issues || [],
    };

    await videoCall.save();

    logger.info(`Call quality feedback submitted: ${callId} (Rating: ${rating})`);

    res.status(200).json({
      success: true,
      message: 'Quality feedback submitted',
    });
  } catch (error) {
    next(error);
  }
});

export default router;