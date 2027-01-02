import { NextResponse, type NextRequest } from 'next/server';
import { customDomainRoute, customDomainSlug } from '@/lib/estimator/custom-domains';
import { updateSession } from '@/lib/supabase/middleware';

export async function middleware(request: NextRequest) {
  // A contractor's own domain (lib/estimator/custom-domains.ts): its estimator pages at the root, anonymous.
  const slug = customDomainSlug(request.headers.get('x-forwarded-host') ?? request.headers.get('host'));
  if (slug) {
    const route = customDomainRoute(slug, request.nextUrl.pathname);
    if (route.kind === 'pass') return NextResponse.next();
    const url = request.nextUrl.clone();
    url.pathname = route.path;
    if (route.kind === 'redirect') {
      url.search = '';
      return NextResponse.redirect(url, 308);
    }
    return NextResponse.rewrite(url);
  }
  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public image assets
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
