# Homivo

AI-powered real estate platform for sales and rentals (in progress).

**Live API health check:** https://homivo-api.onrender.com/api/health
(free hosting, so the first request may take about a minute)

## Features so far
- Register, login, token refresh and logout
- Buyer, agent and admin roles
- Admin approval for agent requests
- Agents can manage only their own listings
- Automated permission tests

## Tech
Node.js, Express, TypeScript, PostgreSQL (Neon), Vitest, Render

## Run locally
```bash
cd server
npm install
# copy .env.example to .env and fill in the values
npm run db:migrate
npm run dev
```

## Tests
Create `server/.env.test` pointing to a separate test database, then:
```bash
npm test
```

## Roadmap
Marketplace, search and maps, AI recommendations and assistant, virtual tours# Homivo
AI-powered real estate platform for property sales and rentals
