import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User, IUser } from '../models/User';
import { config } from '../config/environment';

export interface AuthRequest extends Request {
  userId?: string;
  user?: {
    id: string;
    email: string;
    profile: {
      firstName: string;
      lastName: string;
    };
    verification: {
      email: boolean;
      phone: boolean;
    };
  };
}

export const authenticateToken = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Expect: Bearer <token>

    if (!token) {
      res.status(401).json({ error: 'Access token required' });
      return;
    }

    const decoded = jwt.verify(token, config.jwt.secret) as { userId: string };

    const user = await User.findById(decoded.userId).select({
      _id: 1,
      email: 1,
      'profile.firstName': 1,
      'profile.lastName': 1,
      'verification.email': 1,
      'verification.phone': 1
    });

    if (!user) {
      res.status(401).json({ error: 'User not found' });
      return;
    }

    req.userId = user._id.toString();
    req.user = {
      id: user._id.toString(),
      email: user.email,
      profile: {
        firstName: user.profile.firstName,
        lastName: user.profile.lastName
      },
      verification: {
        email: user.verification.email,
        phone: user.verification.phone
      }
    };

    next();
  } catch (error) {
    console.error('Token verification error:', error);
    res.status(403).json({ error: 'Invalid token' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      return next();
    }

    const decoded = jwt.verify(token, config.jwt.secret) as { userId: string };

    const user = await User.findById(decoded.userId).select({
      _id: 1,
      email: 1,
      'profile.firstName': 1,
      'profile.lastName': 1,
      'verification.email': 1,
      'verification.phone': 1
    });

    if (user) {
      req.userId = user._id.toString();
      req.user = {
        id: user._id.toString(),
        email: user.email,
        profile: {
          firstName: user.profile.firstName,
          lastName: user.profile.lastName
        },
        verification: {
          email: user.verification.email,
          phone: user.verification.phone
        }
      };
    }

    next();
  } catch (error) {
    // For optional auth, continue even if token is invalid
    next();
  }
};