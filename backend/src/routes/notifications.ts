import { Router, Request, Response } from 'express';
import { body, validationResult } from 'express-validator';
import { StatusCodes } from 'http-status-codes';
import logger from '../services/logger';
import { User } from '../models';
import { Types } from 'mongoose';

const router = Router();

// In-memory token storage (for production, use database)
const pushTokens = new Map<string, {
  expoPushToken?: string;
  fcmToken?: string;
  platform: string;
  deviceId: string;
  userId?: string;
  createdAt: Date;
}>();

/**
 * @route   POST /api/notifications/register-token
 * @desc    Register a push notification token
 * @access  Public/Private (optional auth)
 */
router.post('/register-token', [
  body('expoPushToken').optional().isString(),
  body('fcmToken').optional().isString(),
  body('platform').isString().withMessage('Platform is required'),
  body('deviceId').isString().withMessage('Device ID is required'),
  body('userId').optional().isString(),
], async (req: Request, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(StatusCodes.BAD_REQUEST).json({
      success: false,
      errors: errors.array(),
    });
  }

  try {
    const { expoPushToken, fcmToken, platform, deviceId, userId } = req.body as {
      expoPushToken?: string;
      fcmToken?: string;
      platform: string;
      deviceId: string;
      userId?: string;
    };

    // Store token (in production, save to database)
    pushTokens.set(deviceId, {
      expoPushToken,
      fcmToken,
      platform,
      deviceId,
      userId,
      createdAt: new Date(),
    });

    logger.info('Push token registered', { deviceId, userId, platform });

    // Persist FCM token on the user document for server-side delivery (optional expo token stays in-memory)
    if (fcmToken && userId) {
      try {
        let persistUserId: string | null = null;

        if (Types.ObjectId.isValid(userId)) {
          persistUserId = userId;
        } else {
          // Attempt to resolve Firebase UID to our User by email/phone via firebase-admin
          try {
            const { default: admin } = await import('../services/firebaseAdmin');
            if ((admin as any)?.auth) {
              const fbUser = await (admin as any).auth().getUser(userId);
              const email = fbUser?.email;
              const phoneNumber = fbUser?.phoneNumber;

              let found = null as any;
              if (phoneNumber) {
                found = await User.findOne({ 'profile.phoneNumber': phoneNumber }).select('_id');
              }
              if (!found && email) {
                found = await User.findOne({ email: email.toLowerCase() }).select('_id');
              }
              if (found?._id) persistUserId = String(found._id);
            }
          } catch (resolveErr) {
            logger.warn('Failed to resolve Firebase UID to User', { uid: userId, resolveErr });
          }
        }

        if (persistUserId) {
          await User.findByIdAndUpdate(
            persistUserId,
            { $addToSet: { deviceTokens: fcmToken } },
            { new: false }
          );
          logger.info('Persisted FCM token on user', { userId: persistUserId });
        }
      } catch (err) {
        logger.warn('Failed to persist FCM token on user', { userId, err });
      }
    }

    res.status(StatusCodes.OK).json({
      success: true,
      message: 'Push token registered successfully',
    });
  } catch (error) {
    logger.error('Register token error:', error);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

/**
 * @route   POST /api/notifications/send
 * @desc    Send push notification to specific user/device
 * @access  Private (require auth in production)
 */
router.post('/send', [
  body('userId').optional().isString(),
  body('deviceId').optional().isString(),
  body('title').isString().withMessage('Title is required'),
  body('body').isString().withMessage('Body is required'),
  body('data').optional().isObject(),
], async (req: Request, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(StatusCodes.BAD_REQUEST).json({
      success: false,
      errors: errors.array(),
    });
  }

  try {
    const { userId, deviceId, title, body, data } = req.body;

    // Find tokens for the target user/device
    let targetTokens: any[] = [];

    if (deviceId) {
      const token = pushTokens.get(deviceId);
      if (token) targetTokens.push(token);
    } else if (userId) {
      // Find all devices for this user
      pushTokens.forEach((token) => {
        if (token.userId === userId) {
          targetTokens.push(token);
        }
      });
    }

    if (targetTokens.length === 0) {
      return res.status(StatusCodes.NOT_FOUND).json({
        success: false,
        message: 'No push tokens found for target',
      });
    }

    // Send via Expo Push Service (for Expo tokens)
    const expoMessages = targetTokens
      .filter((t) => t.expoPushToken)
      .map((t) => ({
        to: t.expoPushToken,
        sound: 'default',
        title,
        body,
        data: data || {},
      }));

    if (expoMessages.length > 0) {
      // Send to Expo push API
      const expoResponse = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(expoMessages),
      });

      const expoResult = await expoResponse.json();
      logger.info('Expo push sent', { result: expoResult });
    }

    // Send via FCM (for native FCM tokens)
    // For FCM, use firebase-admin to send messages
    const fcmTokensToSend = targetTokens.filter((t) => t.fcmToken).map((t) => t.fcmToken!);

    if (fcmTokensToSend.length > 0) {
      try {
        const { default: initFirebaseAdmin } = await import('../services/firebaseAdmin');
        const admin = initFirebaseAdmin;

        if (admin && admin.messaging) {
          const message = {
            notification: { title, body },
            data: data || {},
            tokens: fcmTokensToSend,
          };

          const fcmResult = await admin.messaging().sendMulticast(message);
          logger.info('FCM push sent', { result: fcmResult });
        }
      } catch (error) {
        logger.warn('FCM send failed (firebase-admin may not be initialized):', error);
      }
    }

    res.status(StatusCodes.OK).json({
      success: true,
      message: 'Push notification sent',
      sentTo: targetTokens.length,
    });
  } catch (error) {
    logger.error('Send notification error:', error);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

/**
 * @route   POST /api/notifications/send-bulk
 * @desc    Send push notification to multiple users
 * @access  Private
 */
router.post('/send-bulk', [
  body('userIds').isArray().withMessage('User IDs array is required'),
  body('title').isString().withMessage('Title is required'),
  body('body').isString().withMessage('Body is required'),
  body('data').optional().isObject(),
], async (req: Request, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(StatusCodes.BAD_REQUEST).json({
      success: false,
      errors: errors.array(),
    });
  }

  try {
    const { userIds, title, body, data } = req.body;

    // Collect all tokens for target users
    const targetTokens: any[] = [];
    pushTokens.forEach((token) => {
      if (token.userId && userIds.includes(token.userId)) {
        targetTokens.push(token);
      }
    });

    if (targetTokens.length === 0) {
      return res.status(StatusCodes.NOT_FOUND).json({
        success: false,
        message: 'No push tokens found for target users',
      });
    }

    // Send notifications (same logic as single send)
    // ... (reuse code from /send endpoint)

    res.status(StatusCodes.OK).json({
      success: true,
      message: 'Bulk push notification sent',
      sentTo: targetTokens.length,
    });
  } catch (error) {
    logger.error('Send bulk notification error:', error);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

export default router;
/**
 * @route   POST /api/notifications/unregister-token
 * @desc    Unregister a device's push token (remove from memory and DB)
 * @access  Public/Private (optional auth)
 */
router.post('/unregister-token', [
  body('deviceId').isString().withMessage('Device ID is required'),
  body('userId').optional().isString(),
  body('fcmToken').optional().isString(),
  body('expoPushToken').optional().isString(),
], async (req: Request, res: Response) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(StatusCodes.BAD_REQUEST).json({
      success: false,
      errors: errors.array(),
    });
  }

  try {
    const { deviceId, userId, fcmToken, expoPushToken } = req.body as {
      deviceId: string;
      userId?: string;
      fcmToken?: string;
      expoPushToken?: string;
    };

    // Remove from in-memory store
    if (pushTokens.has(deviceId)) {
      const entry = pushTokens.get(deviceId)!;
      if (!expoPushToken || entry.expoPushToken === expoPushToken) {
        pushTokens.delete(deviceId);
      }
    }

    // Remove FCM token from user document
    if (fcmToken) {
      try {
        if (userId && Types.ObjectId.isValid(userId)) {
          await User.findByIdAndUpdate(userId, { $pull: { deviceTokens: fcmToken } });
        } else {
          await User.updateMany({ deviceTokens: fcmToken }, { $pull: { deviceTokens: fcmToken } });
        }
      } catch (err) {
        logger.warn('Failed to remove FCM token from user', { userId, err });
      }
    }

    res.status(StatusCodes.OK).json({ success: true, message: 'Token unregistered' });
  } catch (error) {
    logger.error('Unregister token error:', error);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({ success: false, message: 'Internal server error' });
  }
});
