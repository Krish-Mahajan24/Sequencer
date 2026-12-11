# Sequencer 🎵

A mood-transition playlist sequencer with a React frontend and an Express MVC API backed by MongoDB.

**Live application:** [sequencer-sable.vercel.app](https://sequencer-sable.vercel.app)

**API health:** [database status](https://sequencer-sable.vercel.app/api/health) · **API dashboard:** [API docs](https://sequencer-sable.vercel.app/api-docs)

## Repository structure

```text
CE1/
  frontend/       Original HTML, CSS, JavaScript and media
  backend/        Original storage API snapshot with MVC models and routes
CE2/
  config/         MongoDB connection
  controllers/    Authentication and application logic
  models/         Users, tracks, playlists, sequences, history, OAuth tickets
  routes/         Existing /api endpoints
  middleware/     JWT authentication and error handling
  views/          API documentation dashboard
  test/           Database CRUD, OAuth, and catalog integration tests
  server.js       Current Express application
FE/
  src/            React pages, components, hooks, context and API client
  public/         Media assets
  vite.config.js  Local /api proxy and production build configuration
server.js         Existing Vercel Express entry point
scripts/          Build and asset generation utilities
postman/          API collections
vercel.json       Existing Vercel project build configuration
```

CE1 is recovered from commit `a4fcf5d`, the last complete vanilla application before the React conversion. CE2 preserves the current MVC backend. FE contains the supplied React implementation with the newer playback fixes already present in this repository. Existing branches and commit history are retained.

## Local development

Use Node.js 22 and run:

```sh
npm ci
cp CE2/.env.example CE2/.env
# Configure your own database URI and signing secret in CE2/.env.
npm start
```

In another terminal run `npm run dev:frontend` and open `http://localhost:5173`. Vite proxies `/api` to port 5050. For production-style local serving, run `npm run build`, then `npm start` and open `http://localhost:5050`.

The React app is served at `/`; existing `/frontend/` and `.html` links remain supported. The original application is available at `/CE1/index.html`. The API documentation remains at `/api-docs`.

## Existing Vercel deployment

Continue using the existing **sequencer** project in **krish-mahajan24**, connected to this repository. Its public URL remains **https://sequencer-sable.vercel.app**. The repository root uses the Express preset, `npm ci` for installation, and `npm run build` for building. The build compiles `FE` and copies only frontend assets into the generated `public/` directory.

React uses same-origin `/api` requests. The root Express entry imports `CE2/server.js`; API paths and MongoDB models remain unchanged. Existing Vercel environment variables are retained, including database credentials, JWT secret, OAuth credentials, `APP_URL`, and `BACKEND_URL`. No production secrets belong in Git or the frontend bundle. Existing `/api/auth/google/callback` and `/api/auth/github/callback` URLs are unchanged.

See [Vercel setup](VERCEL_SETUP.md) and [OAuth setup](OAUTH_SETUP.md) for variable names and callback details.

## Verification

```sh
npm run build
# Requires a local MongoDB instance and a dedicated disposable test database:
MONGO_TEST_URI=mongodb://127.0.0.1:27017/sequencer_integration_test npm test
# Live API test creates and deletes its own temporary account and records:
API_TEST_BASE=https://sequencer-sable.vercel.app/api node CE2/test/crud-live.cjs
```

The tests cover catalog validation, authentication, CRUD, batch synchronization, user isolation, account cleanup, and mocked Google/GitHub OAuth exchanges. A real provider login requires the provider account's interactive consent.

## 📡 REST API Reference

All protected endpoints require the header `Authorization: Bearer <your_jwt_token>`.

### Authentication (`/api/auth`)
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/auth/signup` | Public | Register new user with hashed password |
| `POST` | `/api/auth/login` | Public | Login with email & password, returns JWT |
| `GET` | `/api/auth/me` | Protected | Get logged-in user profile |
| `PUT` | `/api/auth/profile` | Protected | Update first name, last name, or email |
| `PUT` | `/api/auth/password` | Protected | Change account password |
| `DELETE` | `/api/auth/account` | Protected | Permanently delete account & associated data |

### Tracks (`/api/tracks`)
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/tracks` | Public/Optional | Get all user tracks (or demo seed tracks) |
| `POST` | `/api/tracks` | Protected | Add a new track (title, artist, BPM, energy, mood) |
| `POST` | `/api/tracks/batch` | Protected | Bulk sync tracks from client |
| `PUT` | `/api/tracks/:id` | Protected | Update track parameters |
| `PATCH` | `/api/tracks/:id/like` | Protected | Toggle track liked state |
| `DELETE` | `/api/tracks/:id` | Protected | Delete track from library |

### Playlists (`/api/playlists`)
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/playlists` | Protected | Get all user playlists |
| `POST` | `/api/playlists` | Protected | Create a new playlist |
| `PUT` | `/api/playlists/:id` | Protected | Update playlist name or tracks |
| `DELETE` | `/api/playlists/:id` | Protected | Delete playlist |

### Sequences (`/api/sequences`)
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/sequences` | Protected | Get all saved sequences |
| `POST` | `/api/sequences` | Protected | Save generated sequence with flow metrics |
| `DELETE` | `/api/sequences/:id` | Protected | Delete sequence |

### History (`/api/history`)
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/history` | Protected | Get recent playback history |
| `POST` | `/api/history` | Protected | Record song playback |
| `DELETE` | `/api/history` | Protected | Clear playback history |

---
