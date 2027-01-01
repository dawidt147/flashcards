import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import GoogleProvider from "next-auth/providers/google";
import { authConfig } from './auth.config';
import { z } from 'zod';
import bcrypt from 'bcrypt';
import cryptoRandomString from 'crypto-random-string';
import { SendWelcomeEmail } from '@/lib/emails';
import { WelcomeEmailProps } from '@/types/emails';
import { getOptionValue } from '@/lib/convex/options';
import {
  getUserByEmail,
  findUserByEmailOrUsername,
  createAccount,
  createPendingAccountWithActivation,
} from '@/lib/convex/users';
import { syncGoogleAvatar } from '@/lib/convex/avatars';

const API_ACTIVATE_ACCOUNT_SLUG = '/api/auth/activate/';

const errorCodes = {
  invalidCredentials: "invalidCredentials",
  inactiveAccount: "inactiveAccount",
  accountExists: "accountExists",
  signUpUnknown: "signUpUnknown",
}

function authError(message: string) {
  return new Error( JSON.stringify({ errors: message, status: false }));
}

function getActivationToken() {
  return cryptoRandomString({
    length: 20,
    type: 'url-safe',
  });
}

async function getActivationLink(token: string): Promise<string> {
  let url = await getOptionValue("siteUrl");
  const slug = API_ACTIVATE_ACCOUNT_SLUG;

  if (!url) {
    return "";
  }

  url = url.endsWith('/') ? url.slice(0, -1) : url;

  return url + slug + token;
}
 
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      async authorize(credentials) {
        const parsedCredentials = z
          .object({ email: z.email(), password: z.string().min(6) })
          .safeParse(credentials);
 
        if (parsedCredentials.success) {
          const { email, password } = parsedCredentials.data;
          const user = await getUserByEmail(email);

          if (!user) throw authError(errorCodes.invalidCredentials);
          if (user.status == 'pending') throw authError(errorCodes.inactiveAccount);

          const passwordsMatch = await bcrypt.compare(password, user.password);

          if (passwordsMatch) return user;
        }
        
        throw authError(errorCodes.invalidCredentials);
      },
    }),
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET
    })
  ],
  callbacks: {
    async signIn({ account, profile }): Promise<boolean | string> {
      if (account?.provider === "google") {
        if (!profile?.email || !profile?.email_verified) {
          return false;
        }

        const existingUser = await getUserByEmail(profile.email);
        const picture = typeof profile.picture === "string" ? profile.picture : null;

        if (!existingUser) {
          const saltRounds = 10;
          const status = "active";
          const source = account.provider;
          const userName = profile.email;
          const password = cryptoRandomString({
            length: 32,
            type: 'url-safe'
          });
          const hash = await bcrypt.hash(password, saltRounds);
          const userId = await createAccount(profile.email, userName, hash, status, source);

          if (userId) {
            if (picture) {
              await syncGoogleAvatar(userId, picture).catch(() => {});
            }
            return true;
          }

          return false;
        }

        if (existingUser.status === 'pending') {
          return '/login?activated=oauth-already-pending';
        }

        if (picture) {
          await syncGoogleAvatar(existingUser._id, picture).catch(() => {});
        }

        return true;
      }

      return true;
    },
  }
});

export const signUp = async (formData: FormData) => {
  const credentials = Object.fromEntries(formData);
  const parsedCredentials = z
  .object({ email: z.email(), userName: z.string().min(5), password: z.string().min(6) })
  .safeParse(credentials);

  if (parsedCredentials.success) {
    try {
      const { email, userName, password } = parsedCredentials.data;
      const user = await findUserByEmailOrUsername(email, userName);
  
      if (user) return errorCodes.accountExists;
  
      const saltRounds = 10;
      const status = "pending";
      const source = "credentials"
      const companyName = await getOptionValue("siteTitle") || "";
      const activationToken = getActivationToken();
      const activationLink = await getActivationLink(activationToken);
  
      if (!activationLink) return errorCodes.signUpUnknown;
  
      const hash = await bcrypt.hash(password, saltRounds);
      const userId = await createPendingAccountWithActivation(email, userName, hash, status, source, activationToken);
      const emailProps: WelcomeEmailProps = {
        email: email,
        userName: userName,
        company: companyName,
        activationLink: activationLink
      }
  
      if (userId) {
        try {
          await SendWelcomeEmail(emailProps);
        } catch (error) {
          console.warn(error);
        } finally {
          return true;
        }
      }

      return errorCodes.signUpUnknown;
    } catch (error) {
      console.error(error);
      return errorCodes.signUpUnknown;
    }
  }

  return errorCodes.invalidCredentials;
};
