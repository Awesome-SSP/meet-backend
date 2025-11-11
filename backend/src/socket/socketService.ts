import { Server as HTTPServer } from 'http';
import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { config } from '../config/environment';
import { User } from '../models';
import logger from '../services/logger';

// Extended socket interface with authentication
interface AuthenticatedSocket extends Socket {
  userId?: string;
  userData?: any;
  isAuthenticated: boolean;
  rateLimitData?: Map<string, { count: number; resetTime: number }>;
  lastActivity?: number;
  heartbeatTimer?: NodeJS.Timeout;
}

// Error interface for consistent error handling
interface SocketError {
  code: string;
  message: string;
  type: 'AUTH_ERROR' | 'RATE_LIMIT_ERROR' | 'VALIDATION_ERROR' | 'SERVER_ERROR';
}

// Production-level Socket.IO service
class SocketService {
  private io: Server;
  private connectedUsers = new Map<string, string>(); // userId -> socketId
  private connectionsByIP = new Map<string, number>(); // IP -> count
  private ipConnections = new Map<string, { count: number; resetTime: number }>();
  private heartbeatInterval: NodeJS.Timeout | null = null;

  constructor(server: HTTPServer) {
    this.io = new Server(server, {
      cors: {
        origin: config.cors.origin,
        methods: ['GET', 'POST'],
        allowedHeaders: ['authorization'],
        credentials: true
      },
      pingTimeout: config.socket.pingTimeout,
      pingInterval: config.socket.pingInterval,
      upgradeTimeout: config.socket.upgradeTimeout,
      maxHttpBufferSize: config.socket.maxHttpBufferSize,
      allowEIO3: config.socket.allowEIO3
    });

    this.setupMiddleware();
    this.setupEventHandlers();
    this.startHeartbeat();
    this.startRateLimitCleanup();

    logger.info('Socket.IO server initialized with production configuration');
  }

  private setupMiddleware(): void {
    // Authentication middleware
    this.io.use(async (socket: Socket, next) => {
      try {
        const authSocket = socket as AuthenticatedSocket;
        const token = socket.handshake.auth?.token || 
                     socket.handshake.headers.authorization?.replace('Bearer ', '');
        
        if (!token) {
          authSocket.isAuthenticated = false;
          logger.debug(`Anonymous connection from ${this.getClientIP(authSocket)}`);
          return next();
        }

        const decoded = jwt.verify(token, config.jwt.secret) as { userId: string };
        const user = await User.findById(decoded.userId)
          .select('_id username email lastSeen');

        if (!user) {
          const error: SocketError = {
            code: 'AUTH_FAILED',
            message: 'User not found',
            type: 'AUTH_ERROR'
          };
          return next(new Error(JSON.stringify(error)));
        }

        authSocket.userId = user._id.toString();
        authSocket.userData = user;
        authSocket.isAuthenticated = true;
        authSocket.lastActivity = Date.now();
        authSocket.rateLimitData = new Map();

        logger.info(`User authenticated: ${user.username} (${user._id})`);
        next();

      } catch (error) {
        const socketError: SocketError = {
          code: 'AUTH_FAILED',
          message: 'Authentication failed',
          type: 'AUTH_ERROR'
        };
        next(new Error(JSON.stringify(socketError)));
      }
    });
  }

  private setupEventHandlers(): void {
    this.io.on('connection', (socket: Socket) => {
      this.handleConnection(socket as AuthenticatedSocket);
    });
  }

  private handleConnection(socket: AuthenticatedSocket): void {
    logger.info(`Socket connected: ${socket.id}, User: ${socket.userId || 'anonymous'}`);
    
    if (socket.isAuthenticated && socket.userId) {
      this.connectedUsers.set(socket.userId, socket.id);
      this.updateUserOnlineStatus(socket.userId, true);
    }

    // Event handlers
    socket.on('disconnect', (reason) => this.handleDisconnect(socket, reason));
    
    socket.emit('connected', {
      socketId: socket.id,
      authenticated: socket.isAuthenticated,
      timestamp: Date.now()
    });
  }

  private handleDisconnect(socket: AuthenticatedSocket, reason: string): void {
    if (socket.isAuthenticated && socket.userId) {
      this.connectedUsers.delete(socket.userId);
      this.updateUserOnlineStatus(socket.userId, false);
    }
    logger.info(`Socket disconnected: ${socket.id}, Reason: ${reason}`);
  }

  private async updateUserOnlineStatus(userId: string, isOnline: boolean): Promise<void> {
    try {
      await User.updateOne(
        { _id: userId },
        { isOnline, lastSeen: new Date() }
      );
    } catch (error) {
      logger.error(`Failed to update user online status for ${userId}:`, error);
    }
  }

  private getClientIP(socket: AuthenticatedSocket): string {
    return (socket.handshake.headers['x-forwarded-for'] as string) || 
           (socket.handshake.headers['x-real-ip'] as string) ||
           socket.handshake.address || 
           'unknown';
  }

  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      logger.debug(`Connected users: ${this.connectedUsers.size}`);
    }, 300000);
  }

  private startRateLimitCleanup(): void {
    setInterval(() => {
      const now = Date.now();
      for (const [ip, data] of this.ipConnections.entries()) {
        if (now > data.resetTime) {
          this.ipConnections.delete(ip);
        }
      }
    }, 60000);
  }

  public getServer(): Server {
    return this.io;
  }

  public getConnectedUsersCount(): number {
    return this.connectedUsers.size;
  }

  public shutdown(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }
    logger.info('Socket.IO service shutdown');
    this.io.close();
  }
}

export default SocketService;