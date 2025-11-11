import twilio from 'twilio';
import { config } from '../config/environment';
import logger from './logger';

interface AccessTokenOptions {
  identity: string;
  roomName?: string;
  allowedRoomActions?: string[];
}

interface RoomOptions {
  uniqueName: string;
  type?: 'go' | 'peer-to-peer' | 'group' | 'group-small';
  maxParticipants?: number;
  recordParticipantsOnConnect?: boolean;
}

interface SMSOptions {
  to: string;
  body: string;
  from?: string;
}

class TwilioService {
  private client?: twilio.Twilio;
  private accountSid: string;
  private authToken: string;
  private apiKeySid: string;
  private apiKeySecret: string;

  constructor() {
    this.accountSid = config.twilio.accountSid;
    this.authToken = config.twilio.authToken;
    this.apiKeySid = config.twilio.apiKeySid;
    this.apiKeySecret = config.twilio.apiKeySecret;

    if (!this.accountSid || !this.authToken) {
      if (config.env === 'production') {
        throw new Error('Twilio credentials are required in production');
      }
      logger.warn('Twilio credentials not found - video calling will not work');
      return;
    }

    // Validate account SID format to avoid Twilio library errors like:
    // "Error: accountSid must start with AC"
    const isLikelyValidSid = typeof this.accountSid === 'string' && this.accountSid.startsWith('AC');

    if (!isLikelyValidSid) {
      // In production, treat invalid SID as a fatal configuration error
      if (config.env === 'production') {
        throw new Error('Invalid Twilio Account SID provided in production');
      }

      logger.warn('Twilio account SID does not look valid - skipping Twilio client initialization');
      logger.debug(`Provided TWILIO_ACCOUNT_SID: ${this.accountSid}`);
      return;
    }

    // Initialize Twilio client
    this.client = twilio(this.accountSid, this.authToken);
  }

  private ensureClient(): twilio.Twilio {
    if (!this.client) {
      throw new Error('Twilio client not initialized - check your credentials');
    }
    return this.client;
  }

  /**
   * Generate access token for video chat
   */
  generateAccessToken(options: AccessTokenOptions): string {
    try {
      const { AccessToken } = twilio.jwt;
      const { VideoGrant } = AccessToken;

      // Create an access token which we will sign and return to the client
      const token = new AccessToken(
        this.accountSid,
        this.apiKeySid,
        this.apiKeySecret,
        { identity: options.identity }
      );

      // Create a Video Grant for this token
      const videoGrant = new VideoGrant({
        room: options.roomName,
      });

      // Add the grant to the token
      token.addGrant(videoGrant);

      return token.toJwt();
    } catch (error) {
      logger.error('Error generating Twilio access token:', error);
      throw new Error('Failed to generate access token');
    }
  }

  /**
   * Create a video room
   */
  async createRoom(options: RoomOptions): Promise<any> {
    try {
      const client = this.ensureClient();
      const room = await client.video.v1.rooms.create({
        uniqueName: options.uniqueName,
        type: options.type || 'peer-to-peer',
        maxParticipants: options.maxParticipants,
        recordParticipantsOnConnect: options.recordParticipantsOnConnect || false,
      });

      logger.info(`Created Twilio room: ${room.uniqueName} (${room.sid})`);
      return room;
    } catch (error) {
      logger.error('Error creating Twilio room:', error);
      throw new Error('Failed to create video room');
    }
  }

  /**
   * Get room information
   */
  async getRoom(roomSid: string): Promise<any> {
    try {
      const client = this.ensureClient();
      const room = await client.video.v1.rooms(roomSid).fetch();
      return room;
    } catch (error) {
      logger.error('Error fetching Twilio room:', error);
      throw new Error('Failed to fetch room information');
    }
  }

  /**
   * End a video room
   */
  async endRoom(roomSid: string): Promise<any> {
    try {
      const client = this.ensureClient();
      const room = await client.video.v1.rooms(roomSid).update({
        status: 'completed',
      });

      logger.info(`Ended Twilio room: ${roomSid}`);
      return room;
    } catch (error) {
      logger.error('Error ending Twilio room:', error);
      throw new Error('Failed to end video room');
    }
  }

  /**
   * Get participants in a room
   */
  async getRoomParticipants(roomSid: string): Promise<any[]> {
    try {
      const client = this.ensureClient();
      const participants = await client.video.v1.rooms(roomSid).participants.list();
      return participants;
    } catch (error) {
      logger.error('Error fetching room participants:', error);
      throw new Error('Failed to fetch room participants');
    }
  }

  /**
   * Send SMS
   */
  async sendSMS(options: SMSOptions): Promise<any> {
    try {
      const client = this.ensureClient();
      const message = await client.messages.create({
        body: options.body,
        from: options.from || '+1234567890', // Replace with your Twilio phone number
        to: options.to,
      });

      logger.info(`SMS sent to ${options.to}: ${message.sid}`);
      return message;
    } catch (error) {
      logger.error('Error sending SMS:', error);
      throw new Error('Failed to send SMS');
    }
  }

  /**
   * Send verification code via SMS
   */
  async sendVerificationCode(phoneNumber: string, code: string): Promise<any> {
    const message = `Your ShallMeet verification code is: ${code}. This code will expire in 10 minutes.`;
    return this.sendSMS({
      to: phoneNumber,
      body: message,
    });
  }

  /**
   * Generate unique room name
   */
  generateRoomName(matchId: string): string {
    const timestamp = Date.now();
    return `match-${matchId}-${timestamp}`;
  }

  /**
   * Validate phone number format
   */
  isValidPhoneNumber(phoneNumber: string): boolean {
    // Basic phone number validation (you might want to use a more robust library)
    const phoneRegex = /^\+[1-9]\d{1,14}$/;
    return phoneRegex.test(phoneNumber);
  }

  /**
   * Get room statistics
   */
  async getRoomStats(roomSid: string): Promise<any> {
    try {
      // Get room details
      const room = await this.getRoom(roomSid);
      
      // Get participants
      const participants = await this.getRoomParticipants(roomSid);

      return {
        room: {
          sid: room.sid,
          uniqueName: room.uniqueName,
          status: room.status,
          type: room.type,
          duration: room.duration,
          dateCreated: room.dateCreated,
          dateUpdated: room.dateUpdated,
        },
        participants: participants.map(p => ({
          identity: p.identity,
          status: p.status,
          startTime: p.startTime,
          endTime: p.endTime,
          duration: p.duration,
        })),
        participantCount: participants.length,
      };
    } catch (error) {
      logger.error('Error fetching room stats:', error);
      throw new Error('Failed to fetch room statistics');
    }
  }
}

export const twilioService = new TwilioService();