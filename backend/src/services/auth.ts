import jwt, { SignOptions } from 'jsonwebtoken';
import { Types } from 'mongoose';
import { config } from '../config/environment';
import logger from './logger';

interface TokenPayload {
  userId: string;
  email: string;
  iat?: number;
  exp?: number;
}

interface RefreshTokenPayload {
  userId: string;
  tokenVersion: number;
  iat?: number;
  exp?: number;
}

class AuthService {
  private jwtSecret: string;
  private jwtRefreshSecret: string;
  private jwtExpiresIn: string;
  private jwtRefreshExpiresIn: string;

  constructor() {
    this.jwtSecret = config.jwt.secret;
    this.jwtRefreshSecret = config.jwt.refreshSecret;
    this.jwtExpiresIn = config.jwt.expiresIn;
    this.jwtRefreshExpiresIn = config.jwt.refreshExpiresIn;
  }

  /**
   * Generate access token
   */
  generateAccessToken(userId: Types.ObjectId, email: string): string {
    try {
      return jwt.sign(
        { userId: userId.toString(), email },
        this.jwtSecret,
        { expiresIn: this.jwtExpiresIn } as SignOptions
      );
    } catch (error) {
      logger.error('Error generating access token:', error);
      throw new Error('Token generation failed');
    }
  }

  /**
   * Generate refresh token
   */
  generateRefreshToken(userId: Types.ObjectId, tokenVersion: number = 0): string {
    try {
      return jwt.sign(
        { userId: userId.toString(), tokenVersion },
        this.jwtRefreshSecret,
        { expiresIn: this.jwtRefreshExpiresIn } as SignOptions
      );
    } catch (error) {
      logger.error('Error generating refresh token:', error);
      throw new Error('Refresh token generation failed');
    }
  }

  /**
   * Verify access token
   */
  verifyAccessToken(token: string): TokenPayload {
    try {
      return jwt.verify(token, this.jwtSecret) as TokenPayload;
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        throw new Error('Invalid token');
      }
      if (error instanceof jwt.TokenExpiredError) {
        throw new Error('Token expired');
      }
      logger.error('Token verification error:', error);
      throw new Error('Token verification failed');
    }
  }

  /**
   * Verify refresh token
   */
  verifyRefreshToken(token: string): RefreshTokenPayload {
    try {
      return jwt.verify(token, this.jwtRefreshSecret) as RefreshTokenPayload;
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        throw new Error('Invalid refresh token');
      }
      if (error instanceof jwt.TokenExpiredError) {
        throw new Error('Refresh token expired');
      }
      logger.error('Refresh token verification error:', error);
      throw new Error('Refresh token verification failed');
    }
  }

  /**
   * Generate token pair (access + refresh)
   */
  generateTokenPair(userId: Types.ObjectId, email: string, tokenVersion: number = 0) {
    return {
      accessToken: this.generateAccessToken(userId, email),
      refreshToken: this.generateRefreshToken(userId, tokenVersion),
      expiresIn: this.jwtExpiresIn,
    };
  }

  /**
   * Extract token from Authorization header
   */
  extractTokenFromHeader(authHeader?: string): string | null {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return null;
    }
    return authHeader.substring(7); // Remove 'Bearer ' prefix
  }

  /**
   * Get token expiration date
   */
  getTokenExpiration(token: string): Date | null {
    try {
      const decoded = jwt.decode(token) as any;
      if (decoded && decoded.exp) {
        return new Date(decoded.exp * 1000);
      }
      return null;
    } catch (error) {
      logger.error('Error getting token expiration:', error);
      return null;
    }
  }

  /**
   * Check if token is expired
   */
  isTokenExpired(token: string): boolean {
    const expiration = this.getTokenExpiration(token);
    if (!expiration) return true;
    return expiration < new Date();
  }
}

export const authService = new AuthService();