import mongoose from 'mongoose';
// COMMENTED OUT: MongoMemoryServer - now using local MongoDB
// import { MongoMemoryServer } from 'mongodb-memory-server';
import { config } from '../config/environment';

class DatabaseService {
  private connectionString: string;
  private options: mongoose.ConnectOptions;
  // COMMENTED OUT: MongoMemoryServer instance - now using local MongoDB
  // private mongoServer?: MongoMemoryServer;

  constructor() {
    this.connectionString = config.mongodb.uri;
    this.options = {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
      bufferCommands: false,
    };
  }

  async connect(): Promise<void> {
    try {
      let mongoUrl = this.connectionString;
      
      // COMMENTED OUT: Use in-memory MongoDB for development
      // Now using local MongoDB directly
      /* 
      if (mongoUrl.includes('memory://') || mongoUrl.includes('localhost') || mongoUrl.includes('127.0.0.1')) {
        // Force in-memory server for development
        if (mongoUrl.includes('memory://') || mongoUrl.includes('localhost')) {
          console.log('Starting in-memory MongoDB server for development...');
          
          this.mongoServer = await MongoMemoryServer.create({
            instance: {
              port: 27018,
              dbName: 'dating-app-dev'
            }
          });
          mongoUrl = this.mongoServer.getUri();
          console.log(`In-memory MongoDB started at: ${mongoUrl}`);
          
          await mongoose.connect(mongoUrl, this.options);
          console.log('Successfully connected to in-memory MongoDB');
          return;
        }
        
        try {
          await mongoose.connect(mongoUrl, this.options);
          console.log('Successfully connected to local MongoDB');
        } catch (localError) {
          console.log('Local MongoDB not available, starting in-memory server...');
          
          this.mongoServer = await MongoMemoryServer.create({
            instance: {
              port: 27018,
              dbName: 'dating-app-dev'
            }
          });
          mongoUrl = this.mongoServer.getUri();
          console.log(`In-memory MongoDB started at: ${mongoUrl}`);
          
          await mongoose.connect(mongoUrl, this.options);
          console.log('Successfully connected to in-memory MongoDB');
        }
      } else {
        await mongoose.connect(mongoUrl, this.options);
        console.log('Successfully connected to MongoDB');
      }
      */
      
  // Direct connection to MongoDB (Atlas or local)
  console.log(`Connecting to MongoDB at: ${mongoUrl}`);
      await mongoose.connect(mongoUrl, this.options);
      // Log the actual database name used by the connection to help debugging
      try {
        const dbName = mongoose.connection.db?.databaseName;
        console.log(`Successfully connected to MongoDB (database: ${dbName})`);
        // Warn if the connection string did not specify a database name
        if (!/\/[^/?]+/.test(mongoUrl)) {
          console.warn('MongoDB connection string does not include a database name — collections may be created in the default database (often "test"). Consider adding the database name to the URI.');
        }
      } catch (err) {
        console.log('Successfully connected to MongoDB');
      }

      // Set up connection event listeners
      mongoose.connection.on('error', (error) => {
        console.error('MongoDB connection error:', error);
      });

      mongoose.connection.on('disconnected', () => {
        console.warn('MongoDB disconnected');
      });

      mongoose.connection.on('reconnected', () => {
        console.log('MongoDB reconnected');
      });

    } catch (error) {
      console.error('Failed to connect to MongoDB:', error);
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    try {
      await mongoose.disconnect();
      
      // COMMENTED OUT: MongoMemoryServer cleanup - now using local MongoDB
      /*
      if (this.mongoServer) {
        await this.mongoServer.stop();
        console.log('Stopped in-memory MongoDB server');
      }
      */
      
  console.log('Disconnected from MongoDB');
    } catch (error) {
      console.error('Error disconnecting from MongoDB:', error);
      throw error;
    }
  }

  isConnected(): boolean {
    return mongoose.connection.readyState === 1;
  }

  async ping(): Promise<boolean> {
    try {
      if (mongoose.connection.db) {
        await mongoose.connection.db.admin().ping();
      }
      return true;
    } catch (error) {
      console.error('MongoDB ping failed:', error);
      return false;
    }
  }

  getConnectionState(): string {
    const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
    return states[mongoose.connection.readyState] || 'unknown';
  }
}

export const databaseService = new DatabaseService();