import { Router } from 'express';
import { authenticateToken } from '../middleware/auth-new';
import { User } from '../models';
import logger from '../services/logger';
import { StatusCodes } from 'http-status-codes';

const router = Router();

// Middleware to check admin role
const requireAdmin = async (req: any, res: any, next: any) => {
  try {
    const user = await User.findById(req.user.userId);
    
    if (!user) {
      return res.status(StatusCodes.NOT_FOUND).json({
        success: false,
        message: 'User not found'
      });
    }

    // Check if user has admin role or special permissions
    const isAdmin = user.profile?.role === 'admin' || 
                   user.email === 'admin@site.com' || 
                   user.profile?.isAdmin === true;

    if (!isAdmin) {
      logger.warn('Unauthorized admin access attempt', { 
        userId: user._id, 
        email: user.email 
      });
      
      return res.status(StatusCodes.FORBIDDEN).json({
        success: false,
        message: 'Admin access required'
      });
    }

    req.adminUser = user;
    next();
  } catch (error) {
    logger.error('Admin middleware error:', error);
    return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Get dashboard statistics
router.get('/stats', authenticateToken, requireAdmin, async (req: any, res: any) => {
  try {
    const totalUsers = await User.countDocuments();
    const activeUsers = await User.countDocuments({ 'profile.status': 'active' });
    const bannedUsers = await User.countDocuments({ 'profile.status': 'banned' });
    
    // You can add more statistics here
    const stats = {
      totalUsers,
      activeUsers,
      bannedUsers,
      pendingReports: 0, // TODO: Add reports model
      onlineUsers: 0,    // TODO: Add from socket connections
    };

    logger.info('Admin stats requested', { adminId: req.adminUser._id });

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error('Admin stats error:', error);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: 'Failed to fetch statistics'
    });
  }
});

// Get all users with pagination
router.get('/users', authenticateToken, requireAdmin, async (req: any, res: any) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 50;
    const search = req.query.search as string;
    const status = req.query.status as string;

    const skip = (page - 1) * limit;
    
    // Build query
    const query: any = {};
    
    if (search) {
      query.$or = [
        { 'profile.firstName': { $regex: search, $options: 'i' } },
        { 'profile.lastName': { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { username: { $regex: search, $options: 'i' } }
      ];
    }

    if (status) {
      query['profile.status'] = status;
    }

    const users = await User.find(query)
      .select('username email profile createdAt lastActive')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await User.countDocuments(query);

    const formattedUsers = users.map(user => ({
      id: user._id,
      name: `${user.profile?.firstName || ''} ${user.profile?.lastName || ''}`.trim(),
      username: user.username,
      email: user.email,
      status: user.profile?.status || 'active',
      role: user.profile?.role || 'user',
      createdAt: user.createdAt,
      lastActive: user.lastActive,
      reports: 0 // TODO: Add reports count
    }));

    logger.info('Admin users list requested', { 
      adminId: req.adminUser._id,
      page,
      limit,
      search: search || 'none',
      total
    });

    res.json({
      success: true,
      data: {
        users: formattedUsers,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    logger.error('Admin users list error:', error);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: 'Failed to fetch users'
    });
  }
});

// Ban a user
router.post('/users/:userId/ban', authenticateToken, requireAdmin, async (req: any, res: any) => {
  try {
    const { userId } = req.params;
    const { reason } = req.body;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(StatusCodes.NOT_FOUND).json({
        success: false,
        message: 'User not found'
      });
    }

    // Prevent banning other admins
    if (user.profile?.role === 'admin') {
      return res.status(StatusCodes.FORBIDDEN).json({
        success: false,
        message: 'Cannot ban admin users'
      });
    }

    // Update user status
    await User.findByIdAndUpdate(userId, {
      $set: {
        'profile.status': 'banned',
        'profile.bannedAt': new Date(),
        'profile.bannedBy': req.adminUser._id,
        'profile.banReason': reason || 'No reason provided'
      }
    });

    logger.warn('User banned by admin', {
      bannedUserId: userId,
      bannedUserEmail: user.email,
      adminId: req.adminUser._id,
      adminEmail: req.adminUser.email,
      reason
    });

    res.json({
      success: true,
      message: 'User banned successfully'
    });
  } catch (error) {
    logger.error('Admin ban user error:', error);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: 'Failed to ban user'
    });
  }
});

// Unban a user
router.post('/users/:userId/unban', authenticateToken, requireAdmin, async (req: any, res: any) => {
  try {
    const { userId } = req.params;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(StatusCodes.NOT_FOUND).json({
        success: false,
        message: 'User not found'
      });
    }

    // Update user status
    await User.findByIdAndUpdate(userId, {
      $set: {
        'profile.status': 'active'
      },
      $unset: {
        'profile.bannedAt': '',
        'profile.bannedBy': '',
        'profile.banReason': ''
      }
    });

    logger.info('User unbanned by admin', {
      unbannedUserId: userId,
      unbannedUserEmail: user.email,
      adminId: req.adminUser._id,
      adminEmail: req.adminUser.email
    });

    res.json({
      success: true,
      message: 'User unbanned successfully'
    });
  } catch (error) {
    logger.error('Admin unban user error:', error);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: 'Failed to unban user'
    });
  }
});

// Get user details
router.get('/users/:userId', authenticateToken, requireAdmin, async (req: any, res: any) => {
  try {
    const { userId } = req.params;

    const user = await User.findById(userId)
      .select('-password -refreshTokens');

    if (!user) {
      return res.status(StatusCodes.NOT_FOUND).json({
        success: false,
        message: 'User not found'
      });
    }

    logger.info('Admin user details requested', {
      requestedUserId: userId,
      adminId: req.adminUser._id
    });

    res.json({
      success: true,
      data: user
    });
  } catch (error) {
    logger.error('Admin user details error:', error);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: 'Failed to fetch user details'
    });
  }
});

// Update user role
router.put('/users/:userId/role', authenticateToken, requireAdmin, async (req: any, res: any) => {
  try {
    const { userId } = req.params;
    const { role } = req.body;

    if (!['user', 'moderator', 'admin'].includes(role)) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        success: false,
        message: 'Invalid role'
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(StatusCodes.NOT_FOUND).json({
        success: false,
        message: 'User not found'
      });
    }

    await User.findByIdAndUpdate(userId, {
      $set: {
        'profile.role': role
      }
    });

    logger.info('User role updated by admin', {
      updatedUserId: userId,
      updatedUserEmail: user.email,
      newRole: role,
      adminId: req.adminUser._id,
      adminEmail: req.adminUser.email
    });

    res.json({
      success: true,
      message: 'User role updated successfully'
    });
  } catch (error) {
    logger.error('Admin update user role error:', error);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: 'Failed to update user role'
    });
  }
});

export default router;