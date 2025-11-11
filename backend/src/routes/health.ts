import { Router, Request, Response } from 'express';
import { config } from '../config/environment';

const router = Router();

// Health check endpoint
router.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    environment: config.env,
    version: '1.0.0',
    services: {
      database: 'connected', // You can add actual health checks here
      redis: 'optional',
      twilio: config.twilio.accountSid ? 'configured' : 'not configured',
      cloudinary: config.cloudinary.cloudName ? 'configured' : 'not configured',
    }
  });
});

// API status endpoint
router.get('/status', (req: Request, res: Response) => {
  res.json({
    api: 'ShallMeet Dating App API',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    endpoints: {
      auth: '/api/auth/*',
      users: '/api/users/*',
      video: '/api/video/*',
    },
    features: {
      authentication: 'JWT',
      realtime: 'Socket.IO',
      video: 'Twilio',
      storage: 'Cloudinary',
      database: 'MongoDB',
    }
  });
});

export default router;