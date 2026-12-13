'use server';
 
import { signIn, signUp } from '@/root/auth';
import { AuthError } from 'next-auth';

type CreateAccountState = {
  error?: string;
  success?: string;
}
 
function authErrorCode(error: unknown): string | undefined {
  if (!(error instanceof Error)) {
    return undefined;
  }

  if (error.message.includes("inactiveAccount")) {
    return "inactiveAccount";
  }

  if (error.message.includes("invalidCredentials")) {
    return "invalidCredentials";
  }

  return authErrorCode(error.cause);
}

export async function authenticate(
  prevState: string | undefined,
  formData: FormData,
) {
  try {
    await signIn('credentials', formData);
  } catch (error) {
    if (error instanceof AuthError) {
      return authErrorCode(error) ?? "invalidCredentials";
    }
    throw error;
  }
}

export async function createAccount(
  prevState: CreateAccountState | undefined,
  formData: FormData,
): Promise<CreateAccountState> {
    try {
      const result = await signUp(formData);

      if (typeof result == "string") {
        return { error: result };
      }

      return {
        success: 'accountCreated',
      };
  } catch (error) {
    if (error) {
      return { error: "registerError" };
    }
    throw error;
  }
}