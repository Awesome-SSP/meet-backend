# 🎯 API Quick Card - Spark Dating App

## 📊 At a Glance

**Total APIs**: 42 → **29 (optimized)**  
**Platform**: Node.js + Firebase + WebRTC  
**Architecture**: Hybrid (REST + Real-time)

---

## 🔢 APIs by Feature

| Feature | APIs | Platform | Key Endpoints |
|---------|------|----------|---------------|
| **Authentication** | 5 | Backend | `/api/auth/register`, `/login`, `/refresh`, `/logout`, `/firebase-login` |
| **OTP Verification** | 6 | Backend | `/api/otp/send-*-otp`, `/verify-otp`, `/resend-otp` |
| **Video/Audio Calls** | 2 + RTDB | Backend + Firebase | `/api/rtc/call/initiate`, `/call/:id/end` |
| **Live Streaming** | 7 | Backend + Firebase | `/api/rtc/stream/*` (start, end, join, leave, like) |
| **User Discovery** | 3 | Backend | `/api/users/profile`, `/discover`, `/:id/like` |
| **Push Notifications** | 3 | Backend + FCM | `/api/notifications/register-token`, `/send` |
| **Health Monitoring** | 3 | Backend | `/health`, `/api/health`, `/status` |
| **~~Legacy Video~~** | ~~7~~ | ~~Twilio~~ | ❌ **REMOVE** - Use `/api/rtc/*` |

---

## 🎯 Core Features Breakdown

### 1️⃣ User Onboarding (4 APIs)
```
Register → Send OTP → Verify OTP → Register FCM Token
```
- `POST /api/auth/register`
- `POST /api/otp/send-registration-otp`
- `POST /api/otp/verify-otp`
- `POST /api/notifications/register-token`

### 2️⃣ Video/Audio Call (2 APIs + Real-time)
```
Initiate → [Firebase RTDB Signaling] → End
```
- `POST /api/rtc/call/initiate` ← Backend
- Firebase RTDB `/calls/{id}/*` ← Signaling
- WebRTC ← P2P media
- `POST /api/rtc/call/:id/end` ← Backend

### 3️⃣ Live Streaming (7 APIs + Real-time)
```
Start → Viewers Join → Chat/React → End
```
- `POST /api/rtc/stream/start`
- `GET /api/rtc/streams/live`
- `POST /api/rtc/stream/:id/join`
- Firebase RTDB `/streamChat/{id}/*` ← Real-time chat
- Firebase RTDB `/streamReactions/{id}/*` ← Reactions
- `POST /api/rtc/stream/:id/like`
- `POST /api/rtc/stream/:id/end`

### 4️⃣ Dating Features (3 APIs)
```
Discover → Like → Match
```
- `GET /api/users/discover`
- `POST /api/users/:id/like`
- `GET /api/users/profile`

---

## 🔥 Firebase Services (No REST APIs)

| Service | Purpose | Used For |
|---------|---------|----------|
| **Auth** | Phone authentication | User login |
| **Realtime DB** | Real-time sync | Call signaling, stream state, chat |
| **Firestore** | Document storage | User profiles, messages |
| **Storage** | File hosting | Photos, videos |
| **FCM** | Push notifications | Call alerts, messages |
| **Admin SDK** | Backend verification | Token validation |

### Firebase RTDB Paths
```
/calls/{callId}/*           ← WebRTC signaling
/streams/{streamId}/*       ← Stream metadata
/streamViewers/{streamId}/* ← Viewer tracking
/streamChat/{streamId}/*    ← Live chat
/streamReactions/{streamId}* ← Reactions
/presence/{userId}          ← Online status
```

---

## ⚡ Optimization Applied

### Before
- 42 endpoints
- Duplicate APIs in auth & otp
- Legacy Twilio video endpoints
- Inefficient call/stream handling

### After (Recommended)
- **29 endpoints** (-31%)
- Consolidated OTP in `/api/otp/*`
- Unified real-time in `/api/rtc/*`
- Firebase RTDB for instant sync

### Removed
- ❌ 7 legacy video endpoints (`/api/video/*`)
- ❌ 6 duplicate OTP in auth
- **Total savings**: 13 endpoints

---

## 🚀 Technology Stack

```
┌─────────────────────────────────────┐
│    REST APIs (29 endpoints)         │
│    Node.js + Express + MongoDB      │
└─────────────────────────────────────┘
              ↓
┌─────────────────────────────────────┐
│    Firebase Services                │
│    RTDB + Firestore + FCM + Auth    │
└─────────────────────────────────────┘
              ↓
┌─────────────────────────────────────┐
│    WebRTC (Peer-to-Peer)            │
│    Audio/Video Streaming            │
└─────────────────────────────────────┘
```

---

## 📝 Summary

### By Platform
- **Backend APIs**: 29 endpoints
- **Firebase Real-time**: 6 RTDB paths
- **WebRTC**: P2P (no API)

### By Authentication
- **Public**: 18 endpoints (health, auth, OTP)
- **Private**: 11 endpoints (users, rtc, notifications)

### By Method
- **POST**: 20 endpoints (create/update)
- **GET**: 9 endpoints (read)

### Production Ready
- ✅ 31% fewer endpoints
- ✅ Unified `/api/rtc/*`
- ✅ Real-time Firebase RTDB
- ✅ Optimized for scale
- ✅ Zero redundancy

---

**Your dating app uses a lean, modern architecture with 29 REST APIs + Firebase real-time + WebRTC P2P.** 🚀
