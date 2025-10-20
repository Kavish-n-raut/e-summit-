# Campus Stock Exchange

Manual stock market simulation for e-summit events.

## Setup

1. Clone repository
2. Copy `.env.example` to `.env` and fill values
3. Run `npm run install:all`
4. Run `npm run prisma:migrate`
5. Start dev: `npm run dev:backend` and `npm run dev:frontend`

## Deploy to Vercel

1. Push to GitHub
2. Import project in Vercel
3. Add environment variables
4. Deploy

## Admin Credentials

Username: admin
Password: (set in .env)

## How Manual Updates Work

Admins change stock prices in the database via the Admin Panel. These updates are reflected instantly when users refresh or navigate. No external APIs—all market activity is simulated through manual price changes.