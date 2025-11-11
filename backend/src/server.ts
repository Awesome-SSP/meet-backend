import express from 'express';
import { createServer } from 'http';
import cors from 'cors';
import morgan from 'morgan';
import 'express-async-errors';

// Import configuration and services
import { config } from './config/environment';
import { databaseService, logger } from './services';
import SocketService from './socket/socketService';

// Import middleware
import {
  corsOptions,
  securityHeaders,
  compressionMiddleware,
  basicRateLimit,
  authRateLimit,
  otpRateLimit,
  requestLogger,
  errorHandler,
  notFoundHandler,
  sanitizeInput,
  validateContentType,
  healthCheck,
} from './middleware/security';

// Import routes
import authRoutes from './routes/auth';
import userRoutes from './routes/users';
import { authenticateToken } from './middleware/auth-new';
import videoRoutes from './routes/video';
import healthRoutes from './routes/health';
import otpRoutes from './routes/otp';
import notificationRoutes from './routes/notifications';
import messagesRoutes from './routes/messages';
import debugRoutes from './routes/debug';
import rtcRoutes from './routes/rtc';
import adminRoutes from './routes/admin';
import path from 'path';

// Create Express app
const app = express();
const server = createServer(app);

// Initialize Socket.IO service
let socketService: SocketService;

// Trust proxy for accurate IP addresses
app.set('trust proxy', 1);

// Basic middleware
app.use(securityHeaders);
app.use(cors(corsOptions));
app.use(compressionMiddleware);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(sanitizeInput);
app.use(requestLogger);

// Morgan logging in development
if (config.env === 'development') {
  app.use(morgan('dev'));
}

// Health check endpoint (before rate limiting)
app.get('/health', healthCheck);
app.get('/api/health', healthCheck);

// Apply rate limiting
app.use(basicRateLimit);

// Content type validation for API routes
app.use('/api', validateContentType(['application/json', 'multipart/form-data']));

// Health and status routes (no auth required)
app.use('/', healthRoutes);

// API Routes
app.use('/api/auth', authRateLimit, authRoutes);
app.use('/api/otp', otpRateLimit, otpRoutes);
// Protect all user routes with JWT auth to ensure req.userId is available
app.use('/api/users', authenticateToken, userRoutes);
// Protect video routes with auth (they rely on req.userId)
app.use('/api/video', authenticateToken, videoRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/messages', messagesRoutes);  // Fixed: Use /api/messages prefix
app.use('/api/debug', debugRoutes);  // Debug routes
app.use('/api/rtc', rtcRoutes); // Unified real-time communication endpoint
app.use('/api/admin', adminRoutes); // Admin panel API routes

// Serve web admin panel static files
app.use('/admin', express.static(path.join(__dirname, '../../web-admin')));

// Admin panel route (redirect to admin panel)
app.get('/admin-panel', (req, res) => {
  res.redirect('/admin');
});

// API documentation route
app.get('/api', (req, res) => {
  res.json({
    success: true,
    message: 'ShallMeet API v1.0',
    version: '1.0.0',
    endpoints: {
      auth: {
        register: 'POST /api/auth/register',
        login: 'POST /api/auth/login',
        refresh: 'POST /api/auth/refresh',
        logout: 'POST /api/auth/logout',
      },
      otp: {
        sendRegistrationOTP: 'POST /api/otp/send-registration-otp',
        sendLoginOTP: 'POST /api/otp/send-login-otp',
        sendDashboardAccessOTP: 'POST /api/otp/send-dashboard-access-otp',
        verifyOTP: 'POST /api/otp/verify-otp',
        resendOTP: 'POST /api/otp/resend-otp',
      },
      users: {
        profile: 'GET /api/users/profile',
        discover: 'GET /api/users/discover',
        updateLocation: 'PUT /api/users/location',
        like: 'POST /api/users/:targetUserId/like',
      },
      video: {
        initiate: 'POST /api/video/initiate',
        token: 'POST /api/video/:callId/token',
        answer: 'POST /api/video/:callId/answer',
        reject: 'POST /api/video/:callId/reject',
        end: 'POST /api/video/:callId/end',
      },
      admin: {
        stats: 'GET /api/admin/stats',
        users: 'GET /api/admin/users',
        banUser: 'POST /api/admin/users/:userId/ban',
        unbanUser: 'POST /api/admin/users/:userId/unban',
        userDetails: 'GET /api/admin/users/:userId',
        updateRole: 'PUT /api/admin/users/:userId/role',
      },
    },
    webAdmin: '/admin',
    docs: '/api/docs',
  });
});

// Error handlers (must be last)
app.use(notFoundHandler);
app.use(errorHandler);

// Graceful shutdown function
const gracefulShutdown = async (signal: string) => {
  logger.info(`${signal} received. Starting graceful shutdown...`);

  server.close(async () => {
    logger.info('HTTP server closed');

    try {
      await databaseService.disconnect();
      logger.info('Database connection closed');
      
      process.exit(0);
    } catch (error) {
      logger.error('Error during shutdown:', error);
      process.exit(1);
    }
  });

  // Force shutdown after 30 seconds
  setTimeout(() => {
    logger.error('Forced shutdown due to timeout');
    process.exit(1);
  }, 30000);
};

// Handle shutdown signals
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  gracefulShutdown('UNCAUGHT_EXCEPTION');
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
  gracefulShutdown('UNHANDLED_REJECTION');
});

// Start server function
const startServer = async () => {
  try {
    // Connect to database
    logger.info('Connecting to MongoDB...');
    await databaseService.connect();
    logger.info('MongoDB connected successfully');

    // Initialize Socket.IO service
    socketService = new SocketService(server);
    logger.info('Socket.IO service initialized');

    // Start HTTP server
    server.listen(config.port, () => {
      logger.info(`🚀 Server is running on port ${config.port}`);
      logger.info(`📱 Environment: ${config.env}`);
      logger.info(`🌐 CORS origins: ${config.cors.origin.join(', ')}`);
      
      if (config.env === 'development') {
        logger.info(`📖 API Documentation: http://localhost:${config.port}/api`);
        logger.info(`🔍 Health Check: http://localhost:${config.port}/health`);
      }
    });

  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

// Start the server
startServer();

export { app, server, socketService };