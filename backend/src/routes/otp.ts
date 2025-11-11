import { Router } from 'express';
import { 
  sendRegistrationOTP, 
  sendLoginOTP, 
  sendDashboardAccessOTP, 
  verifyOTP, 
  resendOTP,
  getOTPSessionStatus
} from '../controllers/otpController';
import { validateContentType } from '../middleware/security';

const router = Router();

// Apply content type validation
router.use(validateContentType(['application/json']));

// OTP routes
router.post('/send-registration-otp', sendRegistrationOTP);
router.post('/send-login-otp', sendLoginOTP);
router.post('/send-dashboard-access-otp', sendDashboardAccessOTP);
router.post('/verify-otp', verifyOTP);
router.post('/resend-otp', resendOTP);
router.post('/otp-session-status', getOTPSessionStatus);

export default router;