import type { NextAuthConfig } from 'next-auth';
 
export const authConfig = {
  pages: {
    signIn: '/login',
  },
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user;
      const isOnDashboard = nextUrl.pathname.startsWith('/dashboard');
      const isOnboarding = nextUrl.pathname.startsWith('/onboarding');
      const isConnect = nextUrl.pathname.startsWith('/connect');
      const isAsset = nextUrl.pathname.startsWith('/assets/');

      if (isOnboarding || isConnect) {
        if (isLoggedIn) return true;
        return false;
      }
      
      if (isOnDashboard) {
        if (isLoggedIn) return true;
        return false; // Redirect unauthenticated users to login page
      } else if (isLoggedIn && !isAsset) {
        return Response.redirect(new URL('/dashboard', nextUrl));
      }
      return true;
    },
  },
  providers: [],
} satisfies NextAuthConfig;