# Asterias Homes, Backend API

<p align="center">
  <img src="public/asterias-logo.avif" alt="Asterias Homes" width="200" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/NestJS-12-E0234E?style=flat-square&logo=nestjs&logoColor=white" />
  <img src="https://img.shields.io/badge/TypeScript-7.0-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img src="https://img.shields.io/badge/Node-26_slim-339933?style=flat-square&logo=node.js&logoColor=white" />
  <img src="https://img.shields.io/badge/pnpm-12-F69220?style=flat-square&logo=pnpm&logoColor=white" />
  <img src="https://img.shields.io/badge/Mongoose-9-47A248?style=flat-square&logo=mongodb&logoColor=white" />
  <img src="https://img.shields.io/badge/Stripe-live_money-635BFF?style=flat-square&logo=stripe&logoColor=white" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/deploy-blue%2Fgreen-2496ED?style=flat-square&logo=docker&logoColor=white" />
  <img src="https://img.shields.io/badge/registry-ghcr.io-181717?style=flat-square&logo=github&logoColor=white" />
  <img src="https://img.shields.io/badge/edge-Traefik-24A1C1?style=flat-square&logo=traefikproxy&logoColor=white" />
  <img src="https://img.shields.io/badge/PDFs-Puppeteer_pool-40B5A4?style=flat-square&logo=puppeteer&logoColor=white" />
  <img src="https://img.shields.io/badge/images-Cloudinary-3448C5?style=flat-square&logo=cloudinary&logoColor=white" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/routes-140-blue?style=flat-square" />
  <img src="https://img.shields.io/badge/modules-27-blue?style=flat-square" />
  <img src="https://img.shields.io/badge/controllers-15-blue?style=flat-square" />
  <img src="https://img.shields.io/badge/emails-EL_%7C_EN_%7C_DE-informational?style=flat-square" />
  <img src="https://img.shields.io/badge/tests-56_checks_%2B_e2e-success?style=flat-square" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/default_access-admin_only-important?style=flat-square" />
  <img src="https://img.shields.io/badge/nest_start-deceased-critical?style=flat-square" />
  <img src="https://img.shields.io/badge/ts--node-also_deceased-critical?style=flat-square" />
  <img src="https://img.shields.io/badge/license-not_MIT_actually-red?style=flat-square" />
  <img src="https://img.shields.io/badge/guests-real-success?style=flat-square" />
</p>

REST API for Asterias Homes, a seven apartment property in Koronisia, Arta. It
takes bookings, charges cards, emails guests in three languages, prints PDF
confirmations, and refuses to double sell the same room on the same night.

That last part sounds like table stakes. It took a while.

The property is small enough that there is no on call rotation and no staging
environment. There is one VPS, one Mongo cluster, and an owner who notices
within the hour when something is wrong. Keep that in mind before you push.

---

## Stack

| Layer | What it actually is |
|---|---|
| Framework | NestJS 12 |
| Language | TypeScript 7, strict, compiled by the `tsc` binary and nothing else |
| Runtime | Node 26 in the image. `engines` still says 18, which is optimism about the past |
| Package manager | pnpm 12. `pnpm-workspace.yaml` carries `allowBuilds`, and pnpm 11 and up refuse install scripts without it |
| Database | MongoDB via Mongoose 9, every model registered once in `database/persistence.module.ts` |
| Auth | Passport, local plus JWT. Every route is admin only unless it says otherwise |
| Rate limiting | `@nestjs/throttler`, two tiers, actually bound as a global guard |
| Payments | Stripe 23, API version pinned to `2026-11-18.endive`, card and cash on arrival |
| Email | Nodemailer over SMTP, templates in Greek, English and German |
| Images | Cloudinary |
| PDF | Puppeteer against the distro Chromium, through a bounded browser pool |
| Scheduling | `@nestjs/schedule` only |
| Channels | Booking.com webhook ingestion. Inbound only |
| Compression | Not in Nest. Traefik gzips the JSON at the edge |
| API docs | Swagger at `/api/docs`, development only |

Two things this table has been accused of containing, so to be explicit:

**There is no iCal export.** Not a broken one, not a disabled one. No code.
`ICAL_EXPORT_TOKEN` still sits in `.env.production.example` guarding an
endpoint that was never written. **There is no channel manager API** either.
Booking.com can push to us and that is the whole of it. The leftover channel
configuration was deleted, so even the ghost is gone.

---

## The response envelope

Every successful response is wrapped by a global interceptor:

```json
{
  "statusCode": 200,
  "message": "Success",
  "data": { "the thing you actually wanted": true },
  "timestamp": "2026-11-30T12:00:00.000Z"
}
```

Your payload is under `data`. Always. This has cost more frontend debugging
hours than any other single line in the codebase, because a `fetch().then(r =>
r.json())` that forgets to unwrap gets an object that is truthy, has the right
shape at a glance, and is wrong. See
[`src/common/interceptors/transform.interceptor.ts`](src/common/interceptors/transform.interceptor.ts).

Errors go through [`http-exception.filter.ts`](src/common/filters/http-exception.filter.ts)
and do not wear the same envelope. Enjoy.

---

## Access: closed unless opened

[`DefaultAccessGuard`](src/auth/guards/default-access.guard.ts) is bound as an
`APP_GUARD`, which means a new route is admin only the moment it exists. To
let anyone else in, you have to say so on the handler or the controller:

| Decorator | Who gets in |
|---|---|
| none | A logged in user whose role is admin. The default |
| `@Authenticated()` | Any logged in user |
| `@Public()` | Anyone on the internet |

Both live in [`src/auth/decorators/access.decorator.ts`](src/auth/decorators/access.decorator.ts).

This exists because the old arrangement was the other way round: routes were
open, and each one had to remember to ask for a guard. Several did not
remember, in production, which is how `scripts/verify-auth-guards.js` came to
exist. Forgetting a decorator now gives you a 403 in development instead of a
data leak in production, which is the correct direction for a mistake to fail.

The global guard runs the JWT strategy first. `JwtAuthGuard` used to run it
again on routes that also listed it, so one admin request could verify the
same token and read the same user from Mongo two or three times. It now
returns early when `request.user` is already set. Same answer, one lookup.

The old `API_KEY` guard is gone. The variable is still in
`.env.production.example`, protecting nothing, out of habit.

There is also a global `MaintenanceModeGuard`. When the `maintenanceMode`
setting is on it stops guest facing writes, all of them, including the booking
route somebody adds next year without knowing it exists.

---

## Local development

### Prerequisites

- Node 26. The image runs it, so should you
- pnpm 12 (`npm i -g pnpm@12`). There is a `package-lock.json` in here too. Ignore it, `pnpm-lock.yaml` is the real one
- MongoDB, local or an Atlas connection string

### Setup

```bash
git clone https://github.com/konstantinos193/asterias-backend.git
cd asterias-backend
pnpm install
cp .env.example .env
```

Use `.env.example` for local work. `.env.production.example` is the production
shape, points at `asteriashome.gr`, and is not what you want on a laptop.

### Running it

```bash
pnpm build
node dist/main.js
```

Yes, that is the dev loop. No watcher. Here is why.

`pnpm dev`, `pnpm start` and `pnpm start:dev` all call `nest start`, which dies
immediately:

```
Error  The installed TypeScript version (7.0.2) does not expose the programmatic
compiler API that the Nest CLI requires. TypeScript 7.0 ships the "tsc"
executable only; the compiler API is expected to return in 7.1.
```

`pnpm seed` goes through `ts-node` and dies of the same wound, less politely,
when it reaches for a compiler API that is not there.

So: anything that drives the compiler through its API is dead here until
TypeScript 7.1 lands, and anything that shells out to `tsc` is fine. `pnpm
build` is [`scripts/build.js`](scripts/build.js), which wipes `dist/` and runs
the `tsc` binary straight out of `node_modules`. Seeding is `node dist/seed.js`
after a build. The broken scripts are still in `package.json` because removing
them would be an admission.

The boot validates the environment before anything else is constructed (see
below), so if it refuses to start, read the first lines of output. It tells
you exactly which variable it wants.

Once it is up:

| What | Where |
|---|---|
| API | `http://localhost:5000/api` |
| Liveness | `http://localhost:5000/health` |
| Swagger | `http://localhost:5000/api/docs` |
| Landing page | `http://localhost:5000/` |

Swagger is mounted only when `NODE_ENV !== 'production'`, so do not go looking
for it on the live host. That was deliberate.

### Tests

There are tests now. Real ones. This is a new sentence for this README.

```bash
pnpm test        # builds, then 56 node:test checks across four suites
pnpm test:e2e    # builds, then boots every feature module over HTTP
pnpm test:auth   # just the guard suite
pnpm audit:endpoints   # reflects over dist, prints every route and its guards
node --test scripts/verify-calendar-range.js   # not in pnpm test, run it by hand
```

`pnpm test` runs `verify-pricing`, `verify-availability`, `verify-auth-guards`
and `verify-architecture`, all against the compiled `dist/`, precisely so they
need no TypeScript toolchain. `pretest` builds first, so you cannot test stale
output by accident.

`test/api.e2e.js` boots the feature modules with Mongo and Stripe replaced by
doubles, then exercises the real guards, controllers, validation pipes,
interceptor and exception filter through supertest. Nothing in it can reach a
production service.

One catch. The guard suite imports modules that run the environment validator,
so without `MONGODB_URI` and `JWT_SECRET` in the environment it dies with an
unhandled rejection and reports the whole file as one failure. Any values will
do, nothing connects:

```bash
MONGODB_URI=mongodb://127.0.0.1:1/x JWT_SECRET=$(openssl rand -base64 32) pnpm test
```

Every case in those files is a bug that was live on the real site, charging real
guests the wrong amount, selling a room the owner had closed, or answering
admin questions for strangers. They are not hypotheticals and they are not
decorative.

The `jest` dependency is still installed. It has never run a test in this repo
and shows no sign of starting.

---

## Environment variables

Start from `.env.example`. [`src/config/env.validation.ts`](src/config/env.validation.ts)
checks them before any provider is built and stops the boot with one readable
list. A missing `MONGODB_URI` used to surface as a Mongoose timeout thirty
seconds in, and a missing Stripe key as a 500 on a guest's checkout. Neither
was a good way to find out.

### Required everywhere

| Variable | Notes |
|---|---|
| `MONGODB_URI` | Must start with `mongodb://` or `mongodb+srv://` |
| `JWT_SECRET` | At least 32 characters, enforced. A short secret signs and verifies perfectly well and is simply guessable. Generate with `openssl rand -base64 32` |

### Required when `NODE_ENV=production`

| Variable | Notes |
|---|---|
| `STRIPE_SECRET_KEY` | Live key. An `sk_test_` key in production is refused at boot, because otherwise every real booking quietly takes play money |
| `STRIPE_WEBHOOK_SECRET` | The signature is verified over the raw body, which is why `main.ts` boots with `rawBody: true` |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` | In development email logs instead of sending, so you can leave these out |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Image uploads |
| `FRONTEND_URL` | Used in email links |

### Optional, and worth knowing about

| Variable | Default | What it does |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `production` or `test`, and nothing else. Gates Swagger, CORS defaults and the validator above |
| `PORT` | `5000` | In Docker the container always listens on 5000 and the host maps 5010 or 5011 |
| `SMTP_PORT` | | With the other SMTP settings |
| `CORS_ORIGINS` | unset | Comma separated allowlist. Unset falls back to the two `asteriashome.gr` origins in production, or localhost 3000 and 3001 outside it. Localhost used to be trusted in production as well, which made any page that could reach a localhost origin a trusted caller against the live API |
| `RETURN_ORIGINS` | `CORS_ORIGINS` | Origins Stripe may send a guest back to after checkout. Production warns at boot if this or `CORS_ORIGINS` is unset |
| `TRUST_PROXY` | `1` | Hops to trust for `X-Forwarded-For`. Without it every request looks like it came from the proxy, so the rate limiter treats the entire internet as one client and a single attacker can lock out every guest at once |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | | Seed admin credentials. The seed aborts rather than invent a password |
| `BOOKINGCOM_WEBHOOK_SECRET` | unset | Shared secret on the Booking.com webhook |
| `NODE_ENABLE_MEMORY_MONITOR` | off | `true` turns on the heap logger. Always on in development, and nothing downstream acts on what it finds |
| `MEMORY_WARNING_THRESHOLD` | `500` | Megabytes before it starts complaining |
| `MEMORY_CHECK_INTERVAL` | `60000` | Milliseconds between checks |

The email service also still reads `EMAIL_USER`, `EMAIL_PASSWORD` and
`EMAIL_APP_PASSWORD`, the names from before a rename that was done halfway.
Gmail, if you use it, needs an app password, not the account password.

### Listed in the env examples but read by nothing

- `JWT_REFRESH_SECRET`, for the refresh token flow that was never built. Access tokens are all there is
- `ADMIN_NAME`, which the seed does not ask for
- `STRIPE_PUBLISHABLE_KEY`, which belongs to the frontend and has never been read here
- `ICAL_EXPORT_TOKEN` and `API_KEY`, in the production example only, guarding an endpoint that does not exist and a guard that was deleted

Leave them or delete them, but do not assume they protect anything.

---

## API surface

140 route handlers across 15 controllers and 27 modules. Everything is under
`/api` except the liveness probe and the landing page.

| Module | Base path | What lives there |
|---|---|---|
| Auth | `/api/auth` | Register, login, profile. Both rate limited, register the harder of the two |
| Rooms | `/api/rooms` | Public listing, quotes, and the `admin/*` subtree for blocks and pricing |
| Bookings | `/api/bookings` | Booking lifecycle, multi room bookings, room combination search |
| Payments | `/api/payments` | Stripe intents, checkout sessions, the webhook, refunds, cash on arrival requests |
| Availability | `/api/availability` | Per room, per date, monthly, calendar and overview reads, plus the booking rules checkout needs |
| Offers | `/api/offers` | Promotions, discount code validation |
| Reviews | `/api/reviews` | Guest reviews, Google import, featuring and responses |
| Contact | `/api/contact` | Contact form, capped at 3 per minute |
| PDF | `/api/pdf` | Puppeteer rendered booking confirmations |
| Images | `/api/images` | Cloudinary upload, fetch, delete. Not local storage, despite the folder name |
| Users | `/api/users` | User reads and last login bookkeeping |
| Admin | `/api/admin` | Dashboard, analytics, revenue, occupancy, bookings, rooms, offers, seasonal pricing, settings |
| Admin calendar | `/api/admin/calendar` | The booking grid: reservations, assignments, closures, rates, revisions |
| Booking.com | `/api/bookingcom-webhooks` | Inbound notifications only |
| Health | see below | |

### Health endpoints, and the prefix trap

`setGlobalPrefix('api', { exclude: ['health'] })` excludes exactly the string
`health`, not the subtree. The result is a split that surprises everyone once:

| Endpoint | Auth |
|---|---|
| `GET /health` | public, and deliberately boring |
| `GET /api/health/database` | admin only |
| `GET /api/health/stripe` | admin only |
| `GET /api/health/details` | admin only |

The three admin ones were public. `/health` reported uptime and a full memory
breakdown, which tells an attacker exactly when the process restarted and how it
is handling load. `/health/database` handed out the database host and name.
`/health/stripe` published the property's available and pending Stripe balance,
to anyone who asked, on an unauthenticated URL. That is the owner's cash
position. It is behind a guard now, and `/health` returns a status, a message
and a timestamp and nothing else. Health probes are also left out of the
request log, because the uptime monitor was writing most of it.

Note that `/api/health/details` still reports `version: '1.0.1'` while
`package.json` says `1.2.0`. Nobody has been brave enough to decide which one is
lying.

### Rate limiting

Two named tiers in `app.module.ts`: `default` at 100 requests per minute and
`strict` at 200 per 15 minutes. Sensitive routes ask for both tiers at once, so a
burst is capped per minute and a slow drip is capped over the longer window:

| Route | Per minute | Longer window |
|---|---|---|
| `POST /api/auth/register` | 3 | 10 per hour |
| `POST /api/auth/login` | 5 | 20 per 15 min |
| `POST /api/contact` | 3 | 10 per 15 min |
| `POST /api/offers/validate-code` | 10 | 40 per 15 min |
| `POST /api/payments/request-cash-booking` | 3 | 3 per 15 min |
| `GET /api/pdf/booking-confirmation/:id` | 3 | 15 per 15 min |
| Stripe intent and checkout session | 10 | 50 per 15 min |

Worth knowing: `ThrottlerModule.forRoot()` only configures this. For a long
time nothing bound `ThrottlerGuard` as an `APP_GUARD`, so every limit in the
codebase, including the one on login, was a comment with syntax highlighting.
The login endpoint accepted unlimited password guesses. The binding is in
`app.module.ts` now, next to the access guard and the maintenance guard. Do not
remove any of the three to "simplify the providers array".

### Input handling

`MongoSanitizePipe` runs before `ValidationPipe`, in that order, on purpose. The
validator can only whitelist DTO shaped input, so handlers with an untyped body
or query were taking raw Mongo operators. The sanitizer refuses them first,
typed or not. Every response also carries `X-Robots-Tag: noindex, nofollow`,
because an API showing up in Google results helps nobody.

---

## Deployment

Push to `main`, and [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)
does the rest. Two jobs.

### Build, on the runner

1. Restore the pnpm store from `actions/cache`, keyed on the lockfile. A changed
   lockfile restores the closest older store and downloads only the difference
2. Run [`.github/ci/build.sh`](.github/ci/build.sh) inside `node:26-slim`:
   install pnpm 12, `pnpm install --frozen-lockfile`, `pnpm build`. Same image,
   same pnpm, same flags as the Dockerfile's builder stage, but with a warm store
3. Package [`Dockerfile.ci`](Dockerfile.ci), which copies the prebuilt `dist/`
   and `public/` and installs production dependencies inside the image
4. Push to `ghcr.io/konstantinos193/asterias-backend`, tagged with the run
   number plus `latest`

Step 3 installs dependencies in the image rather than copying them from the
runner on purpose. That layer depends only on the manifest and the lockfile,
so the buildx cache keeps its digest identical between deploys and the VPS
skips pulling it. A `node_modules` built on the runner would be a fresh 200 MB
layer on every single deploy. The Chromium layer is cached the same way.

[`Dockerfile`](Dockerfile) is still the file for a self contained local
`docker build`. The two must be kept in step, and the header of `Dockerfile.ci`
says so in case you forget.

The push runs twice if it has to. ghcr intermittently answers a blob HEAD during
layer push with a bare 403, minutes after the same layers pushed cleanly with
the same token. It is registry side, there is no fix on our end, and the retry
costs seconds because the builder still holds every layer.

### Deploy, on the VPS

SSH in, `git reset --hard origin/main`, then
[`scripts/deploy.sh <image>`](scripts/deploy.sh). Nothing compiles on the box
any more. It is a pull and a cutover:

1. Take a `flock` on `/var/lock/asterias-deploy.lock`. GitHub's concurrency
   group queues workflow runs, but not a manual deploy from someone's shell, and
   two overlapping cutovers will fight over the proxy config. The site deploy
   takes the same lock, so an API deploy and a site deploy wait for each other
2. Read `.active-color`, pick the idle one. Blue is port 5010, green is 5011
3. Check for 2.5 GB of free disk before pulling. If there is less, reclaim, and
   if there is still less, refuse and stay on the current colour. The image
   unpacks to about 1.6 GB on a 23 GB disk shared with three other projects,
   and on 24/9/2026 a pull onto a nearly full disk took a neighbour's database
   down with it
4. Pull the image, three attempts with backoff. If it cannot pull, stay put and
   exit non zero
5. Retag it locally and `docker compose --profile <colour> up -d`
6. Poll `127.0.0.1:<port>/health` for up to 120 seconds. If it never comes up,
   dump the container logs, tear the new colour down, stay where we are
7. Repoint the edge proxy, then request `https://api.asteriashome.gr/health`
   through it and insist on a real 200. Not `curl -f`, which counts the
   proxy's 301 to https as success and once passed without reaching a
   container at all
8. Write the new colour to `.active-color`, stop the old container
9. Prune old image tags, keeping the newest three by default, so a rollback is
   one retag

Deploys never cancel in flight. A cancel can land after the old container is
stopped and before the proxy is repointed, which serves 502s to real guests
until a human notices.

### The edge is Traefik

That VPS runs four unrelated projects behind one `:80` and `:443`, and Traefik
owns both. The system nginx is still installed, stopped and disabled. The
config lives in this repo under [`traefik/`](traefik/), and the deploy's
`git reset` is what puts a change on the box. Traefik's file provider watches
the directory and reloads on write, so there is no restart step.

`deploy.sh` decides which proxy is live by asking who holds port 443, not by
asking whether a Traefik container exists. Traefik ran staged on side ports
for weeks before the switch, and "is it running" would have reconfigured a
proxy nobody was talking to. The nginx path is kept so a rollback of the
conversion still deploys.

The Traefik path writes `traefik/dynamic/services-asterias.yml` to a temp file
and `mv`s it into place, because a partial write would be read mid save. There
is no `traefik -t` and no reload signal, and a malformed file is rejected
silently while the old config keeps serving, so the check afterwards is the
health probe through the proxy, not a syntax check. If the probe fails the old
file goes back.

The API router gzips responses through a `compress` middleware. Nest sends
JSON uncompressed, the homepage fetches about 28 KB of rooms from the browser,
and Lighthouse flagged it as the one uncompressed response on the page. PDF
routes get their own router with tighter caps, because each one forks a
Chromium.

Read [`traefik/README.md`](traefik/README.md) before touching any of it. It is
a whole box conversion with CrowdSec in the middle, and the traps are documented
there. One open item that lives outside this repo: certbot renewal for
`asteriashome.gr` is still configured with the nginx authenticator, which
cannot work with nginx stopped. The certificate expires on 6/2/2027. Fix it
before then, not on 6/2/2027.

### GitHub secrets

| Secret | Value |
|---|---|
| `VPS_HOST` | VPS address |
| `VPS_USER` | SSH user |
| `VPS_SSH_KEY` | SSH private key, ed25519 |

Registry auth uses the workflow's own `GITHUB_TOKEN`. Nothing to configure.

### On the VPS

The repo lives at `/root/asterias-backend` and the containers read
`.env.production` from there, via `env_file` in
[`docker-compose.yml`](docker-compose.yml). That file is not in git and is not
in any example. If you rotate a secret, rotate it there, then deploy, because
nothing reloads env on its own. The validator will at least tell you at boot if
you got it wrong.

---

## Project structure

```
src/
├── main.ts                  # Bootstrap: helmet, CORS, trust proxy, pipes, prefix, Swagger
├── app.module.ts            # Root module. The three APP_GUARD bindings live here
├── seed.ts                  # Super admin seed. Run the compiled dist/seed.js
├── config/                  # env.validation.ts, the boot time gatekeeper
├── admin/                   # Dashboard, settings, and the reporting service
├── admin-calendar/          # The booking grid: reservations, closures, rates, revisions
├── auth/                    # Strategies, guards, and the access decorators
├── availability/            # The single availability engine and its rules
├── pricing/                 # PricingService. The only thing allowed to price a stay
├── bookings/                # Booking lifecycle, multi room search, domain/BookingWriter
├── payments/                # Stripe intents, sessions, webhook, refunds, cash bookings
├── stripe/                  # One global Stripe client, API version pinned
├── offers/                  # Promotions and discount codes
├── bookingcom-webhook/      # Inbound Booking.com notifications
├── rooms/                   # Room CRUD, blocks, quotes
├── reviews/                 # Guest reviews and Google import
├── contact/                 # Contact form
├── users/                   # User reads
├── email/                   # Nodemailer service
├── translations/            # Email copy in Greek, English and German
├── pdf/                     # Puppeteer confirmations and the browser pool
├── images/                  # Cloudinary upload and delete
├── cloudinary/              # Cloudinary client
├── settings/                # Settings service, served through /api/admin/settings
├── scheduled-tasks/         # Cron jobs
├── health/                  # Liveness plus the admin only detail endpoints
├── database/                # Mongoose connection and the shared persistence module
├── models/                  # Mongoose schemas, all TypeScript now
├── common/                  # Filter, interceptor, pipes, enums, limits, booking numbers
└── utils/                   # The memory monitor, and nothing else
```

The JavaScript era is over. `Booking.js`, the loose `.js` files in `utils/` and
`translations/`, the keep alive pinger that spent its retirement calling a
Render URL nobody had used in a long time, the nginx templates and the review seed
data were all deleted. If you find a `.js` file under `src/`, someone brought it
back.

### Where the rules live

- `PricingService` is the only thing allowed to work out what a stay costs
- `availability/` is the only thing allowed to say whether a room is free
- `bookings/domain/` holds `BookingWriter`, the only thing allowed to insert a
  booking. Direct, grouped, paid, cash and Booking.com bookings all go through
  it, and it keeps track of whether the price was quoted, negotiated or already
  paid
- `common/booking-number/` hands out direct booking numbers from an atomic
  yearly counter, so two guests checking out in the same second do not share one
- `common/enums.ts` and `common/limits.ts` hold the statuses, roles, sources and
  caps that schemas, DTOs and services used to each spell their own way

### Scheduled tasks

All in [`scheduled-tasks.service.ts`](src/scheduled-tasks/scheduled-tasks.service.ts),
all through `@nestjs/schedule`:

| Schedule | Job |
|---|---|
| Hourly | `handleArrivalReminders` |
| Hourly | `handlePostCheckoutEmails` |
| Every 30 minutes | `handleSystemHealthCheck` |
| 09:00 and 18:00 daily | `handleInventoryChecks`, which alerts on low availability |
| Midnight daily | `handleDailyCleanup`, which clears notification flags |
| 30 seconds after boot | `handleInitialChecks`, a one shot `@Timeout` |

There is also `runTaskManually(taskName)` plus `triggerReminderCheck` and
`triggerInventoryCheck`, for when you need a job to run now and do not want to
wait for the hour to turn. The jobs honour the notification switches in the
admin settings, so turning reminders off actually turns them off.

They start themselves in `onModuleInit` and stop in `onModuleDestroy`, which
`app.close()` runs on `SIGTERM` and `SIGINT`. They used to need a
`startTasks()` call from `main.ts`, and reordering that function silently
disabled all five cron jobs. Stopping cleanly matters too: a blue/green cutover
must not leave two processes sending the same reminder email to the same guest.
Twice.

---

## Things that will bite you

In rough order of how much time each one has cost someone.

**The `data` wrapper.** Covered above. Unwrap it.

**A new route is admin only.** If your public endpoint answers 403, you forgot
`@Public()`. This is the system working.

**`nest` and `ts-node` are both out of action.** Build, then run `dist`.

**`pnpm test` without `MONGODB_URI` and `JWT_SECRET`** reports one mysterious
file level failure. Set them to anything.

**Do not kill node by image name.** On the dev machine this repo shares a box
with several other Node projects. `taskkill /im node.exe` takes down whatever
else was running, including the thing you were about to compare against. Find
the PID holding the port and kill that one.

**`t()` returns the key on a miss.** On the frontend, a missing translation
key comes back as the key itself, which is a truthy string, so
`t(key) || "fallback"` never reaches the fallback. Mentioned here because the
email translations in `src/translations/` feed the same habit.

**Stripe webhooks need the raw bytes.** The app boots with `rawBody: true` for
exactly this. Any middleware that consumes or re transforms the body before the
webhook handler breaks signature verification, and it breaks it silently in the
sense that every event starts returning 400 and payments stop being confirmed.

**The Stripe API version is pinned.** It moves together with the SDK, in
`src/stripe/stripe.module.ts`. Bump one without the other and the types and
the wire format disagree in ways that only show up on a real payment.

**Two env files, two different worlds.** `.env.production.example` carries the
production origins and production shaped values. It is not a local template.

**The seed script will not invent an admin password.** It aborts without
`ADMIN_PASSWORD`. This is on purpose.

---

## Conventions

- `PricingService` is the only thing allowed to work out what a stay costs.
  Nothing else multiplies nights by `room.price`. The reason is in
  `scripts/verify-pricing.js`: two code paths once disagreed, so the search
  showed one number and checkout charged another, and separately VAT was being
  added on top of rates that already included it
- There is one availability engine, in `src/availability/`. The guest date
  picker, the room listing, the booking time guard and the admin grid all read
  it. They used to each have their own opinion, which is how the owner closed an
  apartment, watched the admin calendar go grey, and found the public site still
  selling those nights
- Every booking is written by `BookingWriter`. Every booking number comes from
  the counter
- Access is decided by decorators on the route. No decorator means admin only,
  and admin checks fail closed
- Email copy exists in Greek, English and German. If you touch one, touch all
  three
- No emoji in guest facing copy. The console logs are a different matter and
  that ship has sailed

---

## License

Not MIT. An earlier README said MIT and that was simply wrong.

This is commissioned work. The site and this API were built for the property by
**Adinfinity**, an advertising and digital agency in Arta operating since 2013,
which lists the project publicly as
[asterias-koronisia](https://adinfinity.gr/projects/asterias-koronisia) and
whose own footer reads "all rights reserved".

So: **proprietary, all rights reserved.** Not open source, no grant of reuse,
no redistribution. It runs one hotel, it contains that hotel's pricing logic and
operational detail, and there is nothing in here anyone would want to vendor
anyway.

There is no `LICENSE` file in the repo and `package.json` still declares
`"license": "MIT"`. Both should be corrected by whoever has the authority to say
so in writing, which is not this README.

- Agency: [adinfinity.gr](https://adinfinity.gr), info@adinfinity.gr
- Live site: [asteriashome.gr](https://asteriashome.gr)
- Frontend repo: [`../asterias-homes`](../asterias-homes)

---

Real guests, real cards, one server. Build before you run, run the tests before
you touch money, calendars or guards, and do not deploy on a Friday evening in
August.
