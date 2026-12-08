import { defineMiddleware } from 'astro:middleware';

// Glyphex is the only permitted third party. See src/lib/script-allowlist.ts
// and /privacy. Any addition to script-src or connect-src must be paired with
// an audit + copy update.
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://glyphex.io",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self' https://glyphex.io",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self' https://challenges.cloudflare.com",
].join('; ');

// Factory #446. Keep in sync with public/_headers.
const PERMISSIONS_POLICY =
  'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=(), browsing-topics=()';

// Factory #445. Canonical URLs end with a slash. Prebuilt pages served
// straight from Pages already 308 to the slash form, but the SSR catchalls
// (src/pages/n/[...rest].astro, src/pages/w/[...rest].astro) also answer the
// slashless form of prebuilt paths that fall outside _routes.json's 100-rule
// exclude list (e.g. /n/7, /w/cat), serving a 200 duplicate. Redirect those.
// A last segment with a letter-led extension (robots.txt, sitemap.xml) is a
// file, not a page; decimals like /n/2.5 are pages.
const FILE_LIKE = /\.[a-z][a-z0-9]{0,7}$/i;
function needsTrailingSlash(pathname: string): boolean {
  return pathname !== '/' && !pathname.endsWith('/') && !FILE_LIKE.test(pathname);
}

export const onRequest = defineMiddleware(async (context, next) => {
  // The auto-assigned *.pages.dev hostname is not the canonical site. Bots
  // (notably GPTBot on 2026-05-13) discover it and crawl the full /n/* corpus,
  // bypassing analytics on numlore.com. Send them away cheaply.
  const host = context.url.hostname;
  if (host.endsWith('.pages.dev')) {
    return new Response('Not found', {
      status: 404,
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'x-robots-tag': 'noindex, nofollow',
        'cache-control': 'public, max-age=86400',
      },
    });
  }

  // Every canonical, sitemap entry and internal link uses the trailing-slash
  // form, but the worker answered 200 on both forms for every page it handles
  // (all but the first 100 prebuilt paths, see _routes.json), and Google
  // picked the no-slash /n/90210 as canonical. One URL per page: redirect.
  // Extensions start with a letter, so decimals such as /n/2.5 still redirect.
  const { pathname, search } = context.url;
  if (
    (context.request.method === 'GET' || context.request.method === 'HEAD') &&
    !pathname.endsWith('/') &&
    !/\.[a-z][a-z0-9]*$/i.test(pathname)
  ) {
    return new Response(null, {
      status: 308,
      headers: { location: `${pathname}/${search}` },
    });
  }

  const response = await next();

  // Only at request time (locals.runtime is set by the Cloudflare adapter;
  // absent while prerendering), and only for real pages: 404s stay 404s.
  const isRequestTime = Boolean((context.locals as { runtime?: unknown }).runtime);
  const method = context.request.method;
  if (
    isRequestTime &&
    (method === 'GET' || method === 'HEAD') &&
    response.status === 200 &&
    needsTrailingSlash(context.url.pathname)
  ) {
    return new Response(null, {
      status: 308,
      headers: {
        location: `${context.url.pathname}/${context.url.search}`,
        'cache-control': 'public, max-age=86400',
      },
    });
  }

  response.headers.set('Referrer-Policy', 'same-origin');
  response.headers.set('Content-Security-Policy', CSP);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Permissions-Policy', PERMISSIONS_POLICY);
  response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  return response;
});
