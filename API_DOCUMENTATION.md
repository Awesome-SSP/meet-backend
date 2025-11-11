# 📡 API Documentation

## Base URL
```
Development: http://localhost:3000
Production: https://api.yourapp.com
```

## Authentication
Most endpoints require JWT authentication. Include token in request headers:
```
Authorization: Bearer <your-jwt-token>
```

---

## 🔐 Authentication Endpoints

### Register User
```http
POST /api/auth/register
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "SecurePass123!",
  "profile": {
    "firstName": "John",
    "lastName": "Doe",
    "dateOfBirth": "1995-05-15",
    "gender": "male"
  }
}
```

**Response (201)**
```json
{
  "success": true,
  "message": "Registration successful",
  "data": {
    "user": {
      "id": "user_id_123",
      "email": "user@example.com",
      "profile": {
        "firstName": "John",
        "lastName": "Doe"
      }
    },
    "tokens": {
      "accessToken": "eyJhbGciOiJIUzI1NiIs...",
      "refreshToken": "eyJhbGciOiJIUzI1NiIs..."
    }
  }
}
```

### Login
```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "SecurePass123!"
}
```

**Response (200)**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {
      "id": "user_id_123",
      "email": "user@example.com",
      "profile": {
        "firstName": "John",
        "lastName": "Doe"
      }
    },
    "tokens": {
      "accessToken": "eyJhbGciOiJIUzI1NiIs...",
      "refreshToken": "eyJhbGciOiJIUzI1NiIs..."
    }
  }
}
```

### Firebase Login (Exchange ID Token)
```http
POST /api/auth/firebase-login
Content-Type: application/json

{
  "idToken": "firebase-id-token-here",
  "phoneNumber": "+1234567890",
  "profile": {
    "firstName": "John",
    "lastName": "Doe"
  }
}
```

**Response (200)**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "user_id_123",
      "phoneNumber": "+1234567890",
      "profile": {
        "firstName": "John",
        "lastName": "Doe"
      }
    },
    "tokens": {
      "accessToken": "eyJhbGciOiJIUzI1NiIs...",
      "refreshToken": "eyJhbGciOiJIUzI1NiIs..."
    }
  }
}
```

### Refresh Token
```http
POST /api/auth/refresh
Content-Type: application/json

{
  "refreshToken": "eyJhbGciOiJIUzI1NiIs..."
}
```

**Response (200)**
```json
{
  "success": true,
  "data": {
    "accessToken": "new-access-token",
    "refreshToken": "new-refresh-token"
  }
}
```

---

## 📞 Call Endpoints

### Initiate Call
Start a new audio or video call.

```http
POST /api/calls/initiate
Authorization: Bearer <token>
Content-Type: application/json

{
  "callId": "call_abc123",
  "receiverId": "user_id_456",
  "callType": "video"
}
```

**Response (200)**
```json
{
  "success": true,
  "callId": "call_abc123",
  "message": "Call initiated successfully"
}
```

### Accept Call
Accept an incoming call.

```http
POST /api/calls/:callId/accept
Authorization: Bearer <token>
```

**Response (200)**
```json
{
  "success": true,
  "message": "Call accepted"
}
```

### Decline Call
Decline an incoming call.

```http
POST /api/calls/:callId/decline
Authorization: Bearer <token>
```

**Response (200)**
```json
{
  "success": true,
  "message": "Call declined"
}
```

### End Call
End an active call.

```http
POST /api/calls/:callId/end
Authorization: Bearer <token>
```

**Response (200)**
```json
{
  "success": true,
  "message": "Call ended"
}
```

### Get Call Status
Get current status of a call.

```http
GET /api/calls/:callId/status
Authorization: Bearer <token>
```

**Response (200)**
```json
{
  "callId": "call_abc123",
  "status": "accepted",
  "callType": "video",
  "duration": 45000
}
```

### Get Call History
Get user's call history.

```http
GET /api/calls/history
Authorization: Bearer <token>
```

**Response (200)**
```json
{
  "calls": [
    {
      "callId": "call_abc123",
      "callerId": "user_id_123",
      "receiverId": "user_id_456",
      "callType": "video",
      "status": "ended",
      "startedAt": "2024-01-15T10:30:00Z"
    }
  ]
}
```

---

## 📺 Live Streaming Endpoints

### Start Stream
Start a new live stream.

```http
POST /api/streams/start
Authorization: Bearer <token>
Content-Type: application/json

{
  "streamId": "stream_xyz789",
  "title": "My First Live Stream"
}
```

**Response (200)**
```json
{
  "success": true,
  "streamId": "stream_xyz789",
  "message": "Stream started successfully"
}
```

### End Stream
End an active stream.

```http
POST /api/streams/:streamId/end
Authorization: Bearer <token>
```

**Response (200)**
```json
{
  "success": true,
  "message": "Stream ended",
  "stats": {
    "duration": 1800000,
    "viewerCount": 245,
    "likeCount": 1523
  }
}
```

### Join Stream
Join a live stream as viewer.

```http
POST /api/streams/:streamId/join
Authorization: Bearer <token>
```

**Response (200)**
```json
{
  "success": true,
  "stream": {
    "streamId": "stream_xyz789",
    "hostId": "user_id_123",
    "hostName": "John Doe",
    "title": "My First Live Stream",
    "viewerCount": 246,
    "likeCount": 1523
  }
}
```

### Leave Stream
Leave a live stream.

```http
POST /api/streams/:streamId/leave
Authorization: Bearer <token>
```

**Response (200)**
```json
{
  "success": true,
  "message": "Left stream"
}
```

### Like Stream
React/like a live stream.

```http
POST /api/streams/:streamId/like
Authorization: Bearer <token>
```

**Response (200)**
```json
{
  "success": true,
  "likeCount": 1524
}
```

### Get Live Streams
Get all currently active streams.

```http
GET /api/streams/live
```

**Response (200)**
```json
{
  "streams": [
    {
      "streamId": "stream_xyz789",
      "hostId": "user_id_123",
      "hostName": "John Doe",
      "title": "My First Live Stream",
      "viewerCount": 246,
      "likeCount": 1523,
      "startedAt": "2024-01-15T14:30:00Z"
    },
    {
      "streamId": "stream_abc456",
      "hostId": "user_id_789",
      "hostName": "Jane Smith",
      "title": "Gaming Session",
      "viewerCount": 512,
      "likeCount": 3241,
      "startedAt": "2024-01-15T14:00:00Z"
    }
  ],
  "total": 2
}
```

### Get Stream Details
Get details of a specific stream.

```http
GET /api/streams/:streamId
```

**Response (200)**
```json
{
  "streamId": "stream_xyz789",
  "hostId": "user_id_123",
  "hostName": "John Doe",
  "title": "My First Live Stream",
  "viewerCount": 246,
  "likeCount": 1523,
  "status": "live",
  "startedAt": "2024-01-15T14:30:00Z",
  "duration": 1800000
}
```

### Get Stream History
Get user's stream history.

```http
GET /api/streams/history/:userId
Authorization: Bearer <token>
```

**Response (200)**
```json
{
  "streams": [
    {
      "streamId": "stream_xyz789",
      "title": "My First Live Stream",
      "viewerCount": 246,
      "likeCount": 1523,
      "status": "ended",
      "startedAt": "2024-01-15T14:30:00Z",
      "endedAt": "2024-01-15T15:00:00Z"
    }
  ]
}
```

---

## 🔔 Notification Endpoints

### Register FCM Token
Register device FCM token for push notifications.

```http
POST /api/notifications/register-token
Authorization: Bearer <token>
Content-Type: application/json

{
  "fcmToken": "firebase-cloud-messaging-token",
  "platform": "android"
}
```

**Response (200)**
```json
{
  "success": true,
  "message": "FCM token registered successfully"
}
```

### Send Push Notification
Send push notification to user (admin/backend use).

```http
POST /api/notifications/send
Authorization: Bearer <token>
Content-Type: application/json

{
  "userId": "user_id_456",
  "title": "New Message",
  "body": "You have a new message from John",
  "data": {
    "type": "chat",
    "chatId": "chat_123",
    "senderId": "user_id_123"
  }
}
```

**Response (200)**
```json
{
  "success": true,
  "message": "Notification sent successfully",
  "messageId": "fcm-message-id"
}
```

---

## 👤 User Endpoints

### Get Current User
Get authenticated user's profile.

```http
GET /api/users/me
Authorization: Bearer <token>
```

**Response (200)**
```json
{
  "success": true,
  "data": {
    "id": "user_id_123",
    "email": "user@example.com",
    "phoneNumber": "+1234567890",
    "profile": {
      "firstName": "John",
      "lastName": "Doe",
      "dateOfBirth": "1995-05-15",
      "gender": "male",
      "bio": "Hello there!",
      "photos": [
        "https://storage.googleapis.com/photo1.jpg"
      ]
    },
    "verification": {
      "email": true,
      "phone": true
    }
  }
}
```

### Update Profile
Update user profile information.

```http
PATCH /api/users/profile
Authorization: Bearer <token>
Content-Type: application/json

{
  "firstName": "John",
  "lastName": "Doe",
  "bio": "Updated bio",
  "interests": ["music", "travel", "photography"]
}
```

**Response (200)**
```json
{
  "success": true,
  "message": "Profile updated successfully",
  "data": {
    "profile": {
      "firstName": "John",
      "lastName": "Doe",
      "bio": "Updated bio",
      "interests": ["music", "travel", "photography"]
    }
  }
}
```

---

## 🎥 Video (Twilio) Endpoints

### Get Video Token
Get Twilio video token for video calls.

```http
POST /api/video/token
Authorization: Bearer <token>
Content-Type: application/json

{
  "roomName": "call_abc123",
  "identity": "user_id_123"
}
```

**Response (200)**
```json
{
  "success": true,
  "token": "twilio-video-token",
  "roomName": "call_abc123"
}
```

---

## ❤️ Health Check

### Server Health
Check if server is running.

```http
GET /health
```

**Response (200)**
```json
{
  "success": true,
  "message": "Server is running",
  "timestamp": "2024-01-15T15:30:00Z",
  "uptime": 86400
}
```

---

## Error Responses

### 400 Bad Request
```json
{
  "success": false,
  "message": "Missing required fields: callId, receiverId"
}
```

### 401 Unauthorized
```json
{
  "success": false,
  "message": "Unauthorized",
  "error": "Invalid or expired token"
}
```

### 403 Forbidden
```json
{
  "success": false,
  "message": "Not authorized"
}
```

### 404 Not Found
```json
{
  "success": false,
  "message": "Call not found"
}
```

### 500 Internal Server Error
```json
{
  "success": false,
  "message": "Failed to initiate call",
  "error": "Internal server error"
}
```

---

## Rate Limiting

### Default Limits
- **General API**: 100 requests per 15 minutes
- **Auth endpoints**: 5 requests per 15 minutes
- **OTP endpoints**: 3 requests per 15 minutes

### Rate Limit Headers
```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1610723400
```

### Rate Limit Exceeded (429)
```json
{
  "success": false,
  "message": "Too many requests",
  "retryAfter": 900
}
```

---

## WebSocket Events (Socket.IO)

### Connect
```javascript
const socket = io('http://localhost:3000', {
  auth: {
    token: 'your-jwt-token'
  }
});
```

### Events

#### Client → Server
- `message:send` - Send chat message
- `typing:start` - User started typing
- `typing:stop` - User stopped typing
- `call:offer` - Send WebRTC offer
- `call:answer` - Send WebRTC answer
- `call:ice-candidate` - Send ICE candidate

#### Server → Client
- `message:new` - New message received
- `typing:status` - Typing status update
- `call:incoming` - Incoming call
- `call:offer` - Received WebRTC offer
- `call:answer` - Received WebRTC answer
- `call:ice-candidate` - Received ICE candidate

---

## Firebase Realtime Database Structure

### Calls
```
/calls/{callId}
  - callerId: string
  - receiverId: string
  - callType: 'audio' | 'video'
  - offer: RTCSessionDescription
  - answer: RTCSessionDescription
  - status: 'ringing' | 'accepted' | 'ended'
  - timestamp: number
  - callerCandidates/{candidateId}: ICECandidate
  - receiverCandidates/{candidateId}: ICECandidate
```

### Streams
```
/streams/{streamId}
  - hostId: string
  - hostName: string
  - title: string
  - status: 'live' | 'ended'
  - viewerCount: number
  - likeCount: number
  - startedAt: number

/streamViewers/{streamId}/{userId}
  - userName: string
  - joinedAt: number
  - isActive: boolean

/streamReactions/{streamId}/{reactionId}
  - userId: string
  - userName: string
  - type: 'heart' | 'fire' | 'clap' | 'star' | 'gift'
  - timestamp: number

/streamChat/{streamId}/{messageId}
  - userId: string
  - userName: string
  - message: string
  - timestamp: number
```

---

## Notes

- All timestamps are in ISO 8601 format (UTC)
- All IDs are strings
- Phone numbers in E.164 format (+1234567890)
- Passwords must be at least 8 characters
- File uploads use multipart/form-data

---

**For questions or issues, contact the development team.**
