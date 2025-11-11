import { Request, Response, NextFunction } from 'express';
import { authService, logger } from '../services';
import { User } from '../models';

// Extend Request interface to include userId
declare global {
  namespace Express {
    interface Request {
      userId?: string;
      user?: any;
    }
  }
}

/**
 * JWT Authentication middleware
 */
export const authenticateToken = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authService.extractTokenFromHeader(authHeader);

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Access token is required',
      });
    }

    // Verify token
    const decoded = authService.verifyAccessToken(token);
    
    // Find user
    const user = await User.findById(decoded.userId).select('-password');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid token - user not found',
      });
    }

    // Add user info to request
    req.userId = decoded.userId;
    req.user = user;

    next();
  } catch (error) {
    logger.error('Authentication error:', error);
    
    return res.status(401).json({
      success: false,
      message: 'Authentication failed',
    });
  }
};

/**
 * Rate limiting middleware
 */
export const rateLimitUser = (maxAttempts: number, windowMinutes: number) => {
  const attempts = new Map<string, { count: number; resetTime: number }>();

  return (req: Request, res: Response, next: NextFunction) => {
    const userId = req.userId;
    
    if (!userId) {
      return next();
    }

    const now = Date.now();
    const windowMs = windowMinutes * 60 * 1000;
    const userKey = userId;

    const userAttempts = attempts.get(userKey);

    if (!userAttempts || now > userAttempts.resetTime) {
      attempts.set(userKey, {
        count: 1,
        resetTime: now + windowMs,
      });
      return next();
    }

    if (userAttempts.count >= maxAttempts) {
      const resetIn = Math.ceil((userAttempts.resetTime - now) / 1000 / 60);
      return res.status(429).json({
        success: false,
        message: `Too many attempts. Try again in ${resetIn} minutes.`,
      });
    }

    userAttempts.count++;
    next();
  };
};