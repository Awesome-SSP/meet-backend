// SMS Service for OTP verification
// In production, integrate with services like Twilio, AWS SNS, or similar

interface SMSResponse {
  success: boolean;
  messageId?: string;
  error?: string;
}

export class SMSService {
  private static instance: SMSService;

  public static getInstance(): SMSService {
    if (!SMSService.instance) {
      SMSService.instance = new SMSService();
    }
    return SMSService.instance;
  }

  async sendOTP(phoneNumber: string, otp: string): Promise<SMSResponse> {
    console.log('\n🔥 SMS SERVICE CALLED!');
    console.log('📱 Phone:', phoneNumber);
    console.log('🔐 OTP:', otp);
    console.log('🌍 Environment:', process.env.NODE_ENV);
    console.log('📡 SMS Provider:', process.env.SMS_PROVIDER);
    
    try {
      // In development/demo mode, just log the OTP
      if (process.env.NODE_ENV === 'development' || !process.env.SMS_PROVIDER) {
        console.log(`\n🎯 =======================================`);
        console.log(`🎯 🎯 🎯 DEVELOPMENT MODE OTP 🎯 🎯 🎯`);
        console.log(`🎯 📱 SMS OTP for ${phoneNumber}: ${otp}`);
        console.log(`🎯 📱 Copy this OTP to verify: ${otp}`);
        console.log(`🎯 🔐 =======================================`);
        console.log(`🎯 ⭐ COPY THIS OTP: ${otp} ⭐`);
        console.log(`🎯 =======================================\n`);
        
        // Also use logger for better visibility
        console.log(`[SMS SERVICE] 📱 OTP sent to ${phoneNumber}: ${otp}`);
        console.log(`[DEBUG] 🔐 YOUR OTP CODE IS: ${otp}`);
        
        return {
          success: true,
          messageId: `dev-${Date.now()}`
        };
      }

      // Production SMS integration
      if (process.env.SMS_PROVIDER === 'twilio') {
        return await this.sendTwilioSMS(phoneNumber, otp);
      } else if (process.env.SMS_PROVIDER === 'aws') {
        return await this.sendAWSSMS(phoneNumber, otp);
      }

      // Fallback to mock for demo
      console.log(`📱 Demo SMS OTP for ${phoneNumber}: ${otp}`);
      return {
        success: true,
        messageId: `demo-${Date.now()}`
      };

    } catch (error) {
      console.error('SMS send error:', error);
      return {
        success: false,
        error: 'Failed to send SMS'
      };
    }
  }

  private async sendTwilioSMS(phoneNumber: string, otp: string): Promise<SMSResponse> {
    try {
      console.log('\n🔥 SENDING REAL SMS VIA TWILIO...');
      console.log(`📱 To: ${phoneNumber}`);
      console.log(`🔐 OTP: ${otp}`);
      
      // Uncomment and configure when using Twilio
      const twilio = require('twilio');
      const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);

      const message = await client.messages.create({
        body: `Your ShallMeet verification code is: ${otp}. This code will expire in 5 minutes.`,
        from: process.env.TWILIO_PHONE_NUMBER,
        to: phoneNumber
      });

      console.log('✅ SMS SENT SUCCESSFULLY!');
      console.log(`📧 Message SID: ${message.sid}`);
      console.log(`📱 Status: ${message.status}`);

      return {
        success: true,
        messageId: message.sid
      };

    } catch (error) {
      console.error('❌ TWILIO SMS ERROR:', error);
      
      // Fallback to console log for debugging
      console.log(`\n🚨 FALLBACK: Twilio failed, showing OTP for debugging:`);
      console.log(`📱 Phone: ${phoneNumber}`);
      console.log(`🔐 OTP: ${otp}`);
      console.log('🚨 =======================================\n');
      
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return {
        success: false,
        error: `Twilio SMS failed: ${errorMessage}`
      };
    }
  }

  private async sendAWSSMS(phoneNumber: string, otp: string): Promise<SMSResponse> {
    try {
      // Uncomment and configure when using AWS SNS
      /*
      const AWS = require('aws-sdk');
      const sns = new AWS.SNS({
        region: process.env.AWS_REGION,
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
      });

      const params = {
        PhoneNumber: phoneNumber,
        Message: `Your ShallMeet verification code is: ${otp}. This code will expire in 5 minutes.`
      };

      const result = await sns.publish(params).promise();
      
      return {
        success: true,
        messageId: result.MessageId
      };
      */

      console.log(`📱 AWS SMS (Mock) for ${phoneNumber}: ${otp}`);
      return {
        success: true,
        messageId: `aws-mock-${Date.now()}`
      };
    } catch (error) {
      return {
        success: false,
        error: 'AWS SMS failed'
      };
    }
  }

  generateOTP(length: number = 6): string {
    const digits = '0123456789';
    let otp = '';
    
    for (let i = 0; i < length; i++) {
      otp += digits[Math.floor(Math.random() * digits.length)];
    }
    
    return otp;
  }

  isValidPhoneNumber(phoneNumber: string): boolean {
    // Basic phone number validation (improve as needed)
    const phoneRegex = /^\+?[1-9]\d{1,14}$/;
    return phoneRegex.test(phoneNumber.replace(/[\s\-\(\)]/g, ''));
  }

  formatPhoneNumber(phoneNumber: string): string {
    // Remove all non-digit characters except +
    let formatted = phoneNumber.replace(/[^\d\+]/g, '');
    
    // Add + if not present and doesn't start with +
    if (!formatted.startsWith('+')) {
      formatted = '+' + formatted;
    }
    
    return formatted;
  }
}

// Simple in-memory OTP store (identifier -> { code, expiresAt, sessionId })
const otpStore = new Map<string, { code: string; expiresAt: number; sessionId: string }>();

export async function sendOTP(identifier: string): Promise<{ success: boolean; sessionId?: string }> {
  const service = SMSService.getInstance();
  const code = service.generateOTP(6);
  const sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2,8)}`;
  otpStore.set(identifier, { code, sessionId, expiresAt: Date.now() + 5 * 60 * 1000 });
  await service.sendOTP(identifier, code); // logs in dev
  return { success: true, sessionId };
}

export async function verifyOTP(identifier: string, code: string, sessionId: string): Promise<boolean> {
  const entry = otpStore.get(identifier);
  if (!entry) return false;
  if (entry.sessionId !== sessionId) return false;
  if (Date.now() > entry.expiresAt) {
    otpStore.delete(identifier);
    return false;
  }
  const ok = entry.code === code;
  if (ok) otpStore.delete(identifier); // One-time use
  return ok;
}

export default SMSService.getInstance();