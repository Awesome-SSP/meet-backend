import { Router, Request, Response, NextFunction } from 'express';
import { body, validationResult, query } from 'express-validator';
import { StatusCodes } from 'http-status-codes';
import { User, Match, Like } from '../models';
import { discoveryRateLimit, nearbyRateLimit } from '../middleware/security';
import { fileUploadService, logger } from '../services';

const router = Router();

/**
 * @route   GET /api/users/profile
 * @desc    Get current user profile
 * @access  Private
 */
router.get('/profile', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).userId;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    res.status(200).json({
      success: true,
      data: { user },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/users/discover
 * @desc    Discover potential matches
 * @access  Private
 */
router.get('/discover', discoveryRateLimit, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).userId;
    const limit = Math.min(parseInt(req.query.limit as string) || 10, 50);
    const offset = parseInt(req.query.offset as string) || 0;

    // Optional filters from query
    const ageMin = req.query.ageMin ? parseInt(req.query.ageMin as string, 10) : undefined;
    const ageMax = req.query.ageMax ? parseInt(req.query.ageMax as string, 10) : undefined;
    const maxDistanceKm = req.query.maxDistance ? parseInt(req.query.maxDistance as string, 10) : undefined; // in km
    const interestsParam = req.query.interests as string | string[] | undefined;
    const interestedInParam = req.query.interestedIn as string | string[] | undefined;

    const currentUser = await User.findById(userId);
    if (!currentUser) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    // Get users that current user has already liked/passed
    const existingLikes = await Like.find({ fromUser: userId }).distinct('toUser');

    // Build match criteria based on preferences and filters
    const matchCriteria: any = {
      _id: {
        $ne: userId,
        $nin: [...existingLikes, ...currentUser.blockedUsers]
      },
      'settings.visibility': true,
    };

    // Gender preferences: use query.interestedIn or user's settings
    const interestedIn: string[] | undefined = ((): string[] | undefined => {
      if (Array.isArray(interestedInParam)) return interestedInParam as string[];
      if (typeof interestedInParam === 'string' && interestedInParam.trim().length) {
        return interestedInParam.split(',').map(s => s.trim()).filter(Boolean);
      }
      const pref = (currentUser as any).profile?.preferences?.genderPreference;
      return Array.isArray(pref) && pref.length ? pref : undefined;
    })();
    if (interestedIn && interestedIn.length) {
      matchCriteria['profile.gender'] = { $in: interestedIn };
    }

    // Age range
    if (ageMin || ageMax) {
      const now = new Date();
      // dateOfBirth between now-ageMax and now-ageMin
      const dobCriteria: any = {};
      if (ageMax) {
        const minDOB = new Date(now);
        minDOB.setFullYear(now.getFullYear() - ageMax);
        dobCriteria.$gte = minDOB;
      }
      if (ageMin) {
        const maxDOB = new Date(now);
        maxDOB.setFullYear(now.getFullYear() - ageMin);
        dobCriteria.$lte = maxDOB;
      }
      matchCriteria['profile.dateOfBirth'] = dobCriteria;
    }

    // Interests intersection
    const interests: string[] | undefined = ((): string[] | undefined => {
      if (Array.isArray(interestsParam)) return (interestsParam as string[]).flatMap(v => v.split(',')).map(s => s.trim()).filter(Boolean);
      if (typeof interestsParam === 'string' && interestsParam.trim().length) {
        return interestsParam.split(',').map(s => s.trim()).filter(Boolean);
      }
      return undefined;
    })();
    if (interests && interests.length) {
      matchCriteria['profile.interests'] = { $in: interests };
    }

    // Distance filter using current user's location if available
    const userLocation = (currentUser as any).profile?.location;
    let potentialMatches;
    if (maxDistanceKm && userLocation && Array.isArray(userLocation.coordinates) && userLocation.coordinates.length === 2) {
      const [lng, lat] = userLocation.coordinates;
      const maxDistanceMeters = maxDistanceKm * 1000;
      // Apply $near for geo-based sorting and filtering
      matchCriteria['profile.location'] = {
        $near: {
          $geometry: { type: 'Point', coordinates: [lng, lat] },
          $maxDistance: maxDistanceMeters,
        }
      };
      potentialMatches = await User.find(matchCriteria)
        .select('-password -blockedUsers -reportedUsers -deviceTokens')
        .limit(limit)
        .skip(offset);
    } else {
      // Fallback: no geo filter
      potentialMatches = await User.find(matchCriteria)
        .select('-password -blockedUsers -reportedUsers -deviceTokens')
        .limit(limit)
        .skip(offset)
        .sort({ lastSeen: -1 });
    }

    res.status(200).json({
      success: true,
      data: {
        users: potentialMatches,
        total: potentialMatches.length,
        hasMore: potentialMatches.length === limit,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PUT /api/users/location
 * @desc    Update current user's location
 * @access  Private
 */
router.put(
  '/location',
  [
    body('latitude').isFloat({ min: -90, max: 90 }).withMessage('latitude must be between -90 and 90'),
    body('longitude').isFloat({ min: -180, max: 180 }).withMessage('longitude must be between -180 and 180'),
    body('address').optional().isString().isLength({ max: 300 }),
    body('city').optional().isString().isLength({ max: 100 }),
    body('country').optional().isString().isLength({ max: 100 }),
  ],
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(StatusCodes.BAD_REQUEST).json({
          success: false,
          message: 'Validation failed',
          errors: errors.array(),
        });
      }

      const userId = (req as any).userId;
      const { latitude, longitude, address, city, country } = req.body as any;

      const user = await User.findById(userId);
      if (!user) {
        return res.status(StatusCodes.NOT_FOUND).json({ success: false, message: 'User not found' });
      }

      const location = {
        type: 'Point' as const,
        coordinates: [Number(longitude), Number(latitude)] as [number, number],
        ...(address ? { address } : {}),
        ...(city ? { city } : {}),
        ...(country ? { country } : {}),
      };

      (user as any).profile = user.profile || ({} as any);
      (user as any).profile.location = location as any;
      await user.save();

      return res.status(StatusCodes.OK).json({
        success: true,
        message: 'Location updated',
        data: { location },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * @route   POST /api/users/:targetUserId/like
 * @desc    Like or pass a user
 * @access  Private
 */
router.post('/:targetUserId/like', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).userId;
    const targetUserId = req.params.targetUserId;
    const { type } = req.body;

    if (userId === targetUserId) {
      return res.status(400).json({
        success: false,
        message: 'Cannot like yourself',
      });
    }

    // Check if target user exists
    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    // Create like record
    const like = new Like({
      fromUser: userId,
      toUser: targetUserId,
      type: type || 'like',
    });

    await like.save();

    let isMatch = false;
    let match = null;

    // Check for mutual like (match)
    if (type === 'like' || type === 'super_like') {
      const mutualLike = await Like.findOne({
        fromUser: targetUserId,
        toUser: userId,
        type: { $in: ['like', 'super_like'] },
      });

      if (mutualLike) {
        // Create match
        match = new Match({
          users: [userId, targetUserId],
          initiatedBy: userId,
          status: 'matched',
          matchedAt: new Date(),
        });

        await match.save();
        isMatch = true;

        logger.info(`New match created: ${userId} and ${targetUserId}`);
      }
    }

    res.status(201).json({
      success: true,
      message: isMatch ? 'It\'s a match!' : 'Action recorded',
      data: {
        like,
        match,
        isMatch,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/users/nearby
 * @desc    Get nearby users based on current user's location
 * @access  Private
 */
router.get('/nearby', nearbyRateLimit, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).userId;
    // Sanitize and clamp query params
    const maxDistanceRaw = Number((req.query.maxDistance as string) ?? '');
    const maxDistance = Number.isFinite(maxDistanceRaw)
      ? Math.min(Math.max(maxDistanceRaw, 1), 500)
      : 50; // km
    const limitRaw = Number((req.query.limit as string) ?? '');
    const limit = Number.isFinite(limitRaw)
      ? Math.min(Math.max(limitRaw, 1), 50)
      : 10;

    // Get current user to find their location
    const currentUser = await User.findById(userId);
    const coords = (currentUser as any)?.profile?.location?.coordinates as any;
    if (
      !currentUser ||
      !Array.isArray(coords) ||
      coords.length !== 2 ||
      !Number.isFinite(coords[0]) ||
      !Number.isFinite(coords[1])
    ) {
      return res.status(400).json({
        success: false,
        message: 'User location not set',
      });
    }

    // Find nearby users using geospatial query
    const nearbyUsers = await User.find({
      _id: { $ne: userId }, // Exclude current user
      'profile.location': {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [coords[0], coords[1]],
          },
          $maxDistance: maxDistance * 1000, // Convert km to meters
        },
      },
      'settings.visibility': true, // Only show visible users
    })
    .select('username profile.firstName profile.lastName profile.photos profile.bio profile.location')
    .limit(limit);

    res.status(200).json({
      success: true,
      data: { users: nearbyUsers },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/users/coins
 * @desc    Get current user's coin balance
 * @access  Private
 */
router.get('/coins', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).userId;

    const user = await User.findById(userId).select('coins');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    res.status(200).json({
      success: true,
      data: { coins: user.coins || 0 },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/users/search/username
 * @desc    Search users by username
 * @access  Private
 */
router.get('/search/username', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).userId;
    const query = req.query.q as string;

    if (!query || query.length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Query must be at least 2 characters',
      });
    }

    // Search for users by username (case-insensitive partial match)
    const users = await User.find({
      _id: { $ne: userId }, // Exclude current user
      username: { $regex: query, $options: 'i' },
      'settings.visibility': true, // Only show visible users
    })
    .select('username profile.firstName profile.lastName profile.photos profile.bio')
    .limit(20);

    res.status(200).json({
      success: true,
      data: { users },
    });
  } catch (error) {
    next(error);
  }
});

export default router;