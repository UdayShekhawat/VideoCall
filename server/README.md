# VideoCall Server

Express + Socket.IO backend (TypeScript) for video calling (mediasoup to be integrated).

## Quick Start

```bash
cd server
cp .env.example .env
npm install
npm run dev
```

## Scripts

| Command         | Description                              |
| --------------- | ---------------------------------------- |
| `npm run dev`   | Start dev server with hot-reload         |
| `npm run build` | Compile TypeScript to `dist/`            |
| `npm start`     | Run compiled production build            |

## Environment Variables

| Variable      | Default                 | Description                  |
| ------------- | ----------------------- | ---------------------------- |
| `PORT`        | `4000`                  | Server listening port        |
| `CORS_ORIGIN` | `http://localhost:3000`  | Allowed CORS origin          |

## Folder Structure

```
server/
├── src/
│   ├── config.ts          # Centralised configuration
│   ├── index.ts           # Express + Socket.IO entry point
│   ├── mediasoup/         # Mediasoup workers & routers (placeholder)
│   │   └── index.ts
│   ├── socket/            # Socket.IO event handlers
│   │   └── index.ts
│   └── types/             # Shared TypeScript type definitions
│       └── index.ts
├── dist/                  # Compiled JS output (git-ignored)
├── tsconfig.json
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

## Health Check

```
GET /health → { "status": "ok" }
```
