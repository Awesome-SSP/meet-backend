// Redis is optional - will be used in production if available
let Redis: any;
try {
  Redis = require('ioredis');
} catch (error) {
  // Redis not available, will use memory store
}

import logger from './logger';

// OTP Session Manager using Redis for production
export interface OTPSession {
  otp: string;
  expiresAt: Date;
  attempts: number;
  maxAttempts: number;
  phoneNumber: string;
  email?: string;
  userData?: any;
  type: 'login' | 'register' | 'dashboard_access';
  verified: boolean;
}

class OTPSessionManager {
  private redis: any = null;
  private memoryStore = new Map<string, OTPSession>();
  private useRedis: boolean;

  constructor() {
    this.useRedis = process.env.NODE_ENV === 'production' && !!process.env.REDIS_URL && !!Redis;
    
    if (this.useRedis && Redis) {
      try {
        this.redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');
        logger.info('OTP Session Manager initialized with Redis');
        
        this.redis.on('error', (error: any) => {
          logger.error('Redis connection error:', error);
          this.useRedis = false;
          this.redis = null;
        });
      } catch (error) {
        logger.error('Failed to initialize Redis for OTP sessions:', error);
        this.useRedis = false;
      }
    } else {
      logger.info('OTP Session Manager initialized with memory store (development mode)');
    }
  }

  async setSession(sessionId: string, session: OTPSession): Promise<boolean> {
    try {
      if (this.useRedis && this.redis) {
        const sessionData = JSON.stringify({
          ...session,
          expiresAt: session.expiresAt.toISOString(),
        });
        
        // Set with expiration time (5 minutes)
        await this.redis.setex(`otp:${sessionId}`, 300, sessionData);
        return true;
      } else {
        this.memoryStore.set(sessionId, session);
        return true;
      }
    } catch (error) {
      logger.error('Failed to set OTP session:', error);
      return false;
    }
  }

  async getSession(sessionId: string): Promise<OTPSession | null> {
    try {
      if (this.useRedis && this.redis) {
        const sessionData = await this.redis.get(`otp:${sessionId}`);
        if (!sessionData) return null;
        
        const parsed = JSON.parse(sessionData);
        return {
          ...parsed,
          expiresAt: new Date(parsed.expiresAt),
        };
      } else {
        return this.memoryStore.get(sessionId) || null;
      }
    } catch (error) {
      logger.error('Failed to get OTP session:', error);
      return null;
    }
  }

  async deleteSession(sessionId: string): Promise<boolean> {
    try {
      if (this.useRedis && this.redis) {
        await this.redis.del(`otp:${sessionId}`);
        return true;
      } else {
        return this.memoryStore.delete(sessionId);
      }
    } catch (error) {
      logger.error('Failed to delete OTP session:', error);
      return false;
    }
  }

  async updateSession(sessionId: string, updates: Partial<OTPSession>): Promise<boolean> {
    try {
      const existingSession = await this.getSession(sessionId);
      if (!existingSession) return false;

      const updatedSession = { ...existingSession, ...updates };
      return await this.setSession(sessionId, updatedSession);
    } catch (error) {
      logger.error('Failed to update OTP session:', error);
      return false;
    }
  }

  async cleanExpiredSessions(): Promise<void> {
    try {
      if (this.useRedis) {
        // Redis handles expiration automatically
        return;
      }
      
      // Clean memory store
      const now = new Date();
      for (const [sessionId, session] of this.memoryStore.entries()) {
        if (session.expiresAt < now) {
          this.memoryStore.delete(sessionId);
        }
      }
    } catch (error) {
      logger.error('Failed to clean expired OTP sessions:', error);
    }
  }

  async getAllActiveSessions(): Promise<Map<string, OTPSession>> {
    const activeSessions = new Map<string, OTPSession>();
    
    try {
      if (this.useRedis && this.redis) {
        const keys = await this.redis.keys('otp:*');
        for (const key of keys) {
          const sessionId = key.replace('otp:', '');
          const session = await this.getSession(sessionId);
          if (session) {
            activeSessions.set(sessionId, session);
          }
        }
      } else {
        // Filter expired sessions from memory store
        const now = new Date();
        for (const [sessionId, session] of this.memoryStore.entries()) {
          if (session.expiresAt >= now) {
            activeSessions.set(sessionId, session);
          }
        }
      }
    } catch (error) {
      logger.error('Failed to get active OTP sessions:', error);
    }
    
    return activeSessions;
  }

  async getSessionStats(): Promise<{
    totalSessions: number;
    sessionsByType: Record<string, number>;
    expiringSoon: number; // Sessions expiring within 1 minute
  }> {
    try {
      const activeSessions = await this.getAllActiveSessions();
      const stats = {
        totalSessions: activeSessions.size,
        sessionsByType: {} as Record<string, number>,
        expiringSoon: 0,
      };

      const oneMinuteFromNow = new Date(Date.now() + 60000);

      for (const session of activeSessions.values()) {
        stats.sessionsByType[session.type] = (stats.sessionsByType[session.type] || 0) + 1;
        
        if (session.expiresAt <= oneMinuteFromNow) {
          stats.expiringSoon++;
        }
      }

      return stats;
    } catch (error) {
      logger.error('Failed to get OTP session stats:', error);
      return {
        totalSessions: 0,
        sessionsByType: {},
        expiringSoon: 0,
      };
    }
  }
}

// Singleton instance
export const otpSessionManager = new OTPSessionManager();

// Auto-cleanup for memory store (run every 5 minutes)
if (process.env.NODE_ENV !== 'production') {
  setInterval(() => {
    otpSessionManager.cleanExpiredSessions();
  }, 5 * 60 * 1000);
}