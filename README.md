# Mr Fix It

Mr Fix It is a local repair-services marketplace for customers, independent technicians, and administrators. Customers discover local professionals, request repairs, review estimates, track booking status, and submit completed-booking reviews. Technicians manage listings, coverage, availability, requests, estimates, and final charges. Administrators review technician listings, accounts, catalog records, reports, and reviews.

The application does not automatically assign technicians, process payments, send notifications, or perform identity/background checks. Customers and technicians arrange payment directly.

## Repository layout

```text
Mr Fix IT/
├── client/       React/Vite frontend
├── server/       Express/Prisma/PostgreSQL backend
├── Project.md    Full application architecture and AI-oriented guide
└── README.md     GitHub setup and usage guide
```

The frontend and backend are separate npm projects. There is no root `package.json` or workspace.

## Requirements

- Node.js 20.19 or newer
- npm
- PostgreSQL 14 or newer
- Optional Docker Desktop for PostgreSQL

## Installation

From the project root:

```powershell
npm install --prefix server
npm install --prefix client
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
```

Set these values in `server\.env`:

- `DATABASE_URL` — PostgreSQL connection string
- `JWT_SECRET` — random secret of at least 32 characters
- `SEED_TECHNICIAN_PASSWORD` — strong technician seed password
- `SEED_ADMIN_PASSWORD_1` — strong first admin seed password
- `SEED_ADMIN_PASSWORD_2` — strong second admin seed password

The seed passwords must be unique and at least 16 characters.

Create a PostgreSQL database named `mr_fix_it_db`, or use your own database URL.

## Database setup

From the project root:

```powershell
npm run db:generate --prefix server
npm run db:migrate --prefix server
npm run db:seed --prefix server
```

If the terminal is already inside `D:\Mr Fix IT\server`, omit `--prefix server`:

```powershell
npm run db:generate
npm run db:migrate
npm run db:seed
```

To reset and reseed the presentation database:

```powershell
npm run db:reset --prefix server
npm run db:seed --prefix server
```

From inside `server/`:

```powershell
npm run db:reset
npm run db:seed
```

`db:reset` drops and recreates the configured database from migrations without seeding. Run `db:seed` separately.

## Presentation seed

The seed creates:

- Exactly 25 fictional technicians across Mumbai, Thane, and Navi Mumbai
- Five technicians for each existing catalog service
- Realistic-looking `@mail.com` addresses
- Varied names, business names, descriptions, experience, areas, availability, and starting prices
- Exactly two administrators:
  - `admin.mrfixit.one@mail.com`
  - `admin.mrfixit.two@mail.com`
- No customers, addresses, bookings, or reviews

The seed data is fictional presentation data only. It must not be presented as verified businesses.

## Run the application

Start the backend and frontend in separate terminals.

Backend:

```powershell
npm run dev --prefix server
```

Frontend:

```powershell
npm run dev --prefix client
```

Open `http://localhost:5173`.

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000/api/v1`
- Health check: `http://localhost:4000/api/v1/health`

The Vite frontend proxies `/api/v1` requests to the backend.

## Main features

- Customer, technician, and administrator role-based workspaces
- Public service and location search
- Approximate technician locations without exposing exact customer addresses
- Private customer address management
- Technician profile, service, coverage, and availability management
- Administrator-reviewed technician listing status
- Booking request, cancellation, acceptance/rejection, travel, repair, and completion
- Server-recorded booking status history
- Itemized estimate revisions with customer approval/rejection
- Final-charge records and completed-booking reviews
- Admin catalog, account, booking, review, and report management
- Secure HTTP-only sessions, bcrypt password hashing, Zod validation, role checks, ownership checks, rate limits, and centralized API errors

## Checks

From the project root:

```powershell
npm run build --prefix server
npm test --prefix server
npm run build --prefix client
```

## Documentation

- [Project.md](Project.md) — complete application guide for developers and AI assistants
- [server/API.md](server/API.md) — REST endpoint reference
- [server/prisma/schema.prisma](server/prisma/schema.prisma) — database model

