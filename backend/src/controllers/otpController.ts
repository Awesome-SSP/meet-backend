import { Request, Response } from 'express';
import { body, validationResult } from 'express-validator';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { StatusCodes } from 'http-status-codes';
import { User } from '../models';
import { SMSService } from '../services/sms';
import logger from '../services/logger';
import { otpSessionManager, OTPSession } from '../services/otpSessionManager';

const smsService = SMSService.getInstance();

// Generate a 6-digit OTP
function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// Generate session ID
function generateSessionId(): string {
  return crypto.randomBytes(32).toString('hex');
}

// Validation middleware
const validateOTPRequest = (req: Request, res: Response, next: any) => {
  console.log('\n🔍 ========================================');
  console.log('📋 VALIDATION CHECK:');
  console.log('Request body:', JSON.stringify(req.body, null, 2));
  console.log('Request headers:', req.headers['content-type']);
  console.log('🔍 ========================================\n');
  
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    console.log('\n❌ ========================================');
    console.log('❌ VALIDATION FAILED:');
    console.log('Errors:', JSON.stringify(errors.array(), null, 2));
    console.log('❌ ========================================\n');
    
    return res.status(StatusCodes.BAD_REQUEST).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array(),
    });
  }
  
  console.log('✅ Validation passed!');
  next();
};

/**
 * Send OTP for registration
 */
export const sendRegistrationOTP = [
  body('phoneNumber')
    .matches(/^\+?[1-9]\d{1,14}$/)
    .withMessage('Please provide a valid phone number'),
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('firstName')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('First name must be between 2 and 50 characters'),
  body('lastName')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Last name must be between 2 and 50 characters'),
  body('username')
    .trim()
    .isLength({ min: 3, max: 30 })
    .matches(/^[a-zA-Z0-9_]+$/)
    .withMessage('Username must be 3-30 characters and contain only letters, numbers, and underscores'),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long'),

  validateOTPRequest,

  async (req: Request, res: Response) => {
    try {
      await otpSessionManager.cleanExpiredSessions();
      
  const { phoneNumber, email, username, firstName, lastName, password, dateOfBirth, gender, location } = req.body;

      // Check if user already exists
      const existingUser = await User.findOne({ 
        $or: [
          { email }, 
          { username: username.toLowerCase() }, 
          { 'profile.phoneNumber': phoneNumber }
        ] 
      });

      if (existingUser) {
        let conflictField = 'email';
        if (existingUser.username === username.toLowerCase()) conflictField = 'username';
        else if (existingUser.profile?.phoneNumber === phoneNumber) conflictField = 'phone number';
        
        return res.status(StatusCodes.CONFLICT).json({
          success: false,
          message: `User with this ${conflictField} already exists`,
        });
      }

      // Generate OTP and session
      const otp = generateOTP();
      const sessionId = generateSessionId();
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

      console.log(`\n🔑 [REGISTRATION OTP] Generated OTP: ${otp}`);
      console.log(`📧 Email: ${email}`);
      console.log(`📱 Phone: ${phoneNumber}`);
      console.log(`🆔 Session ID: ${sessionId}\n`);

      // Store OTP session
  const sessionStored = await otpSessionManager.setSession(sessionId, {
        otp,
        expiresAt,
        attempts: 0,
        maxAttempts: 3,
        phoneNumber,
        email,
        userData: {
          email: (email || '').trim().toLowerCase(),
          username: username.toLowerCase(),
          // Store plaintext here; User pre-save hook will hash exactly once
          password,
          profile: {
            firstName,
            lastName,
            phoneNumber,
            dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : undefined,
            gender,
            location: location ? {
              type: 'Point',
              coordinates: [location.longitude, location.latitude],
              address: location.address,
            } : undefined,
          }
        },
        type: 'register',
        verified: false,
      });

      if (!sessionStored) {
        return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
          success: false,
          message: 'Failed to create OTP session. Please try again.',
        });
      }

      // Send OTP via SMS
      const smsResult = await smsService.sendOTP(phoneNumber, otp);
      
      if (!smsResult.success) {
        await otpSessionManager.deleteSession(sessionId);
        return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
          success: false,
          message: 'Failed to send OTP. Please try again.',
        });
      }

      logger.info(`Registration OTP sent to ${phoneNumber}`, { sessionId, messageId: smsResult.messageId });

      // 🔥 DEVELOPMENT OTP DISPLAY FOR TESTING 🔥
      console.log('\n' + '='.repeat(50));
      console.log('🔥 OTP FOR TESTING (DEVELOPMENT ONLY) 🔥');
      console.log(`📱 Phone: ${phoneNumber}`);
      console.log(`🔐 OTP CODE: ${otp}`);
      console.log(`⏰ Expires in 5 minutes`);
      console.log(`🆔 Session: ${sessionId}`);
      console.log('='.repeat(50) + '\n');

      res.status(StatusCodes.OK).json({
        success: true,
        message: 'OTP sent successfully',
        sessionId,
        expiresIn: 300, // 5 minutes in seconds
      });

    } catch (error) {
      logger.error('Registration OTP error:', error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: 'Internal server error',
      });
    }
  }
];

/**
 * Send OTP for login
 */
export const sendLoginOTP = [
  body('identifier')
    .notEmpty()
    .withMessage('Email or phone number is required'),
  body('password')
    .optional()
    .custom((value, { req }) => {
      const { identifier } = req.body;
      
      // If identifier looks like an email, password is required
      if (identifier && identifier.includes('@')) {
        if (!value) {
          throw new Error('Password is required for email login');
        }
      }
      
      // For phone numbers, password is optional (passwordless OTP login)
      return true;
    }),

  validateOTPRequest,

  async (req: Request, res: Response) => {
    console.log('\n🚀 ========================================');
    console.log('📞 SEND LOGIN OTP REQUEST:');
    console.log('Body:', JSON.stringify(req.body, null, 2));
    console.log('IP:', req.ip);
    console.log('User-Agent:', req.headers['user-agent']);
    console.log('🚀 ========================================\n');
    
    try {
      await otpSessionManager.cleanExpiredSessions();
      
      const { identifier, password } = req.body;

      // Normalize identifier to avoid case/whitespace mismatches
      const rawIdentifier = (identifier || '').trim();
      const isEmail = rawIdentifier.includes('@');
      const normalizedIdentifier = isEmail ? rawIdentifier.toLowerCase() : rawIdentifier;

      // Check if identifier is email or phone
      const query = isEmail 
        ? { email: normalizedIdentifier }
        : { 'profile.phoneNumber': normalizedIdentifier };

      console.log(`\n🔍 [LOGIN DEBUG] Authentication type: ${isEmail ? 'EMAIL' : 'PHONE'}`);
  console.log(`🔍 [LOGIN DEBUG] Identifier (raw): ${rawIdentifier}`);
  console.log(`🔍 [LOGIN DEBUG] Identifier (normalized): ${normalizedIdentifier}`);
      console.log(`🔍 [LOGIN DEBUG] Query: ${JSON.stringify(query)}`);
      console.log(`🔍 [LOGIN DEBUG] Password provided: ${password ? 'Yes' : 'No'}`);

      // Find user
      const user = await User.findOne(query);
      console.log(`🔍 [LOGIN DEBUG] User found: ${user ? 'Yes' : 'No'}`);
      
      if (user) {
        console.log(`🔍 [LOGIN DEBUG] User email: ${user.email}`);
        console.log(`🔍 [LOGIN DEBUG] User phone: ${user.profile?.phoneNumber || 'Not set'}`);
        console.log(`🔍 [LOGIN DEBUG] User has password: ${user.password ? 'Yes' : 'No'}`);
      }
      
      if (!user) {
        console.log(`❌ [LOGIN DEBUG] User not found for identifier: ${identifier}`);
        return res.status(StatusCodes.UNAUTHORIZED).json({
          success: false,
          message: isEmail ? 'Invalid email or password' : 'Phone number not registered',
        });
      }

      // For email login, verify password is required and correct
      if (isEmail) {
        if (!password) {
          console.log(`❌ [LOGIN DEBUG] Password required for email login but not provided`);
          return res.status(StatusCodes.BAD_REQUEST).json({
            success: false,
            message: 'Password is required for email login',
          });
        }
        
        console.log(`🔍 [LOGIN DEBUG] Comparing password for email login...`);
        console.log(`🔍 [LOGIN DEBUG] Plain password: "${password}"`);
        console.log(`🔍 [LOGIN DEBUG] Stored hash: "${user.password.substring(0, 20)}..."`);
        console.log(`🔍 [LOGIN DEBUG] Hash algorithm: bcrypt with salt rounds`);
        
        const isPasswordValid = await bcrypt.compare(password, user.password);
        console.log(`🔍 [LOGIN DEBUG] Password valid: ${isPasswordValid}`);
        
        if (!isPasswordValid) {
          console.log(`❌ [LOGIN DEBUG] Password comparison failed`);
          return res.status(StatusCodes.UNAUTHORIZED).json({
            success: false,
            message: 'Invalid email or password',
          });
        }
        
        console.log(`✅ [LOGIN DEBUG] Email authentication successful`);
      }
      
      // For phone login, password is optional (passwordless OTP)
      console.log(`\n📱 [${isEmail ? 'EMAIL' : 'PHONE'} LOGIN] Authentication method:`, isEmail ? 'Password + OTP' : 'Passwordless OTP');

      // Generate OTP and session
      const otp = generateOTP();
      const sessionId = generateSessionId();
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes
      const phoneNumber = user.profile.phoneNumber;

      console.log(`\n🔑 [LOGIN OTP] Generated OTP: ${otp}`);
      console.log(`👤 User: ${user.email}`);
      console.log(`📱 Phone: ${phoneNumber}`);
      console.log(`🆔 Session ID: ${sessionId}\n`);

      if (!phoneNumber) {
        return res.status(StatusCodes.BAD_REQUEST).json({
          success: false,
          message: 'Phone number not found for this account',
        });
      }

      // Store OTP session
      const sessionStored = await otpSessionManager.setSession(sessionId, {
        otp,
        expiresAt,
        attempts: 0,
        maxAttempts: 3,
        phoneNumber,
        email: user.email,
        userData: { userId: user._id },
        type: 'login',
        verified: false,
      });

      if (!sessionStored) {
        return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
          success: false,
          message: 'Failed to create OTP session. Please try again.',
        });
      }

      // Send OTP via SMS
      const smsResult = await smsService.sendOTP(phoneNumber, otp);
      
      if (!smsResult.success) {
        await otpSessionManager.deleteSession(sessionId);
        return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
          success: false,
          message: 'Failed to send OTP. Please try again.',
        });
      }

      logger.info(`Login OTP sent to ${phoneNumber}`, { sessionId, userId: user._id, messageId: smsResult.messageId });

      res.status(StatusCodes.OK).json({
        success: true,
        message: 'OTP sent successfully',
        sessionId,
        expiresIn: 300, // 5 minutes in seconds
      });

    } catch (error) {
      logger.error('Login OTP error:', error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: 'Internal server error',
      });
    }
  }
];

/**
 * Send OTP for dashboard access (additional security)
 */
export const sendDashboardAccessOTP = [
  body('userId')
    .notEmpty()
    .withMessage('User ID is required'),

  validateOTPRequest,

  async (req: Request, res: Response) => {
    try {
      await otpSessionManager.cleanExpiredSessions();
      
      const { userId } = req.body;

      // Find user
      const user = await User.findById(userId);
      if (!user) {
        return res.status(StatusCodes.NOT_FOUND).json({
          success: false,
          message: 'User not found',
        });
      }

      const phoneNumber = user.profile.phoneNumber;
      if (!phoneNumber) {
        return res.status(StatusCodes.BAD_REQUEST).json({
          success: false,
          message: 'Phone number not found for this account',
        });
      }

      // Generate OTP and session
      const otp = generateOTP();
      const sessionId = generateSessionId();
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

      console.log(`\n🔑 [DASHBOARD ACCESS OTP] Generated OTP: ${otp}`);
      console.log(`👤 User ID: ${userId}`);
      console.log(`📱 Phone: ${phoneNumber}`);
      console.log(`🆔 Session ID: ${sessionId}\n`);

      // Store OTP session
      const sessionStored = await otpSessionManager.setSession(sessionId, {
        otp,
        expiresAt,
        attempts: 0,
        maxAttempts: 3,
        phoneNumber,
        email: user.email,
        userData: { userId: user._id },
        type: 'dashboard_access',
        verified: false,
      });

      if (!sessionStored) {
        return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
          success: false,
          message: 'Failed to create OTP session. Please try again.',
        });
      }

      // Send OTP via SMS
      const smsResult = await smsService.sendOTP(phoneNumber, otp);
      
      if (!smsResult.success) {
        await otpSessionManager.deleteSession(sessionId);
        return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
          success: false,
          message: 'Failed to send OTP. Please try again.',
        });
      }

      logger.info(`Dashboard access OTP sent to ${phoneNumber}`, { sessionId, userId, messageId: smsResult.messageId });

      res.status(StatusCodes.OK).json({
        success: true,
        message: 'OTP sent for dashboard access',
        sessionId,
        expiresIn: 300, // 5 minutes in seconds
      });

    } catch (error) {
      logger.error('Dashboard access OTP error:', error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: 'Internal server error',
      });
    }
  }
];

/**
 * Verify OTP and complete the intended action
 */
export const verifyOTP = [
  body('sessionId')
    .notEmpty()
    .withMessage('Session ID is required'),
  body('otp')
    .isLength({ min: 6, max: 6 })
    .isNumeric()
    .withMessage('Please provide a valid 6-digit OTP'),

  validateOTPRequest,

  async (req: Request, res: Response) => {
    try {
      // housekeeping
      await otpSessionManager.cleanExpiredSessions();

      const { sessionId, otp } = req.body;

      // Debug: incoming request
      logger.info('OTP verify requested', { sessionId, otpPreview: typeof otp === 'string' ? otp.replace(/.(?=.$)/g, '*') : otp });
      console.log('\n🔎 OTP Verify Request:', { sessionId, otp });

      // Get OTP session
      const session = await otpSessionManager.getSession(sessionId);
      console.log('🔎 Fetched session from store:', session ? { id: sessionId, type: session.type, attempts: session.attempts, expiresAt: session.expiresAt } : null);
      if (!session) {
        return res.status(StatusCodes.BAD_REQUEST).json({
          success: false,
          message: 'Invalid or expired OTP session',
        });
      }

      // Check if session is expired
      if (session.expiresAt < new Date()) {
        await otpSessionManager.deleteSession(sessionId);
        return res.status(StatusCodes.BAD_REQUEST).json({
          success: false,
          message: 'OTP has expired. Please request a new one.',
        });
      }

      // Check attempts
      if (session.attempts >= session.maxAttempts) {
        await otpSessionManager.deleteSession(sessionId);
        return res.status(StatusCodes.BAD_REQUEST).json({
          success: false,
          message: 'Maximum attempts exceeded. Please request a new OTP.',
        });
      }

  // Increment attempts
  console.log(`🔢 Incrementing attempts (current: ${session.attempts}) for session ${sessionId}`);
  await otpSessionManager.updateSession(sessionId, { attempts: session.attempts + 1 });

      // Verify OTP
      console.log('🔐 Comparing OTPs - session OTP vs provided OTP');
      if (session.otp !== otp) {
        const updatedSession = await otpSessionManager.getSession(sessionId);
        if (updatedSession && updatedSession.attempts >= updatedSession.maxAttempts) {
          await otpSessionManager.deleteSession(sessionId);
          return res.status(StatusCodes.BAD_REQUEST).json({
            success: false,
            message: 'Invalid OTP. Maximum attempts exceeded.',
          });
        }
        console.log('❌ OTP did not match');
        return res.status(StatusCodes.BAD_REQUEST).json({
          success: false,
          message: `Invalid OTP. ${session.maxAttempts - (session.attempts + 1)} attempts remaining.`,
        });
      }

      // OTP is correct, mark as verified
      console.log('✅ OTP matched - marking session verified');
      await otpSessionManager.updateSession(sessionId, { verified: true });

      // Handle different OTP types
      let result: any = {};

      if (session.type === 'register') {
        // Complete registration
        const newUser = new User(session.userData);
        await newUser.save();
        
        logger.info('User registered successfully', { userId: newUser._id, email: newUser.email });
        
        result = {
          success: true,
          message: 'Registration completed successfully',
          user: {
            id: newUser._id,
            email: newUser.email,
            profile: newUser.profile,
          },
          requiresDashboardOTP: true, // Always require dashboard OTP for new users
        };

      } else if (session.type === 'login') {
        // Complete login
        const user = await User.findById(session.userData.userId);
        if (!user) {
          await otpSessionManager.deleteSession(sessionId);
          return res.status(StatusCodes.NOT_FOUND).json({
            success: false,
            message: 'User not found',
          });
        }

        logger.info('User logged in successfully', { userId: user._id, email: user.email });

        result = {
          success: true,
          message: 'Login successful',
          user: {
            id: user._id,
            email: user.email,
            profile: user.profile,
          },
          requiresDashboardOTP: true, // Always require dashboard OTP
        };

      } else if (session.type === 'dashboard_access') {
        // Grant dashboard access
        const user = await User.findById(session.userData.userId);
        if (!user) {
          await otpSessionManager.deleteSession(sessionId);
          return res.status(StatusCodes.NOT_FOUND).json({
            success: false,
            message: 'User not found',
          });
        }

          // Generate JWT token for dashboard access
          const { authService } = await import('../services');
          // authService exposes generateAccessToken / generateTokenPair. Use generateAccessToken for single token.
          let token: string;
          if (typeof authService.generateAccessToken === 'function') {
            token = authService.generateAccessToken(user._id, user.email);
          } else {
            // Use token pair and take accessToken as a fallback
            const pair = authService.generateTokenPair(user._id, user.email);
            token = pair.accessToken;
          }

        logger.info('Dashboard access granted', { userId: user._id, email: user.email });

        result = {
          success: true,
          message: 'Dashboard access granted',
          token,
          user: {
            id: user._id,
            email: user.email,
            profile: user.profile,
          },
          dashboardAccess: true,
        };
      }

  // Clean up session
  console.log('🧹 Cleaning up session and preparing response');
  await otpSessionManager.deleteSession(sessionId);

      res.status(StatusCodes.OK).json(result);

    } catch (error) {
      // Log full stack for debugging
      const err = error as any;
      logger.error('OTP verification error:', { error: err?.message || err, stack: err?.stack });
      console.error('OTP verification caught error:', error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: 'Internal server error',
      });
    }
  }
];

/**
 * Resend OTP
 */
export const resendOTP = [
  body('sessionId')
    .notEmpty()
    .withMessage('Session ID is required'),

  validateOTPRequest,

  async (req: Request, res: Response) => {
    try {
      await otpSessionManager.cleanExpiredSessions();
      
      const { sessionId } = req.body;

      // Get OTP session
      const session = await otpSessionManager.getSession(sessionId);
      if (!session) {
        return res.status(StatusCodes.BAD_REQUEST).json({
          success: false,
          message: 'Invalid OTP session',
        });
      }

      // Generate new OTP
      const newOtp = generateOTP();
      const newExpiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

      // Update session
      await otpSessionManager.updateSession(sessionId, {
        otp: newOtp,
        expiresAt: newExpiresAt,
        attempts: 0, // Reset attempts
      });

      // Send new OTP via SMS
      const smsResult = await smsService.sendOTP(session.phoneNumber, newOtp);
      
      if (!smsResult.success) {
        return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
          success: false,
          message: 'Failed to resend OTP. Please try again.',
        });
      }

      logger.info(`OTP resent to ${session.phoneNumber}`, { sessionId, type: session.type, messageId: smsResult.messageId });

      res.status(StatusCodes.OK).json({
        success: true,
        message: 'OTP resent successfully',
        expiresIn: 300, // 5 minutes in seconds
      });

    } catch (error) {
      logger.error('Resend OTP error:', error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: 'Internal server error',
      });
    }
  }
];

/**
 * Get OTP session status
 */
export const getOTPSessionStatus = [
  body('sessionId')
    .notEmpty()
    .withMessage('Session ID is required'),

  validateOTPRequest,

  async (req: Request, res: Response) => {
    try {
      await otpSessionManager.cleanExpiredSessions();
      
      const { sessionId } = req.body;

      // Get OTP session
      const session = await otpSessionManager.getSession(sessionId);
      if (!session) {
        return res.status(StatusCodes.BAD_REQUEST).json({
          success: false,
          message: 'Invalid OTP session',
        });
      }

      const now = new Date();
      const timeRemaining = Math.max(0, Math.floor((session.expiresAt.getTime() - now.getTime()) / 1000));

      res.status(StatusCodes.OK).json({
        success: true,
        session: {
          type: session.type,
          phoneNumber: session.phoneNumber.replace(/(\+\d{1,3})\d{4,}(\d{4})/, '$1***$2'), // Mask phone number
          attemptsRemaining: session.maxAttempts - session.attempts,
          timeRemaining,
          expired: session.expiresAt < now,
          verified: session.verified,
        },
      });

    } catch (error) {
      logger.error('Get OTP session status error:', error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: 'Internal server error',
      });
    }
  }
];