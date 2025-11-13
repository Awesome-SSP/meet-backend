import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

interface Config {
  env: string;
  port: number;
  mongodb: {
    uri: string;
  };
  jwt: {
    secret: string;
    expiresIn: string;
    refreshSecret: string;
    refreshExpiresIn: string;
  };
  twilio: {
    accountSid: string;
    authToken: string;
    apiKeySid: string;
    apiKeySecret: string;
  };
  redis: {
    url: string;
  };
  cloudinary: {
    cloudName: string;
    apiKey: string;
    apiSecret: string;
  };
  email: {
    service: string;
    user: string;
    password: string;
    from: string;
  };
  ngrok: {
    authToken?: string;
    subdomain?: string;
  };
  cors: {
    origin: string[] | boolean;
    credentials?: boolean;
  };
  rateLimit: {
    windowMs: number;
    maxRequests: number;
  };
  
  // Socket.IO Configuration
  socket: {
    pingTimeout: number;
    pingInterval: number;
    upgradeTimeout: number;
    maxHttpBufferSize: number;
    allowEIO3: boolean;
  };
  
  // Socket Rate Limiting Configuration
  socketRateLimit: {
    connection: { count: number; window: number };
    message: { count: number; window: number };
    typing: { count: number; window: number };
    call: { count: number; window: number };
    general: { count: number; window: number };
  };
}

export const config: Config = {
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  
  mongodb: {
    uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/shallmeet',
  },
  
  jwt: {
    secret: process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-this-in-production',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'your-super-secret-refresh-key-change-this-in-production',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  },
  
  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID || '',
    authToken: process.env.TWILIO_AUTH_TOKEN || '',
    apiKeySid: process.env.TWILIO_API_KEY_SID || '',
    apiKeySecret: process.env.TWILIO_API_KEY_SECRET || '',
  },
  
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },
  
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
  
  email: {
    service: process.env.EMAIL_SERVICE || 'gmail',
    user: process.env.EMAIL_USER || '',
    password: process.env.EMAIL_PASSWORD || '',
    from: process.env.EMAIL_FROM || 'noreply@shallmeet.com',
  },
  
  ngrok: {
    authToken: process.env.NGROK_AUTH_TOKEN,
    subdomain: process.env.NGROK_SUBDOMAIN,
  },
  
  cors: {
    // Allow all origins when CORS_ALLOW_ALL=true (useful for global access).
    // Note: when allowing credentials, '*' cannot be used; using `true` will
    // reflect the request origin (works with `cors` middleware in Express).
    origin:
      process.env.CORS_ALLOW_ALL === 'true'
        ? true
        : process.env.CORS_ORIGIN?.split(',') || [
            'http://localhost:3000',
            'exp://localhost:19000',
            'exp://192.168.1.10:19000', // Common local network
            'exp://192.168.1.9:19000', // Client IP from logs
            'exp://10.0.2.2:19000', // Android emulator
            'http://localhost:8081', // Metro bundler
            'http://192.168.1.10:8081',
            'http://192.168.1.9:8081', // Client IP from logs
            'http://10.0.2.10:8081',
            'http://localhost:8080', // Metro bundler
            'http://192.168.1.10:8080',
            'http://192.168.1.4:8080', // Client IP from logs
            'http://192.168.1.10:3000', // Your API endpoint
            'http://192.168.1.9:3000', // Client IP from logs
          ],
    // If you need to allow credentials (cookies/auth headers) across origins,
    // set CORS_ALLOW_CREDENTIALS=true in the environment. Default is false.
    credentials: process.env.CORS_ALLOW_CREDENTIALS === 'true' || false,
  },
  
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10), // 15 minutes
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
  },
  
  // Socket.IO Configuration
  socket: {
    pingTimeout: parseInt(process.env.SOCKET_PING_TIMEOUT || '60000', 10), // 60 seconds
    pingInterval: parseInt(process.env.SOCKET_PING_INTERVAL || '25000', 10), // 25 seconds
    upgradeTimeout: parseInt(process.env.SOCKET_UPGRADE_TIMEOUT || '10000', 10), // 10 seconds
    maxHttpBufferSize: parseInt(process.env.SOCKET_MAX_BUFFER_SIZE || '1000000', 10), // 1MB
    allowEIO3: process.env.SOCKET_ALLOW_EIO3 === 'true', // false by default
  },
  
  // Socket Rate Limiting Configuration
  socketRateLimit: {
    connection: { 
      count: parseInt(process.env.SOCKET_CONNECTION_RATE_LIMIT || '20', 10), 
      window: parseInt(process.env.SOCKET_CONNECTION_WINDOW || '60000', 10) // 1 minute
    },
    message: { 
      count: parseInt(process.env.SOCKET_MESSAGE_RATE_LIMIT || '50', 10), 
      window: parseInt(process.env.SOCKET_MESSAGE_WINDOW || '60000', 10) // 1 minute
    },
    typing: { 
      count: parseInt(process.env.SOCKET_TYPING_RATE_LIMIT || '10', 10), 
      window: parseInt(process.env.SOCKET_TYPING_WINDOW || '10000', 10) // 10 seconds
    },
    call: { 
      count: parseInt(process.env.SOCKET_CALL_RATE_LIMIT || '5', 10), 
      window: parseInt(process.env.SOCKET_CALL_WINDOW || '60000', 10) // 1 minute
    },
    general: { 
      count: parseInt(process.env.SOCKET_GENERAL_RATE_LIMIT || '30', 10), 
      window: parseInt(process.env.SOCKET_GENERAL_WINDOW || '60000', 10) // 1 minute
    },
  },
};

// Validate required environment variables in production
if (config.env === 'production') {
  const requiredVars = [
    'JWT_SECRET',
    'JWT_REFRESH_SECRET',
    'MONGODB_URI',
    'TWILIO_ACCOUNT_SID',
    'TWILIO_AUTH_TOKEN',
  ];
  
  const missingVars = requiredVars.filter(varName => !process.env[varName]);
  
  if (missingVars.length > 0) {
    throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
  }
}