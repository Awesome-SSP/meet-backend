import { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { RateLimiterRedis } from 'rate-limiter-flexible';
import helmet from 'helmet';
import compression from 'compression';
import cors from 'cors';
import { config } from '../config/environment';
import { logger } from '../services';

// CORS configuration - permissive: allow requests from any origin
// Note: using `origin: true` causes the CORS middleware to reflect the request
// origin in the Access-Control-Allow-Origin header which allows credentials
// (cookies/Authorization) to work while permitting any origin.
export const corsOptions = {
  origin: true,
  credentials: true,
  optionsSuccessStatus: 200,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: [
    'Origin',
    'X-Requested-With',
    'Content-Type',
    'Accept',
    'Authorization',
    'Cache-Control',
    'X-HTTP-Method-Override',
  ],
};

// Security headers middleware
export const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:", "blob:"],
      connectSrc: ["'self'", "wss:", "ws:"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
    },
  },
  crossOriginEmbedderPolicy: false,
});

// Compression middleware
export const compressionMiddleware = compression({
  filter: (req, res) => {
    if (req.headers['x-no-compression']) {
      return false;
    }
    return compression.filter(req, res);
  },
  level: 6,
  threshold: 1024,
});

// Basic rate limiting
export const basicRateLimit = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    // Skip rate limiting for health checks
    if (req.path === '/health' || req.path === '/api/health') return true;
    // Defer to per-user rate limiters on authenticated user routes and aliases
    if (req.path.startsWith('/api/users')) return true;
    if (req.path === '/nearby' || req.path === '/api/nearby') return true;
    if (req.path === '/verify-otp' || req.path === '/api/verify-otp') return true;
    return false;
  },
});

// Strict rate limiting for authentication endpoints
export const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 attempts per 15 minutes
  message: {
    success: false,
    message: 'Too many authentication attempts, please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// More lenient rate limiting for OTP endpoints during development
export const otpRateLimit = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: config.env === 'development' ? 50 : 15, // 50 in dev, 15 in production
  message: {
    success: false,
    message: 'Too many OTP requests, please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  // Key by identifier (email/phone) when available to avoid penalizing multiple users behind the same IP
  keyGenerator: (req: Request) => {
    try {
      const body: any = req.body || {};
      return (body.identifier || body.phoneNumber || req.ip || 'unknown').toString();
    } catch {
      return req.ip || 'unknown';
    }
  },
  skip: (req) => {
    // In development, be even more lenient for localhost
    if (config.env === 'development' && 
        (req.ip?.includes('127.0.0.1') || req.ip?.includes('::1') || req.ip?.includes('192.168.'))) {
      return false; // Don't skip, but very high limit applies
    }
    return false;
  },
});

// File upload rate limiting
export const uploadRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5, // 5 uploads per minute
  message: {
    success: false,
    message: 'Too many file uploads, please try again later.',
  },
});

// Video call rate limiting
export const videoCallRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 3, // 3 video calls per minute
  message: {
    success: false,
    message: 'Too many video call attempts, please try again later.',
  },
});

// Discovery endpoint rate limiting (per user/IP)
export const discoveryRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  // Increased to 60/min to reduce accidental 429s from legitimate clients.
  // If you scale to multiple instances, replace with a Redis-backed limiter.
  max: 60, // 60 discovery requests per minute
  message: {
    success: false,
    message: 'Too many discovery requests, please slow down.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request) => {
    // Prefer per-user limiting when authenticated; fallback to IP
    // Add debug logging here to help diagnose whether limits are applied per-user or per-IP.
    const key = ((req as any).userId || req.ip || 'unknown').toString();
    try {
      // Use logger if available, otherwise fall back to console.debug
      // This helps quickly see whether requests are being keyed by IP (shared NAT) or by userId.
      // Keep logs at debug level to avoid noise in production.
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { logger } = require('../services');
      if (logger && typeof logger.debug === 'function') {
        logger.debug(`discoveryRateLimit keyGenerator -> key=${key}, userId=${(req as any).userId || 'none'}, ip=${req.ip}`);
      } else {
        console.debug(`discoveryRateLimit keyGenerator -> key=${key}, userId=${(req as any).userId || 'none'}, ip=${req.ip}`);
      }
    } catch (err) {
      // Ignore logging failures
      // eslint-disable-next-line no-console
      console.debug('discoveryRateLimit keyGenerator logging failed', err);
    }

    return key;
  },
  handler: (req: Request, res: Response /*, next: NextFunction */) => {
    // Provide Retry-After to help client backoff
    res.setHeader('Retry-After', Math.ceil(60).toString());
    return res.status(429).json({
      success: false,
      message: 'Too many discovery requests, please try again shortly.',
    });
  },
});

// Nearby endpoint rate limiting: keyed by userId when available to avoid
// penalizing multiple users behind the same NAT. Slightly more generous
// than the global limiter for interactive discovery flows.
export const nearbyRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 120, // allow up to 120 nearby requests per minute per userId/ip
  message: {
    success: false,
    message: 'Too many requests to nearby, please slow down.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request) => {
    return ((req as any).userId || req.ip || 'unknown').toString();
  },
  handler: (req: Request, res: Response) => {
    res.setHeader('Retry-After', Math.ceil(60).toString());
    return res.status(429).json({
      success: false,
      message: 'Too many requests to nearby, please try again shortly.',
    });
  },
});

// General per-user rate limit for authenticated user routes
export const userGeneralRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 240, // allow up to 240 requests per minute per user (4 rps)
  message: {
    success: false,
    message: 'Too many requests, please slow down.',
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request) => {
    return ((req as any).userId || req.ip || 'unknown').toString();
  },
  handler: (req: Request, res: Response) => {
    res.setHeader('Retry-After', Math.ceil(60).toString());
    return res.status(429).json({
      success: false,
      message: 'Too many requests, please try again shortly.',
    });
  },
});

// Request logging middleware
export const requestLogger = (req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    const logData = {
      method: req.method,
      url: req.url,
      status: res.statusCode,
      duration: `${duration}ms`,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      userId: (req as any).userId,
    };
    
    if (res.statusCode >= 400) {
      logger.warn('Request completed with error:', logData);
    } else {
      logger.info('Request completed:', logData);
    }
  });
  
  next();
};

// Error handling middleware
export const errorHandler = (
  error: any,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  logger.error('Unhandled error:', {
    error: error.message,
    stack: error.stack,
    url: req.url,
    method: req.method,
    userId: (req as any).userId,
  });

  // Don't expose internal errors in production
  if (config.env === 'production') {
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }

  res.status(error.status || 500).json({
    success: false,
    message: error.message || 'Internal server error',
    ...(config.env === 'development' && { stack: error.stack }),
  });
};

// 404 handler
export const notFoundHandler = (req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.url} not found`,
  });
};

// Validation middleware for common inputs
export const sanitizeInput = (req: Request, res: Response, next: NextFunction) => {
  // Remove potentially harmful characters from string inputs
  const sanitizeString = (str: any): any => {
    if (typeof str === 'string') {
      return str
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '') // Remove script tags
        .replace(/javascript:/gi, '') // Remove javascript: protocol
        .trim();
    }
    return str;
  };

  // Recursively sanitize object properties
  const sanitizeObject = (obj: any): any => {
    if (obj === null || obj === undefined) return obj;
    
    if (Array.isArray(obj)) {
      return obj.map(sanitizeObject);
    }
    
    if (typeof obj === 'object') {
      const sanitized: any = {};
      for (const key in obj) {
        if (obj.hasOwnProperty(key)) {
          sanitized[key] = sanitizeObject(obj[key]);
        }
      }
      return sanitized;
    }
    
    return sanitizeString(obj);
  };

  // Sanitize request body
  if (req.body) {
    req.body = sanitizeObject(req.body);
  }

  // Sanitize query parameters
  if (req.query) {
    req.query = sanitizeObject(req.query);
  }

  next();
};

// IP whitelist middleware (for admin routes)
export const ipWhitelist = (allowedIPs: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const clientIP = req.ip || req.connection.remoteAddress || req.socket.remoteAddress;
    
    if (allowedIPs.includes(clientIP || '')) {
      next();
    } else {
      logger.warn(`Blocked request from unauthorized IP: ${clientIP}`);
      res.status(403).json({
        success: false,
        message: 'Access denied',
      });
    }
  };
};

// Content type validation middleware
export const validateContentType = (allowedTypes: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const contentType = req.get('Content-Type');
    
    if (req.method === 'GET' || req.method === 'DELETE') {
      return next();
    }
    
    if (!contentType || !allowedTypes.some(type => contentType.includes(type))) {
      return res.status(400).json({
        success: false,
        message: 'Invalid content type',
      });
    }
    
    next();
  };
};

// Request size limiter
export const requestSizeLimiter = (maxSize: string = '10mb') => {
  return (req: Request, res: Response, next: NextFunction) => {
    const contentLength = req.get('Content-Length');
    const maxBytes = parseFloat(maxSize) * (maxSize.includes('mb') ? 1024 * 1024 : 1024);
    
    if (contentLength && parseInt(contentLength) > maxBytes) {
      return res.status(413).json({
        success: false,
        message: 'Request entity too large',
      });
    }
    
    next();
  };
};

// Health check middleware
export const healthCheck = (req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: 'Server is healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
  });
};