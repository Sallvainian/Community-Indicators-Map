import { betterAuth } from 'better-auth';
import { importPKCS8, SignJWT } from 'jose';

// Answers every /api/ request: signing in, and each person's saved places.
// Everything else is a file in site/, which Cloudflare serves without this.

export interface Env {
  DB: D1Database;
  BETTER_AUTH_SECRET: string;
  // A sign-in button shows only when all the keys for it are set.
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  APPLE_CLIENT_ID?: string;
  APPLE_TEAM_ID?: string;
  APPLE_KEY_ID?: string;
  APPLE_PRIVATE_KEY?: string;
}

const MAX_PLACES = 100;
const KINDS = ['t', 'm', 'c', 's']; // small area, city, county, state, as in map.js

/** Apple takes a signed token instead of a fixed secret, good for six months at most. */
async function appleSecret(clientId: string, teamId: string, keyId: string, privateKey: string) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: keyId })
    .setIssuer(teamId)
    .setSubject(clientId)
    .setAudience('https://appleid.apple.com')
    .setIssuedAt(now)
    .setExpirationTime(now + 180 * 24 * 60 * 60)
    .sign(await importPKCS8(privateKey, 'ES256'));
}

function providers(env: Env) {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET } = env;
  const { APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY } = env;
  return {
    ...(GOOGLE_CLIENT_ID &&
      GOOGLE_CLIENT_SECRET && {
        google: {
          clientId: GOOGLE_CLIENT_ID,
          clientSecret: GOOGLE_CLIENT_SECRET,
          prompt: 'select_account' as const,
        },
      }),
    ...(GITHUB_CLIENT_ID &&
      GITHUB_CLIENT_SECRET && {
        github: { clientId: GITHUB_CLIENT_ID, clientSecret: GITHUB_CLIENT_SECRET },
      }),
    ...(APPLE_CLIENT_ID &&
      APPLE_TEAM_ID &&
      APPLE_KEY_ID &&
      APPLE_PRIVATE_KEY && {
        apple: async () => ({
          clientId: APPLE_CLIENT_ID,
          clientSecret: await appleSecret(APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY),
        }),
      }),
  };
}

function createAuth(env: Env, origin: string) {
  return betterAuth({
    baseURL: origin,
    secret: env.BETTER_AUTH_SECRET,
    database: env.DB,
    socialProviders: providers(env),
    trustedOrigins: ['https://appleid.apple.com'],
    account: { updateAccountOnSignIn: false },
    databaseHooks: {
      account: {
        create: {
          // These would let the site act at Google, GitHub or Apple as the
          // person. Nothing here needs that, so they are never kept.
          before: async (account) => ({
            data: { ...account, accessToken: null, refreshToken: null, idToken: null },
          }),
        },
      },
    },
    advanced: { ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] } },
  });
}

let cached: { origin: string; auth: ReturnType<typeof createAuth> } | undefined;
function authFor(env: Env, origin: string) {
  if (cached?.origin !== origin) cached = { origin, auth: createAuth(env, origin) };
  return cached.auth;
}

function json(body: unknown, status = 200, headers = new Headers()) {
  headers.set('content-type', 'application/json');
  headers.set('cache-control', 'private, no-store');
  return new Response(JSON.stringify(body), { status, headers });
}

/** The place a request asks to save, or null when any part of it is not usable. */
function readPlace(body: unknown) {
  if (typeof body !== 'object' || body === null) return null;
  const { kind, name, lng, lat } = body as Record<string, unknown>;
  if (typeof kind !== 'string' || !KINDS.includes(kind)) return null;
  if (typeof name !== 'string' || !name.trim() || name.length > 100) return null;
  if (typeof lng !== 'number' || Math.abs(lng) > 200) return null;
  if (typeof lat !== 'number' || Math.abs(lat) > 90) return null;
  return { kind, name: name.trim(), lng, lat };
}

export default {
  async fetch(request, env): Promise<Response> {
    const { origin, pathname } = new URL(request.url);
    if (!pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });

    const auth = authFor(env, origin);
    if (pathname.startsWith('/api/auth/')) return auth.handler(request);

    const { headers: renewed, response: session } = await auth.api.getSession({
      headers: request.headers,
      returnHeaders: true,
    });
    const user = session?.user;

    if (pathname === '/api/me' && request.method === 'GET') {
      // Passes on the renewed cookie, so people who keep visiting stay signed in.
      const headers = new Headers();
      for (const cookie of renewed?.getSetCookie() ?? []) headers.append('set-cookie', cookie);
      const places = user
        ? (
            await env.DB.prepare('SELECT id, kind, name, lng, lat FROM place WHERE userId = ? ORDER BY id')
              .bind(user.id)
              .all()
          ).results
        : [];
      return json(
        {
          providers: Object.keys(providers(env)),
          user: user ? { name: user.name, email: user.email } : null,
          places,
        },
        200,
        headers,
      );
    }

    const one = pathname.match(/^\/api\/places\/(\d+)$/);
    const adding = pathname === '/api/places' && request.method === 'POST';
    const removing = one && request.method === 'DELETE';
    if (!adding && !removing) return json({ error: 'Not found' }, 404);
    if (request.headers.get('origin') !== origin) return json({ error: 'Wrong site' }, 403);
    if (!user) return json({ error: 'Sign in first' }, 401);

    if (removing) {
      await env.DB.prepare('DELETE FROM place WHERE id = ? AND userId = ?').bind(Number(one[1]), user.id).run();
      return json({ ok: true });
    }

    const place = readPlace(await request.json().catch(() => null));
    if (!place) return json({ error: 'Not a place' }, 400);
    const row = await env.DB.prepare(
      `INSERT INTO place (userId, kind, name, lng, lat)
       SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT count(*) FROM place WHERE userId = ?1) < ?6
       RETURNING id, kind, name, lng, lat`,
    )
      .bind(user.id, place.kind, place.name, place.lng, place.lat, MAX_PLACES)
      .first();
    return row ? json(row, 201) : json({ error: 'Full' }, 409);
  },

  /** Once a day (wrangler.jsonc). Better Auth leaves sign-ins that have ended in the database, IP address and all. */
  async scheduled(controller, env) {
    const now = new Date(controller.scheduledTime).toISOString();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM session WHERE expiresAt < ?').bind(now),
      env.DB.prepare('DELETE FROM verification WHERE expiresAt < ?').bind(now),
    ]);
  },
} satisfies ExportedHandler<Env>;
