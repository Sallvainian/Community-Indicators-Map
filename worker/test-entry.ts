import worker, { type Env } from './index';

// npm test runs the site through this file (see wrangler.test.jsonc). It answers
// for Google, GitHub and Apple, so the tests need no real account or key. The
// "code" each would hand back is simply the name of the made-up person.

const base64url = (text: string) =>
  btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

function idToken(issuer: string, audience: string, person: string) {
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: issuer,
    aud: audience,
    sub: person,
    email: `${person}@example.com`,
    email_verified: true,
    name: person,
    iat: now,
    exp: now + 3600,
  };
  return [{ alg: 'RS256', typ: 'JWT' }, claims].map((part) => base64url(JSON.stringify(part))).join('.') + '.test';
}

const realFetch = globalThis.fetch;
globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input as RequestInfo, init);
  const { host, pathname } = new URL(request.url);
  const form = async () => new URLSearchParams(await request.text());
  const token = { token_type: 'bearer', expires_in: 3600 };

  if (host === 'oauth2.googleapis.com') {
    const person = (await form()).get('code')!;
    return Response.json({ ...token, access_token: person, id_token: idToken('https://accounts.google.com', 'test-google', person) });
  }
  if (host === 'appleid.apple.com' && pathname === '/auth/token') {
    const sent = await form();
    if (sent.get('client_secret')?.split('.').length !== 3) return Response.json({ error: 'invalid_client' }, { status: 400 });
    const person = sent.get('code')!;
    return Response.json({ ...token, access_token: person, id_token: idToken('https://appleid.apple.com', 'test-apple', person) });
  }
  if (host === 'github.com') {
    return Response.json({ ...token, access_token: (await form()).get('code'), scope: 'read:user,user:email' });
  }
  if (host === 'api.github.com') {
    const person = request.headers.get('authorization')!.replace(/^Bearer /i, '');
    const email = `${person}@example.com`;
    return pathname === '/user/emails'
      ? Response.json([{ email, primary: true, verified: true, visibility: 'public' }])
      : Response.json({ id: person, login: person, name: person, email, avatar_url: '' });
  }
  return realFetch(request);
};

/** A throwaway key in the format Apple hands out. */
async function appleKey() {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const bytes = new Uint8Array((await crypto.subtle.exportKey('pkcs8', pair.privateKey)) as ArrayBuffer);
  return `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...bytes))}\n-----END PRIVATE KEY-----`;
}

let key: Promise<string> | undefined;
export default {
  async fetch(request, env) {
    return worker.fetch(request, { ...env, APPLE_PRIVATE_KEY: await (key ??= appleKey()) });
  },
  scheduled: worker.scheduled,
} satisfies ExportedHandler<Env>;
