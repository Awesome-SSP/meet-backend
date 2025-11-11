import { Router, Request, Response } from 'express';
import { authenticateToken } from '../middleware/auth-new';
import { User } from '../models/User';

const router = Router();

// Diagnostic endpoint to test authentication
router.get('/auth-test', authenticateToken, async (req: Request, res: Response) => {
  try {
    res.json({
      success: true,
      message: 'Authentication successful',
      user: {
        id: req.userId,
        authenticated: true,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Authentication test failed',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Check user data integrity
router.get('/user-check', authenticateToken, async (req: Request, res: Response) => {
  try {
    const user = await User.findById(req.userId);
    
    if (!user) {
      return res.json({
        success: false,
        message: 'User not found'
      });
    }

    const userValidation = {
      hasEmail: !!user.email,
      hasUsername: !!user.username,
      hasPassword: !!user.password,
      usernameLength: user.username ? user.username.length : 0,
      usernameValid: user.username ? /^[a-z0-9_]+$/.test(user.username) : false,
    };

    res.json({
      success: true,
      user: {
        id: user._id,
        email: user.email,
        username: user.username,
        hasProfile: !!user.profile,
        isOnline: user.isOnline,
        lastSeen: user.lastSeen,
        validation: userValidation
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'User check failed',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Check for users with missing usernames (admin endpoint)
router.get('/users-missing-username', async (req: Request, res: Response) => {
  try {
    const count = await User.countDocuments({
      $or: [
        { username: { $exists: false } },
        { username: null },
        { username: '' }
      ]
    });

    const users = await User.find({
      $or: [
        { username: { $exists: false } },
        { username: null },
        { username: '' }
      ]
    }).select('email username _id').limit(10);

    res.json({
      success: true,
      count,
      sample: users
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to check users',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Test socket connection without authentication  
router.get('/health', (req: Request, res: Response) => {
  res.json({
    success: true,
    message: 'Server is running',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

export default router;