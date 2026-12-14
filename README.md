# SalonBook API

The REST API behind **SalonBook**, a full-stack salon appointment booking platform. It handles the service catalogue, appointment requests, Stripe payments, admin operations, image uploads, and profile data, backed by MongoDB.

- **Live API:** `https://salonbook-api.onrender.com` _(replace after deployment)_
- **Live client:** `https://salonbook.vercel.app` _(replace after deployment)_
- **Client repository:** `https://github.com/your-username/salonbook-client` _(replace with your repository URL)_
- **Server repository:** `https://github.com/your-username/salonbook-server` _(replace with your repository URL)_

---

## Features

- Public service catalogue with search, category filter, sorting, and featured treatments
- Category counts for the browse experience
- JWT verification using Better Auth's remote JWKS endpoint
- Server-side role checks on every protected route
- Customer appointment requests, history, and pending-request cancellation
- Stripe Checkout sessions for confirmed appointments
- Payment status updated **only** by a signature-verified Stripe webhook
- Transaction history per customer and for administrators
- Admin service CRUD with publish/unpublish and feature controls
- Admin appointment confirmation, completion, and cancellation
- Admin customer directory with appointment/spend summaries, role changes, and suspensions
- Admin revenue dashboard data (totals, status counts, seven-day revenue series, recent appointments)
- ImgBB image uploads proxied through the API so the key stays server-side
- CORS allow-list, Helmet security headers, rate limiting, Zod validation, and centralized error handling
- Seed and admin-promotion scripts

## Tech stack

| Layer | Technology |
| --- | --- |
| Runtime | Node.js 20+ (ES modules) |
| Framework | Express 5 |
| Database | MongoDB (official Node driver) |
| Auth | Better Auth JWTs verified with `jose` + remote JWKS |
| Payments | Stripe Checkout + signed webhooks |
| Uploads | ImgBB API |
| Validation | Zod |
| Security | Helmet, CORS allow-list, express-rate-limit |

---

## How authentication works

1. The Next.js client runs [Better Auth](https://www.better-auth.com/) and exposes a JWKS endpoint at `CLIENT_URL/api/auth/jwks`.
2. Signed-in users request a short-lived JWT from the client at `/api/auth/token`.
3. The client sends `Authorization: Bearer <token>` to this API.
4. This API verifies the JWT signature with the remote JWKS, checks `iss`/`aud`, then loads the user from MongoDB.
5. Blocked accounts are rejected with `403`, and admin routes require `role === "admin"` on the database record — not just a claim in the token.

Because authorization is checked against MongoDB on every request, promoting, demoting, or suspending an account takes effect immediately.

---

## Getting started

### Prerequisites

- Node.js 20 or newer
- A MongoDB database (Atlas or local)
- The SalonBook Next.js client running (default `http://localhost:3000`)
- Optional: Stripe account/CLI and an ImgBB API key

### Installation

```bash
git clone https://github.com/your-username/salonbook-server.git
cd salonbook-server
npm install
```

### Environment variables

Copy the example file and fill it in:

```bash
cp .env.example .env
```

| Variable | Required | Description |
| --- | --- | --- |
| `PORT` | No | API port. Default `8000`. |
| `NODE_ENV` | No | `development` or `production`. |
| `MONGODB_URI` | **Yes** | MongoDB connection string. Must point at the database used by the client. |
| `DATABASE_NAME` | No | Database name. Default `booking-salon`. |
| `CLIENT_URL` | **Yes** | Client origin used for CORS, Stripe redirects, and JWKS. Comma-separate multiple origins. |
| `JWT_ISSUER` | **Yes** | Must match the client's `JWT_ISSUER`. Default `salonbook`. |
| `JWT_AUDIENCE` | **Yes** | Must match the client's `JWT_AUDIENCE`. Default `salonbook-api`. |
| `JWKS_URL` | No | Overrides the JWKS URL. Defaults to `CLIENT_URL/api/auth/jwks`. |
| `STRIPE_SECRET_KEY` | For payments | Stripe secret key (`sk_test_…` or `sk_live_…`). |
| `STRIPE_WEBHOOK_SECRET` | For payments | Signing secret from the Stripe webhook endpoint or CLI. |
| `STRIPE_CURRENCY` | No | Checkout currency. Default `usd`. |
| `IMGBB_API_KEY` | For uploads | ImgBB key used by the upload endpoint. |

Never commit `.env`. Only `.env.example` belongs in git.

### Seed the service menu

```bash
npm run seed
```

The seed is idempotent: it skips services that already exist by name.

### Create an administrator

The client automatically makes the **first registered account** an admin, and any email listed in the client's `ADMIN_EMAILS` is promoted on sign-up. To promote an existing account:

```bash
npm run make-admin -- admin@example.com
```

### Run

```bash
npm run dev     # nodemon, development
npm start       # production
```

The API starts on `http://localhost:8000` by default. `GET /health` returns `{ "status": "healthy" }`.

---

## API reference

All protected routes require `Authorization: Bearer <JWT>`. Errors return `{ "message": "…" }` with an appropriate status code.

### Public

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/` | Service status |
| `GET` | `/health` | Health check |
| `GET` | `/services` | List active services. Query: `search`, `category`, `sort`, `featured` |
| `GET` | `/services/categories` | Category names with active service counts |
| `GET` | `/services/:id` | Single active service |

### Customer (authenticated)

| Method | Route | Description |
| --- | --- | --- |
| `POST` | `/appointments` | Request an appointment |
| `GET` | `/appointments/my` | Own appointment history |
| `PATCH` | `/appointments/:id/cancel` | Cancel a pending request |
| `POST` | `/payments/checkout/:appointmentId` | Create a Stripe Checkout session for a confirmed appointment |
| `GET` | `/payments/session/:sessionId` | Poll payment state after redirect |
| `GET` | `/payments/my` | Own successful/refunded transactions |
| `GET` | `/me` | Profile with booking and spend summary |

### Administrator (authenticated + role `admin`)

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/admin/stats` | Dashboard totals, status counts, revenue series |
| `GET` | `/admin/services` | All services, including inactive |
| `GET` | `/admin/services/:id` | Single service for editing |
| `POST` | `/services` | Create a service |
| `PATCH` | `/services/:id` | Update a service |
| `DELETE` | `/services/:id` | Delete a service without upcoming appointments |
| `GET` | `/admin/appointments` | All appointments. Optional `status` filter |
| `PATCH` | `/admin/appointments/:id/status` | Set `confirmed`, `completed`, or `cancelled` |
| `GET` | `/admin/users` | Customers and admins with booking/spend summaries |
| `PATCH` | `/admin/users/:id` | Change role or suspension state |
| `GET` | `/admin/transactions` | Full transaction ledger |
| `POST` | `/uploads` | Upload a base64 image to ImgBB |

### Stripe webhook

| Method | Route | Description |
| --- | --- | --- |
| `POST` | `/payments/webhook` | Signature-verified Stripe events. Mounted with a raw body parser. |

`checkout.session.completed` (with `payment_status === "paid"`) updates the appointment and upserts a transaction. No client request can set `paymentStatus` directly.

---

## Testing Stripe locally

Install the [Stripe CLI](https://stripe.com/docs/stripe-cli), then:

```bash
stripe login
stripe listen --forward-to localhost:8000/payments/webhook
```

Copy the `whsec_…` value printed by the CLI into `STRIPE_WEBHOOK_SECRET`, restart the API, then pay with test card `4242 4242 4242 4242`. After the redirect, the client polls `/payments/session/:sessionId` until the webhook has marked the appointment paid.

## Project structure

```
booking-server/
├── index.js                 # Startup, database connect, graceful shutdown
├── scripts/
│   ├── make-admin.js        # Promote an existing account
│   └── seed-services.js     # Idempotent service seed
└── src/
    ├── app.js               # Express app, CORS, Helmet, rate limiting
    ├── config/env.js        # Environment configuration
    ├── db/mongo.js          # Connection pooling and indexes
    ├── middleware/          # Auth, validation, error handling
    ├── routes/              # services, appointments, payments, admin, profile, uploads
    └── utils/               # Serializers and async helpers
```

## Deployment notes

- Set all environment variables in the hosting dashboard.
- Set `CLIENT_URL` to the deployed client origin and `JWKS_URL` if the client runs on a different host.
- Add the deployed webhook URL (`https://your-api/payments/webhook`) in the Stripe dashboard and use its signing secret.
- Verify `MONGODB_URI` allows connections from the host (Atlas network access).
- The Stripe webhook route requires the raw body, so do not place a body-parsing proxy in front of it that rewrites JSON.

---

Built as a portfolio-quality full-stack project. The client lives in a separate repository and README.
