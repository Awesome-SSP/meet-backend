import { Router, Request, Response, NextFunction } from 'express';
import { body, validationResult } from 'express-validator';
import { StatusCodes } from 'http-status-codes';
import bcrypt from 'bcryptjs';
import { User, IUser } from '../models';
import { authService, logger } from '../services';

const router = Router();

// Validation middleware
const validateRequest = (req: Request, res: Response, next: NextFunction) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(StatusCodes.BAD_REQUEST).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array(),
    });
  }
  next();
};

// Registration validation
const registerValidation = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('username')
    .trim()
    .isLength({ min: 3, max: 30 })
    .matches(/^[a-zA-Z0-9_]+$/)
    .withMessage('Username must be 3-30 characters and contain only letters, numbers, and underscores'),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long'),
  body('firstName')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('First name must be between 2 and 50 characters'),
  body('lastName')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Last name must be between 2 and 50 characters'),
  body('dateOfBirth')
    .isISO8601()
    .custom((value) => {
      const age = new Date().getFullYear() - new Date(value).getFullYear();
      if (age < 18) {
        throw new Error('Must be at least 18 years old');
      }
      return true;
    }),
  body('gender')
    .isIn(['male', 'female', 'non-binary', 'other'])
    .withMessage('Invalid gender selection'),
];

// Login validation
const loginValidation = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
];

/**
 * @route   POST /api/auth/register
 * @desc    Register a new user
 * @access  Public
 */
router.post('/register', registerValidation, validateRequest, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, username, password, firstName, lastName, dateOfBirth, gender } = req.body;

    // Check if user already exists
    const existingUser = await User.findOne({ 
      $or: [{ email }, { username: username.toLowerCase() }]
    });
    if (existingUser) {
      const field = existingUser.email === email ? 'email' : 'username';
      return res.status(StatusCodes.CONFLICT).json({
        success: false,
        message: `User with this ${field} already exists`,
      });
    }

    // Create new user
    const user = new User({
      email,
      username: username.toLowerCase(),
      password,
      profile: {
        firstName,
        lastName,
        dateOfBirth: new Date(dateOfBirth),
        gender,
        interests: [],
        photos: [],
        preferences: {
          ageRange: { min: 18, max: 50 },
          maxDistance: 50,
          genderPreference: [],
        },
      },
    });

    await user.save();

    // Generate tokens
    const tokens = authService.generateTokenPair(user._id, user.email);

    logger.info(`New user registered: ${user.email}`);

    const responseData = {
      success: true,
      message: 'User registered successfully',
      data: {
        user: {
          id: user._id,
          email: user.email,
          profile: user.profile,
          verification: user.verification,
        },
        tokens: {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          expiresAt: Math.floor(Date.now() / 1000) + (7 * 24 * 60 * 60), // 7 days from now
        },
      },
    };

    console.log('Registration response structure:', JSON.stringify(responseData, null, 2));

    res.status(StatusCodes.CREATED).json(responseData);
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/auth/login
 * @desc    Login user
 * @access  Public
 */
router.post('/login', loginValidation, validateRequest, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body;

    // Find user by email
    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return res.status(StatusCodes.UNAUTHORIZED).json({
        success: false,
        message: 'Invalid credentials',
      });
    }

    // Check password
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(StatusCodes.UNAUTHORIZED).json({
        success: false,
        message: 'Invalid credentials',
      });
    }

    // Update last seen and online status
    user.lastSeen = new Date();
    user.isOnline = true;
    await user.save();

    // Generate tokens
    const tokens = authService.generateTokenPair(user._id, user.email);

    logger.info(`User logged in: ${user.email}`);

    const responseData = {
      success: true,
      message: 'Login successful',
      data: {
        user: {
          id: user._id,
          email: user.email,
          profile: user.profile,
          verification: user.verification,
          settings: user.settings,
        },
        tokens: {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          expiresAt: Math.floor(Date.now() / 1000) + (7 * 24 * 60 * 60), // 7 days from now
        },
      },
    };

    console.log('Login response structure:', JSON.stringify(responseData, null, 2));

    res.status(StatusCodes.OK).json(responseData);
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/auth/refresh
 * @desc    Refresh access token
 * @access  Public
 */
router.post('/refresh', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        success: false,
        message: 'Refresh token is required',
      });
    }

    // Verify refresh token
    const decoded = authService.verifyRefreshToken(refreshToken);

    // Find user
    const user = await User.findById(decoded.userId);
    if (!user) {
      return res.status(StatusCodes.UNAUTHORIZED).json({
        success: false,
        message: 'Invalid refresh token',
      });
    }

    // Generate new tokens
    const tokens = authService.generateTokenPair(user._id, user.email);

    res.status(StatusCodes.OK).json({
      success: true,
      message: 'Token refreshed successfully',
      data: tokens,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('token')) {
      return res.status(StatusCodes.UNAUTHORIZED).json({
        success: false,
        message: 'Invalid refresh token',
      });
    }
    next(error);
  }
});

/**
 * @route   POST /api/auth/logout
 * @desc    Logout user
 * @access  Private
 */
router.post('/logout', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).userId; // Set by auth middleware

    if (userId) {
      // Update user's online status
      await User.findByIdAndUpdate(userId, {
        isOnline: false,
        lastSeen: new Date(),
      });

      logger.info(`User logged out: ${userId}`);
    }

    res.status(StatusCodes.OK).json({
      success: true,
      message: 'Logout successful',
    });
  } catch (error) {
    next(error);
  }
});

// NOTE: OTP routes have been moved to /api/otp/ endpoints
// See: backend/src/routes/otp.ts for OTP functionality
// This provides better separation of concerns and dedicated rate limiting

// TEMPORARY: Backward compatibility for mobile app
// Forward old auth OTP endpoints to new OTP handlers
import {
  sendRegistrationOTP,
  sendLoginOTP,
  sendDashboardAccessOTP,
  verifyOTP,
  resendOTP,
  getOTPSessionStatus
} from '../controllers/otpController';

router.post('/send-registration-otp', sendRegistrationOTP);
router.post('/send-login-otp', sendLoginOTP);
router.post('/send-dashboard-access-otp', sendDashboardAccessOTP);
router.post('/verify-otp', verifyOTP);
router.post('/resend-otp', resendOTP);
router.post('/otp-session-status', getOTPSessionStatus);

/**
 * @route   POST /api/auth/firebase-login
 * @desc    Exchange Firebase ID token for backend session tokens (verify or create user)
 * @access  Public
 */
router.post('/firebase-login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { idToken } = req.body;
    if (!idToken) {
      return res.status(StatusCodes.BAD_REQUEST).json({ success: false, message: 'idToken is required' });
    }

    // Lazy init firebase admin
    const { default: initFirebaseAdmin } = await import('../services/firebaseAdmin');
    const admin = initFirebaseAdmin || (await import('firebase-admin')).default;

    if (!admin || !admin.auth) {
      console.error('Firebase Admin not initialized or available');
      return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({ success: false, message: 'Server misconfiguration' });
    }

    // Verify the ID token
    const decoded = await admin.auth().verifyIdToken(idToken);
    const phoneNumber = decoded.phone_number || decoded.phone || null;
    const email = decoded.email || null;

    if (!phoneNumber && !email) {
      return res.status(StatusCodes.BAD_REQUEST).json({ success: false, message: 'No phone or email in Firebase token' });
    }

    // Try to find existing user by phone or email
    let user = null;
    if (phoneNumber) user = await User.findOne({ 'profile.phoneNumber': phoneNumber });
    if (!user && email) user = await User.findOne({ email });

    if (!user) {
      // Create minimal user
      const newUser = new User({
        email: email || `${decoded.uid}@firebase.local`,
        password: '',
        profile: {
          firstName: '',
          lastName: '',
          phoneNumber: phoneNumber || undefined,
          interests: [],
          photos: [],
          preferences: { ageRange: { min: 18, max: 50 }, maxDistance: 50, genderPreference: [] }
        },
        verification: { email: !!email, phone: !!phoneNumber }
      });
      await newUser.save();
      user = newUser;
    }

    // Generate server tokens using authService
    const tokens = authService.generateTokenPair(user._id, user.email);

    const responseData = {
      success: true,
      message: 'Firebase login successful',
      data: {
        user: {
          id: user._id,
          email: user.email,
          profile: user.profile,
        },
        tokens: {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          expiresAt: Math.floor(Date.now() / 1000) + (7 * 24 * 60 * 60),
        }
      }
    };

    // Persist tokens server-side if needed (authService may already do this)

    res.status(StatusCodes.OK).json(responseData);
  } catch (error) {
    console.error('Firebase login error:', error);
    next(error);
  }
});

export default router;