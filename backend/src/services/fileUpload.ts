import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import { config } from '../config/environment';
import logger from './logger';
import sharp from 'sharp';
import path from 'path';

// Configure Cloudinary
cloudinary.config({
  cloud_name: config.cloudinary.cloudName,
  api_key: config.cloudinary.apiKey,
  api_secret: config.cloudinary.apiSecret,
});

interface UploadResult {
  public_id: string;
  secure_url: string;
  width?: number;
  height?: number;
  format: string;
  resource_type: string;
  bytes: number;
}

interface ImageProcessingOptions {
  width?: number;
  height?: number;
  quality?: number;
  format?: 'jpeg' | 'png' | 'webp';
}

class FileUploadService {
  private storage: multer.StorageEngine;

  constructor() {
    // Configure multer for memory storage (we'll process and upload to Cloudinary)
    this.storage = multer.memoryStorage();
  }

  /**
   * Get multer upload middleware
   */
  getUploadMiddleware() {
    return multer({
      storage: this.storage,
      limits: {
        fileSize: 10 * 1024 * 1024, // 10MB limit
        files: 10, // Maximum 10 files
      },
      fileFilter: (req, file, cb) => {
        // Check file type
        const allowedTypes = /jpeg|jpg|png|gif|webp|mp4|mov|avi|mkv|mp3|wav|m4a/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);

        if (mimetype && extname) {
          return cb(null, true);
        } else {
          cb(new Error('Only images, videos, and audio files are allowed'));
        }
      },
    });
  }

  /**
   * Process and optimize image
   */
  async processImage(buffer: Buffer, options: ImageProcessingOptions = {}): Promise<Buffer> {
    try {
      const {
        width = 800,
        height = 600,
        quality = 80,
        format = 'jpeg',
      } = options;

      let processor = sharp(buffer);

      // Resize if dimensions provided
      if (width || height) {
        processor = processor.resize(width, height, {
          fit: 'inside',
          withoutEnlargement: true,
        });
      }

      // Convert to specified format and optimize
      switch (format) {
        case 'jpeg':
          processor = processor.jpeg({ quality, progressive: true });
          break;
        case 'png':
          processor = processor.png({ quality, progressive: true });
          break;
        case 'webp':
          processor = processor.webp({ quality });
          break;
      }

      return await processor.toBuffer();
    } catch (error) {
      logger.error('Error processing image:', error);
      throw new Error('Image processing failed');
    }
  }

  /**
   * Upload file to Cloudinary
   */
  async uploadToCloudinary(
    buffer: Buffer,
    folder: string,
    resourceType: 'image' | 'video' | 'raw' | 'auto' = 'auto',
    publicId?: string
  ): Promise<UploadResult> {
    try {
      return new Promise((resolve, reject) => {
        const uploadOptions: any = {
          folder,
          resource_type: resourceType,
          quality: 'auto:good',
          fetch_format: 'auto',
        };

        if (publicId) {
          uploadOptions.public_id = publicId;
        }

        if (resourceType === 'video') {
          uploadOptions.video_codec = 'auto';
          uploadOptions.quality = 'auto:good';
        }

        cloudinary.uploader.upload_stream(
          uploadOptions,
          (error, result) => {
            if (error) {
              logger.error('Cloudinary upload error:', error);
              reject(new Error('File upload failed'));
            } else if (result) {
              resolve(result as UploadResult);
            } else {
              reject(new Error('Upload result is undefined'));
            }
          }
        ).end(buffer);
      });
    } catch (error) {
      logger.error('Error uploading to Cloudinary:', error);
      throw new Error('File upload failed');
    }
  }

  /**
   * Upload profile photo
   */
  async uploadProfilePhoto(buffer: Buffer, userId: string, photoIndex: number = 0): Promise<UploadResult> {
    try {
      // Process image for profile photos
      const processedBuffer = await this.processImage(buffer, {
        width: 800,
        height: 800,
        quality: 85,
        format: 'jpeg',
      });

      const publicId = `profiles/${userId}/photo_${photoIndex}`;
      return await this.uploadToCloudinary(processedBuffer, 'profiles', 'image', publicId);
    } catch (error) {
      logger.error('Error uploading profile photo:', error);
      throw new Error('Profile photo upload failed');
    }
  }

  /**
   * Upload chat media
   */
  async uploadChatMedia(buffer: Buffer, matchId: string, messageId: string, fileType: string): Promise<UploadResult> {
    try {
      const isImage = /^image\//.test(fileType);
      const isVideo = /^video\//.test(fileType);

      let resourceType: 'image' | 'video' | 'raw' = 'raw';
      let processedBuffer = buffer;

      if (isImage) {
        resourceType = 'image';
        processedBuffer = await this.processImage(buffer, {
          width: 1200,
          height: 800,
          quality: 80,
          format: 'jpeg',
        });
      } else if (isVideo) {
        resourceType = 'video';
      }

      const publicId = `chats/${matchId}/${messageId}`;
      return await this.uploadToCloudinary(processedBuffer, 'chats', resourceType, publicId);
    } catch (error) {
      logger.error('Error uploading chat media:', error);
      throw new Error('Chat media upload failed');
    }
  }

  /**
   * Delete file from Cloudinary
   */
  async deleteFromCloudinary(publicId: string, resourceType: 'image' | 'video' | 'raw' = 'image'): Promise<void> {
    try {
      await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
      logger.info(`Deleted file from Cloudinary: ${publicId}`);
    } catch (error) {
      logger.error('Error deleting from Cloudinary:', error);
      throw new Error('File deletion failed');
    }
  }

  /**
   * Generate thumbnail for video
   */
  async generateVideoThumbnail(videoUrl: string): Promise<string> {
    try {
      const result = await cloudinary.uploader.upload(videoUrl, {
        resource_type: 'video',
        eager: [
          { width: 300, height: 200, crop: 'fill', format: 'jpg', start_offset: '0' }
        ],
        folder: 'thumbnails',
      });

      return result.eager[0].secure_url;
    } catch (error) {
      logger.error('Error generating video thumbnail:', error);
      throw new Error('Thumbnail generation failed');
    }
  }

  /**
   * Get file info from Cloudinary
   */
  async getFileInfo(publicId: string, resourceType: 'image' | 'video' | 'raw' = 'image'): Promise<any> {
    try {
      return await cloudinary.api.resource(publicId, { resource_type: resourceType });
    } catch (error) {
      logger.error('Error getting file info:', error);
      throw new Error('Failed to get file information');
    }
  }

  /**
   * Validate file size and type
   */
  validateFile(file: Express.Multer.File): { isValid: boolean; error?: string } {
    const maxSize = 10 * 1024 * 1024; // 10MB
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/mov', 'video/avi', 'audio/mp3', 'audio/wav', 'audio/m4a'];

    if (file.size > maxSize) {
      return { isValid: false, error: 'File size too large. Maximum 10MB allowed.' };
    }

    if (!allowedTypes.includes(file.mimetype)) {
      return { isValid: false, error: 'Invalid file type. Only images, videos, and audio files are allowed.' };
    }

    return { isValid: true };
  }
}

export const fileUploadService = new FileUploadService();