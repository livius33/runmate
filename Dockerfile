FROM node:22-alpine AS base

FROM base AS deps
RUN apk add --no-cache libc6-compat python3 make g++
WORKDIR /app
COPY package*.json ./
RUN npm ci

# One-shot migrations (drizzle-kit needs its config and the SQL, not the built app).
FROM deps AS migrate
COPY package.json drizzle.config.ts ./
COPY drizzle ./drizzle
COPY lib/db ./lib/db
CMD ["npx", "drizzle-kit", "migrate"]

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Read at build time: NEXT_PUBLIC_* is inlined, the marketing and legal pages are static. docker-compose.yml passes them
# from .env; they stay in this stage (the runner gets its environment when it starts). Never add a secret here.
ARG NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=""
ARG NEXT_PUBLIC_CLERK_SIGN_IN_URL="/sign-in"
ARG NEXT_PUBLIC_CLERK_SIGN_UP_URL="/sign-up"
ARG NEXT_PUBLIC_SITE_URL=""
ARG NEXT_PUBLIC_REPO_URL=""
ARG NEXT_PUBLIC_PADDLE_CLIENT_TOKEN=""
ARG APP_HOST=""
ARG SIGN_UP_OPEN=""
ARG ALLOWED_EMAILS=""
ARG BILLING_ENABLED=""
ARG LEGAL_NAME=""
ARG LEGAL_STREET=""
ARG LEGAL_CITY=""
ARG LEGAL_EMAIL=""
ARG LEGAL_PHONE=""
ARG LEGAL_PRIVACY_EMAIL=""
ARG LEGAL_VAT=""
ARG LEGAL_REGISTER=""
ARG LEGAL_AUTHORITY=""
ARG LEGAL_SOURCE_URL=""
ARG LEGAL_REVIEWED=""
ENV NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=$NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY \
    NEXT_PUBLIC_CLERK_SIGN_IN_URL=$NEXT_PUBLIC_CLERK_SIGN_IN_URL \
    NEXT_PUBLIC_CLERK_SIGN_UP_URL=$NEXT_PUBLIC_CLERK_SIGN_UP_URL \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_REPO_URL=$NEXT_PUBLIC_REPO_URL \
    NEXT_PUBLIC_PADDLE_CLIENT_TOKEN=$NEXT_PUBLIC_PADDLE_CLIENT_TOKEN \
    APP_HOST=$APP_HOST \
    SIGN_UP_OPEN=$SIGN_UP_OPEN \
    ALLOWED_EMAILS=$ALLOWED_EMAILS \
    BILLING_ENABLED=$BILLING_ENABLED \
    LEGAL_NAME=$LEGAL_NAME \
    LEGAL_STREET=$LEGAL_STREET \
    LEGAL_CITY=$LEGAL_CITY \
    LEGAL_EMAIL=$LEGAL_EMAIL \
    LEGAL_PHONE=$LEGAL_PHONE \
    LEGAL_PRIVACY_EMAIL=$LEGAL_PRIVACY_EMAIL \
    LEGAL_VAT=$LEGAL_VAT \
    LEGAL_REGISTER=$LEGAL_REGISTER \
    LEGAL_AUTHORITY=$LEGAL_AUTHORITY \
    LEGAL_SOURCE_URL=$LEGAL_SOURCE_URL \
    LEGAL_REVIEWED=$LEGAL_REVIEWED
ENV NEXT_OUTPUT=standalone
RUN npm run build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/methodologies ./methodologies
USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
CMD ["node", "server.js"]
