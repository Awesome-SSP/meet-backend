# ShallMeet Backend

A TypeScript/Express + Prisma backend powering the ShallMeet application. Currently configured for MySQL (adjustable to PostgreSQL) with JWT authentication, real-time Socket.IO events, and modular route layers (auth, users, matches, chat, live, media, notifications).

## Features
- Express + TypeScript server (`ts-node-dev` for dev)
- Prisma ORM (MySQL configured via `DATABASE_URL`)
- JWT authentication (OTP-based phone login/register flow)
- Matching (likes, superlikes, passes, automatic chat creation on match)
- Chat (messages, chat participants, match-based chats)
- Live streaming entities (streams, views, gifts)
- Media upload (local disk stub via Multer)
- Notifications (basic CRUD + unread counts)
- Seed script populating demo users & a sample match + messages
- Socket.IO real-time layer (presence, messaging, typing, live events)

## Prerequisites
- Node.js >= 18 (recommended)
- MySQL server running locally (or a remote instance)
- (Optional) Redis if you later enable caching/rate-limiting features beyond the basic express-rate-limit

## Environment Variables
Copy `.env` and adjust as needed:
```
DATABASE_URL="mysql://username:password@localhost:3306/shallmeet_db"
JWT_SECRET="your-super-secret-jwt-key-here"
PORT=3000
NODE_ENV=development
FRONTEND_URL="http://localhost:8081"
```
(Leave other variables blank unless integrating providers.)

## Install Dependencies
From the project root (or inside `backend/`):
```powershell
npm install --prefix backend
```
Or change into the folder first:
```powershell
cd backend
npm install
```

## Common NPM Scripts
| Script | Purpose |
| ------ | ------- |
| `npm run dev --prefix backend` | Start development server with auto-reload |
| `npm run build --prefix backend` | Compile TypeScript to `dist/` |
| `npm start --prefix backend` | Run compiled build (`dist/server.js`) |
| `npm run generate --prefix backend` | Generate Prisma Client (run after schema changes) |
| `npm run migrate --prefix backend` | Apply (or create) migrations in dev environment |
| `npm run seed --prefix backend` | Seed demo data (users, likes, match, chat) |
| `npm run studio --prefix backend` | Open Prisma Studio (DB GUI) |

## Database Lifecycle (MySQL)
1. Ensure MySQL is running:
   - Local installation OR Docker:
     ```powershell
     docker run --name shallmeet-mysql -e MYSQL_ROOT_PASSWORD=root -e MYSQL_DATABASE=shallmeet_db -p 3306:3306 -d mysql:8
     ```
2. Adjust `DATABASE_URL` in `.env` if credentials differ.
3. Generate client & run migrations:
   ```powershell
   npm run generate --prefix backend
   npm run migrate --prefix backend
   ```
4. (Re)seed demo data:
   ```powershell
   npm run seed --prefix backend
   ```

## Switching to PostgreSQL (Optional)
1. Install PostgreSQL and create a database.
2. Change in `.env`:
   ```
   DATABASE_URL="postgresql://user:password@localhost:5432/shallmeet_db"
   ```
3. Update `provider` in `prisma/schema.prisma`:
   ```prisma
   datasource db { provider = "postgresql" ... }
   ```
4. Re-run:
   ```powershell
   npm run migrate --prefix backend
   ```
   (Or if starting fresh, you may need to delete the `prisma/migrations` folder and create an initial migration.)

## Development Workflow
```powershell
# Install deps (first time)
npm install --prefix backend

# Update schema & generate client
npm run generate --prefix backend

# Apply schema changes
npm run migrate --prefix backend

# Seed demo data (optional)
npm run seed --prefix backend

# Start dev server
npm run dev --prefix backend
```
Server will print the health endpoint URL. Test:
```powershell
Invoke-RestMethod http://localhost:3000/health
```

## Auth Flow (OTP)
1. `POST /api/auth/send-otp` with JSON: `{ "phone": "+10000000001", "type": "register" }`
2. In development the OTP is logged in console.
3. `POST /api/auth/verify-otp` with `{ phone, otp, sessionId, type, userData: { name, email, age } }`.
4. Store returned `token` on client → add `Authorization: Bearer <token>` header.

## Key API Prefixes
- `/api/auth` — send-otp, verify-otp, refresh-token, logout
- `/api/users` — profile CRUD, discover, preferences, gallery upload
- `/api/matches` — like, pass, superlike, list matches, match detail, unmatch
- `/api/chat` — list chats, get/send messages
- `/api/live` — create/close streams, list, join, leave, gifts
- `/api/media` — upload avatars & gallery items
- `/api/notifications` — list, unread count, mark read

## Real-Time (Socket.IO)
Client connects to the same origin (`ws://localhost:3000`). After connecting, emit auth event with token if required (implementation details pending front-end wiring).

## Production Notes
- Replace local disk uploads with S3 or similar (implement in `media` route/service).
- Add HTTPS (reverse proxy via Nginx or a cloud load balancer).
- Use a process manager (PM2) or container orchestration.
- Configure CORS properly for deployed frontend URL.
- Add structured logging (winston/pino) & metrics.
- Harden rate limiting & add Redis-backed caching if scaling.

## Basic Deployment (Example Dockerfile Sketch)
(Not included in repo yet — suggestion only)
```Dockerfile
FROM node:20-alpine
WORKDIR /app
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/ .
RUN npm run build
ENV NODE_ENV=production
CMD ["node", "dist/server.js"]
```
Then build & run:
```powershell
docker build -t shallmeet-backend -f backend/Dockerfile .
docker run --env-file backend/.env -p 3000:3000 shallmeet-backend
```

## Troubleshooting
| Issue | Fix |
| ----- | --- |
| P1012 list field errors | MySQL doesn’t support scalar lists → use Json columns (already applied). |
| Cannot connect DB | Verify MySQL running & credentials match `DATABASE_URL`. |
| Token invalid | Ensure `Authorization: Bearer <token>` header present. |
| Seed duplicates | Upserts by email; safe to re-run. |
| 404 on endpoints | Confirm you are prefixing with `/api/` (e.g., `/api/users/profile`). |

## Next Enhancements (Optional)
- Add test suite (Jest + supertest)
- Docker Compose (App + DB + Redis)
- Migrate media to object storage
- Add pagination to more list endpoints
- Implement presence & typing indicators on frontend

---
Feel free to extend this README as new capabilities are added.
