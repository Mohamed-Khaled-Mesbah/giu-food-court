import assert from 'node:assert/strict';
import test from 'node:test';

import { InvalidPasswordResetInput, parseRecoveryInput } from '../apps/dashboard/src/lib/recovery.ts';

const projectUrl = 'https://example-project.supabase.co';

test('parseRecoveryInput accepts valid 6 to 10 digit OTP codes', () => {
  assert.deepEqual(parseRecoveryInput('staff@giu.edu.eg', '123456', projectUrl), {
    email: 'staff@giu.edu.eg',
    token: '123456',
  });
  assert.deepEqual(parseRecoveryInput('staff@giu.edu.eg', '  12345678  ', projectUrl), {
    email: 'staff@giu.edu.eg',
    token: '12345678',
  });
  assert.throws(() => parseRecoveryInput('staff@giu.edu.eg', '12345', projectUrl), InvalidPasswordResetInput);
  assert.throws(() => parseRecoveryInput('staff@giu.edu.eg', '12345678901', projectUrl), InvalidPasswordResetInput);
  assert.throws(() => parseRecoveryInput('staff@giu.edu.eg', '   ', projectUrl), InvalidPasswordResetInput);
});

test('parseRecoveryInput validates Supabase recovery link origin, path, type, and token', () => {
  const validLink = `${projectUrl}/auth/v1/verify?token=pkce_abc123&type=recovery&redirect_to=http://localhost:3000`;
  assert.deepEqual(parseRecoveryInput('staff@giu.edu.eg', validLink, projectUrl), {
    token_hash: 'pkce_abc123',
  });

  assert.throws(
    () => parseRecoveryInput('staff@giu.edu.eg', 'https://evil.example/auth/v1/verify?token=abc&type=recovery', projectUrl),
    InvalidPasswordResetInput,
  );
  assert.throws(
    () => parseRecoveryInput('staff@giu.edu.eg', `${projectUrl}/auth/v1/verify?token=abc&type=signup`, projectUrl),
    InvalidPasswordResetInput,
  );
  assert.throws(
    () => parseRecoveryInput('staff@giu.edu.eg', `${projectUrl}/auth/v1/verify?type=recovery`, projectUrl),
    InvalidPasswordResetInput,
  );
  assert.throws(
    () => parseRecoveryInput('staff@giu.edu.eg', 'not-a-valid-link', projectUrl),
    InvalidPasswordResetInput,
  );
});
