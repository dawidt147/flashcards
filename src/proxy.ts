import NextAuth from 'next-auth';
import { authConfig } from '@/root/auth.config';
 
const { auth } = NextAuth(authConfig);

export const proxy = auth;
 
export const config = {
  // https://nextjs.org/docs/app/api-reference/file-conventions/proxy#matcher
  matcher: ['/((?!api|_next/static|_next/image|sw\\.js|manifest\\.json|.*\\.(?:png|svg|ico)$).*)'],
};