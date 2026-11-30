export class InvalidPasswordResetInput extends Error {}

export type RecoveryCredentials =
  | { email: string; token: string }
  | { token_hash: string };

export function parseRecoveryInput(email: string, codeOrLink: string, projectUrl: string): RecoveryCredentials {
  const value = codeOrLink.trim();
  if (!value) {
    throw new InvalidPasswordResetInput('Enter the reset code or paste the original Reset Password link from your email.');
  }

  if (/^\d+$/.test(value)) {
    if (value.length < 6 || value.length > 10) {
      throw new InvalidPasswordResetInput('Enter the full reset code from your email.');
    }
    return { email, token: value };
  }

  const invalidLink = 'Copy the original Reset Password link from your email. If you already opened it, request a new email.';
  let recoveryUrl: URL;
  try {
    recoveryUrl = new URL(value);
  } catch {
    throw new InvalidPasswordResetInput(invalidLink);
  }

  const tokenHash = recoveryUrl.searchParams.get('token');
  if (
    recoveryUrl.origin !== new URL(projectUrl).origin
    || recoveryUrl.pathname !== '/auth/v1/verify'
    || recoveryUrl.searchParams.get('type') !== 'recovery'
    || !tokenHash
  ) {
    throw new InvalidPasswordResetInput(invalidLink);
  }

  return { token_hash: tokenHash };
}
