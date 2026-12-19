import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import type { Role } from '@/types/auth';
import {
  canRoleAccessPath,
  CHANGE_PASSWORD_PATH,
  getDefaultHomeRouteForRole,
} from '@/utils/roleRouting';

const COOKIE_TOKEN_KEY = 'cobi_access_token';
const COOKIE_ROLE_KEY = 'cobi_user_role';
const COOKIE_MUST_CHANGE_PASSWORD_KEY = 'cobi_must_change_password';

interface JwtPayload {
  sub?: string;
  email?: string;
  role?: Role;
  branchId?: string | null;
  mustChangePassword?: boolean;
  exp?: number;
}

function decodeJwt(token: string): JwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const jsonString = atob(base64);
    return JSON.parse(jsonString) as JwtPayload;
  } catch {
    return null;
  }
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const token = request.cookies.get(COOKIE_TOKEN_KEY)?.value;
  const roleCookie = request.cookies.get(COOKIE_ROLE_KEY)?.value as Role | undefined;
  const mustChangeCookie =
    request.cookies.get(COOKIE_MUST_CHANGE_PASSWORD_KEY)?.value === '1';

  const jwtPayload = token ? decodeJwt(token) : null;
  const isTokenExpired = jwtPayload?.exp ? jwtPayload.exp * 1000 < Date.now() : false;
  const isAuthenticated = Boolean(token && !isTokenExpired);
  const userRole = (isAuthenticated ? jwtPayload?.role || roleCookie : null) as Role | null;
  const mustChangePassword = Boolean(
    isAuthenticated && (mustChangeCookie || jwtPayload?.mustChangePassword)
  );

  // 0. Enforce mandatory first-time password change before accessing any other page
  if (isAuthenticated && mustChangePassword) {
    if (pathname !== CHANGE_PASSWORD_PATH) {
      return NextResponse.redirect(new URL(CHANGE_PASSWORD_PATH, request.url));
    }
    return NextResponse.next();
  }

  // 1. /change-password requires authentication
  if (pathname === CHANGE_PASSWORD_PATH) {
    if (!isAuthenticated) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  // 2. Protected portals (/admin, /manager, /staff) and /account
  const isPortalOrAccount =
    pathname.startsWith('/admin') ||
    pathname.startsWith('/manager') ||
    pathname.startsWith('/staff') ||
    pathname.startsWith('/account');

  if (isPortalOrAccount) {
    if (!isAuthenticated || !userRole) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(loginUrl);
    }

    const access = canRoleAccessPath(userRole, pathname, mustChangePassword);
    if (!access.allowed && access.redirectTo) {
      return NextResponse.redirect(new URL(access.redirectTo, request.url));
    }
    return NextResponse.next();
  }

  // 3. Authenticated users visiting /login or /register redirect to their role home
  if ((pathname === '/login' || pathname === '/register') && isAuthenticated && userRole) {
    return NextResponse.redirect(
      new URL(getDefaultHomeRouteForRole(userRole, mustChangePassword), request.url)
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map)$).*)',
  ],
};
