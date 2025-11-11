# 📊 API Quick Reference - Visual Summary

```
┌─────────────────────────────────────────────────────────────┐
│               SPARK DATING APP - API OVERVIEW               │
├─────────────────────────────────────────────────────────────┤
│  Total APIs: 42 (Optimizable to 29)                        │
│  Platform: Node.js + Firebase + WebRTC                     │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  🔐 AUTHENTICATION (11 endpoints)                           │
├─────────────────────────────────────────────────────────────┤
│  POST /api/auth/register              ← User signup         │
│  POST /api/auth/login                 ← Email/password      │
│  POST /api/auth/refresh               ← Refresh JWT        │
│  POST /api/auth/logout                ← End session        │
│  POST /api/auth/firebase-login        ← Firebase token     │
│  POST /api/auth/send-*-otp (3)        ← OTP operations     │
│  POST /api/auth/verify-otp            ← Verify code        │
│  POST /api/auth/resend-otp            ← Resend code        │
│  POST /api/auth/otp-session-status    ← Check status       │
│                                                             │
│  Platform: Backend + MongoDB                                │
│  Auth: No (except logout)                                   │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  📞 REAL-TIME COMMUNICATION (10 endpoints) ✨ OPTIMIZED     │
├─────────────────────────────────────────────────────────────┤
│  ┌─ CALLS (2) ─────────────────────────────────────────┐   │
│  │ POST /api/rtc/call/initiate        ← Start call     │   │
│  │ POST /api/rtc/call/:id/end         ← End call       │   │
│  └──────────────────────────────────────────────────────┘   │
│  ┌─ LIVE STREAMING (7) ───────────────────────────────┐   │
│  │ POST /api/rtc/stream/start         ← Go live        │   │
│  │ POST /api/rtc/stream/:id/end       ← Stop stream    │   │
│  │ POST /api/rtc/stream/:id/join      ← Join as viewer │   │
│  │ POST /api/rtc/stream/:id/leave     ← Leave stream   │   │
│  │ POST /api/rtc/stream/:id/like      ← Send heart     │   │
│  │ GET  /api/rtc/streams/live         ← Browse live    │   │
│  │ GET  /api/rtc/stream/:id           ← Stream details │   │
│  └──────────────────────────────────────────────────────┘   │
│  ┌─ MONITORING (1) ────────────────────────────────────┐   │
│  │ GET  /api/rtc/health               ← Service health │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                             │
│  Platform: Backend + Firebase RTDB                          │
│  Auth: Yes (except GET endpoints)                           │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  👤 USER/PROFILE (3 endpoints)                              │
├─────────────────────────────────────────────────────────────┤
│  GET  /api/users/profile              ← My profile         │
│  GET  /api/users/discover             ← Find matches       │
│  POST /api/users/:id/like             ← Swipe right        │
│                                                             │
│  Platform: Backend + MongoDB                                │
│  Auth: Yes                                                  │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  🔔 NOTIFICATIONS (3 endpoints)                             │
├─────────────────────────────────────────────────────────────┤
│  POST /api/notifications/register-token  ← Register device │
│  POST /api/notifications/send            ← Send one        │
│  POST /api/notifications/send-bulk       ← Send many       │
│                                                             │
│  Platform: Backend + Firebase FCM                           │
│  Auth: Yes                                                  │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  📱 OTP SERVICE (6 endpoints)                               │
├─────────────────────────────────────────────────────────────┤
│  POST /api/otp/send-registration-otp     ← Signup OTP      │
│  POST /api/otp/send-login-otp            ← Login OTP       │
│  POST /api/otp/send-dashboard-access-otp ← Dashboard OTP   │
│  POST /api/otp/verify-otp                ← Verify code     │
│  POST /api/otp/resend-otp                ← Resend code     │
│  POST /api/otp/otp-session-status        ← Check status    │
│                                                             │
│  Platform: Backend + SMS service                            │
│  Auth: No                                                   │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  🏥 HEALTH/STATUS (3 endpoints)                             │
├─────────────────────────────────────────────────────────────┤
│  GET /health                          ← Basic check        │
│  GET /api/health                      ← API health         │
│  GET /status                          ← Detailed status    │
│                                                             │
│  Platform: Backend                                          │
│  Auth: No                                                   │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  ⚠️  LEGACY VIDEO CALLS (7 endpoints) - CAN BE REMOVED      │
├─────────────────────────────────────────────────────────────┤
│  POST /api/video/initiate             ← Use /api/rtc/* ✅  │
│  POST /api/video/:id/token            ← Not needed        │
│  POST /api/video/:id/answer           ← Firebase RTDB ✅   │
│  POST /api/video/:id/reject           ← Firebase RTDB ✅   │
│  POST /api/video/:id/end              ← Use /api/rtc/* ✅  │
│  GET  /api/video/:id/status           ← Firebase RTDB ✅   │
│  POST /api/video/:id/quality          ← Not needed        │
│                                                             │
│  Platform: Backend + Twilio (unused)                        │
│  Recommendation: DELETE - Use /api/rtc/* instead            │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  🔥 FIREBASE CLIENT SERVICES (Real-Time)                    │
├─────────────────────────────────────────────────────────────┤
│  No REST APIs - All real-time listeners                    │
│                                                             │
│  📍 Realtime Database Paths:                                │
│     /calls/{callId}/*                 ← Call signaling     │
│     /streams/{streamId}/*             ← Stream state       │
│     /streamViewers/{streamId}/*       ← Viewer tracking    │
│     /streamReactions/{streamId}/*     ← Reactions          │
│     /streamChat/{streamId}/*          ← Chat messages      │
│     /presence/{userId}                ← Online status      │
│                                                             │
│  🔒 Services Used:                                          │
│     ✅ Authentication (Phone)                               │
│     ✅ Realtime Database (Signaling)                        │
│     ✅ Firestore (User data)                                │
│     ✅ Storage (Media)                                      │
│     ✅ Cloud Messaging (Push)                               │
│     ✅ Admin SDK (Backend)                                  │
│                                                             │
│  Platform: Firebase SDK (Client-Side)                       │
│  Auth: Firebase token                                       │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  📊 FEATURE → API MAPPING                                   │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  🔐 USER REGISTRATION                                       │
│     1. POST /api/auth/register                              │
│     2. POST /api/otp/send-registration-otp                  │
│     3. POST /api/otp/verify-otp                             │
│     4. POST /api/notifications/register-token               │
│                                                             │
│  📞 VIDEO/AUDIO CALL                                        │
│     1. POST /api/rtc/call/initiate                          │
│     2. Firebase RTDB: /calls/{id}/* (signaling)             │
│     3. WebRTC: P2P media stream                             │
│     4. POST /api/rtc/call/:id/end                           │
│                                                             │
│  🎥 LIVE STREAMING                                          │
│     1. POST /api/rtc/stream/start                           │
│     2. POST /api/rtc/stream/:id/join (viewers)              │
│     3. Firebase RTDB: /streamChat/{id}/* (chat)             │
│     4. Firebase RTDB: /streamReactions/{id}/* (reactions)   │
│     5. POST /api/rtc/stream/:id/like                        │
│     6. POST /api/rtc/stream/:id/end                         │
│                                                             │
│  💘 USER DISCOVERY                                          │
│     1. GET /api/users/discover                              │
│     2. POST /api/users/:id/like                             │
│                                                             │
│  🔔 PUSH NOTIFICATIONS                                      │
│     1. POST /api/notifications/register-token (once)        │
│     2. Firebase FCM: Auto-deliver                           │
│                                                             │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  ⚡ OPTIMIZATION SUMMARY                                    │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  Current:  42 REST endpoints                                │
│                                                             │
│  Remove:                                                    │
│    - 7 legacy video endpoints (/api/video/*)               │
│    - 6 duplicate OTP in auth (keep in /api/otp/*)          │
│                                                             │
│  Optimized: 29 REST endpoints  ✅                           │
│                                                             │
│  Benefits:                                                  │
│    ✅ 31% fewer endpoints                                   │
│    ✅ Single source of truth                                │
│    ✅ Unified /api/rtc/* for all real-time                  │
│    ✅ Firebase RTDB for instant sync                        │
│    ✅ WebRTC for P2P media                                  │
│                                                             │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  🎯 PRODUCTION-READY STRUCTURE                              │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ✅ /api/auth         (5)  ← Core authentication            │
│  ✅ /api/otp          (6)  ← OTP verification               │
│  ✅ /api/rtc          (10) ← Real-time features             │
│  ✅ /api/users        (3)  ← User profiles                  │
│  ✅ /api/notifications(3)  ← Push notifications             │
│  ✅ /health, /status  (2)  ← Health monitoring              │
│                                                             │
│  Total: 29 optimized APIs                                   │
│                                                             │
│  + Firebase RTDB     (Real-time sync)                       │
│  + WebRTC           (P2P media)                             │
│  + Firebase FCM     (Push notifications)                    │
│                                                             │
└─────────────────────────────────────────────────────────────┘

═══════════════════════════════════════════════════════════════
  🚀 HYBRID ARCHITECTURE
═══════════════════════════════════════════════════════════════
  REST APIs      → Business logic, authentication
  Firebase RTDB  → Real-time sync, signaling
  WebRTC         → Peer-to-peer media transport
  Firebase FCM   → Push notifications
═══════════════════════════════════════════════════════════════
```
