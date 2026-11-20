import { isAuthError } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import lunchPhoto from '../../../assets/campus-lunch.jpg';
import { getSupabaseClient, InvalidPasswordResetInput, verifyPasswordReset } from '../../lib/supabase';
import { Button } from '../../ui/Button';
import { colors } from '../../ui/theme';

type Mode = 'signIn' | 'signUp' | 'forgot' | 'recovery' | 'newPassword';

const screens = {
  signIn: { title: 'Welcome back', description: 'Sign in to order food for campus pickup.', submit: 'Sign in' },
  signUp: { title: 'Create your account', description: 'Use your email to start ordering at GIU Food Court.', submit: 'Create account' },
  forgot: { title: 'Forgot your password?', description: 'Enter the email address you use to sign in.', submit: 'Send reset email' },
  recovery: {
    title: 'Reset your password',
    description: 'Enter the code from your email. If the email has a Reset Password button, press and hold it, choose Copy Link, then paste the link here.',
    submit: 'Verify and continue',
  },
  newPassword: { title: 'Choose a new password', description: 'Use at least six characters.', submit: 'Update password' },
};

function authErrorMessage(error: unknown) {
  if (isAuthError(error)) {
    switch (error.code) {
      case 'invalid_credentials': return 'Check your email and password, then try again.';
      case 'email_not_confirmed': return 'Confirm your email before signing in.';
      case 'email_address_not_authorized': return 'This development project can only email approved addresses. Use an approved test account.';
      case 'over_email_send_rate_limit': return 'Too many emails were requested. Wait a little and try again.';
      case 'signup_disabled': return 'Account creation is currently unavailable.';
      case 'weak_password': return error.message;
      case 'same_password': return 'Choose a password different from your current password.';
      case 'user_already_exists': return 'An account already exists for this email. Try signing in.';
      case 'otp_expired': return 'This code or link is invalid, expired, or already used. Request a new reset email.';
      case 'session_not_found':
      case 'session_expired': return 'Your recovery session expired. Request a new reset email.';
    }
  }
  return 'Couldn’t complete the request. Check your connection and try again.';
}

function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <View style={styles.content}>
          <View style={styles.brand}>
            <View style={styles.brandMark} aria-hidden>
              <Text style={styles.brandInitials}>GIU</Text>
            </View>
            <Text style={styles.brandName}>GIU Food Court</Text>
          </View>
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function AuthLoadingScreen() {
  return (
    <AuthLayout>
      <View style={styles.loading}>
        <ActivityIndicator color={colors.forest} />
        <Text accessibilityLiveRegion="polite" style={styles.description}>Checking your session…</Text>
      </View>
    </AuthLayout>
  );
}

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetCodeOrLink, setResetCodeOrLink] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const recoveryAuth = useRef<SupabaseClient['auth'] | null>(null);
  const mounted = useRef(false);

  const releaseRecoverySession = useCallback(() => {
    const auth = recoveryAuth.current;
    recoveryAuth.current = null;
    if (auth) void auth.signOut({ scope: 'local' }).catch(() => undefined);
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      releaseRecoverySession();
    };
  }, [releaseRecoverySession]);

  function changeMode(next: Mode) {
    if (submitting.current) return;
    releaseRecoverySession();
    setMode(next);
    setError('');
    setMessage('');
    setPassword('');
    setResetCodeOrLink('');
    setShowPassword(false);
  }

  const hasEmail = mode !== 'newPassword';
  const hasPassword = mode === 'signIn' || mode === 'signUp' || mode === 'newPassword';
  const { title, description, submit: submitLabel } = screens[mode];

  async function submit() {
    if (submitting.current) return;
    setError('');
    setMessage('');

    const address = email.trim();
    if (hasEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError('Enter a valid email address.');
      return;
    }
    if (hasPassword && (mode === 'signIn' ? !password : password.length < 6)) {
      setError(mode === 'signIn' ? 'Enter your password.' : 'Choose a password with at least six characters.');
      return;
    }
    if (mode === 'recovery' && !resetCodeOrLink.trim()) {
      setError('Enter the code or paste the original reset link from your email.');
      return;
    }

    submitting.current = true;
    setBusy(true);
    try {
      if (mode === 'forgot') {
        const { error } = await getSupabaseClient().auth.resetPasswordForEmail(address);
        if (error) throw error;
        setMode('recovery');
        setMessage('If an account exists for this address, check your inbox for a reset email. Complete the reset on this screen.');
      } else if (mode === 'recovery') {
        const auth = await verifyPasswordReset(address, resetCodeOrLink);
        if (!mounted.current) {
          void auth.signOut({ scope: 'local' }).catch(() => undefined);
          return;
        }
        recoveryAuth.current = auth;
        setResetCodeOrLink('');
        setMode('newPassword');
      } else if (mode === 'newPassword') {
        if (!recoveryAuth.current) {
          setMode('forgot');
          setError('Request a new reset email to continue.');
          return;
        }
        const { error } = await recoveryAuth.current.updateUser({ password });
        if (error) throw error;
        releaseRecoverySession();
        setPassword('');
        setShowPassword(false);
        setMode('signIn');
        setMessage('Password updated. Sign in with your new password.');
      } else {
        const { auth } = getSupabaseClient();
        const credentials = { email: address, password };
        const result = mode === 'signUp' ? await auth.signUp(credentials) : await auth.signInWithPassword(credentials);
        if (result.error) throw result.error;
        if (mode === 'signUp' && !result.data.session) {
          setPassword('');
          setShowPassword(false);
          setMode('signIn');
          setMessage('Check your inbox and confirm your email, then sign in.');
        } else if (!result.data.session) {
          setError('Sign-in didn’t return a session. Try again.');
        }
      }
    } catch (failure) {
      setError(failure instanceof InvalidPasswordResetInput ? failure.message : authErrorMessage(failure));
    } finally {
      submitting.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <Image source={lunchPhoto} style={styles.hero} resizeMode="cover" accessible={false} />
      <View style={styles.form}>
        <View style={styles.intro}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <Text style={styles.description}>{description}</Text>
        </View>
        {hasEmail && (
          <View style={styles.field}>
            <Text style={styles.label}>Email address</Text>
            <TextInput
              accessibilityLabel="Email address"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              autoCorrect={false}
              editable={!busy}
              style={[styles.input, styles.fieldSurface]}
              value={email}
              onChangeText={setEmail}
            />
          </View>
        )}
        {hasPassword && (
          <View style={styles.field}>
            <Text style={styles.label}>{mode === 'newPassword' ? 'New password' : 'Password'}</Text>
            <View style={[styles.fieldSurface, styles.passwordField]}>
              <TextInput
                accessibilityLabel={mode === 'newPassword' ? 'New password' : 'Password'}
                autoCapitalize="none"
                autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
                autoCorrect={false}
                secureTextEntry={!showPassword}
                editable={!busy}
                returnKeyType="go"
                style={[styles.input, styles.passwordInput]}
                value={password}
                onChangeText={setPassword}
                onSubmitEditing={() => void submit()}
              />
              <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                disabled={busy} style={styles.visibility} onPress={() => setShowPassword((visible) => !visible)}>
                <Text style={styles.linkText}>{showPassword ? 'Hide' : 'Show'}</Text>
              </Pressable>
            </View>
          </View>
        )}
        {mode === 'recovery' && (
          <View style={styles.field}>
            <Text style={styles.label}>Reset code or link</Text>
            <TextInput
              accessibilityLabel="Reset code or link"
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect={false}
              secureTextEntry
              editable={!busy}
              returnKeyType="go"
              style={[styles.input, styles.fieldSurface]}
              value={resetCodeOrLink}
              onChangeText={setResetCodeOrLink}
              onSubmitEditing={() => void submit()}
            />
          </View>
        )}
        {mode === 'signIn' && (
          <Pressable accessibilityRole="button" style={styles.forgot} disabled={busy} onPress={() => changeMode('forgot')}>
            <Text style={styles.linkText}>Forgot password?</Text>
          </Pressable>
        )}
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {!!message && <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>}
        <Button label={submitLabel} busy={busy} onPress={() => void submit()} />
        {mode === 'signIn' ? (
          <Button label="Create account" variant="secondary" disabled={busy} onPress={() => changeMode('signUp')} />
        ) : (
          <Button label="Back to sign in" variant="secondary" disabled={busy} onPress={() => changeMode('signIn')} />
        )}
        {mode === 'forgot' && (
          <Button label="I have a code or link" variant="secondary" disabled={busy} onPress={() => changeMode('recovery')} />
        )}
        {(mode === 'recovery' || mode === 'newPassword') && (
          <Button label="Request a new reset email" variant="secondary" disabled={busy} onPress={() => changeMode('forgot')} />
        )}
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 22 },
  content: { width: '100%', maxWidth: 460, gap: 14 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  brandMark: { minWidth: 44, minHeight: 42, justifyContent: 'center', alignItems: 'center', padding: 7, borderRadius: 13, backgroundColor: colors.forest },
  brandInitials: { color: colors.tint, fontWeight: '800', letterSpacing: 0.7 },
  brandName: { flexShrink: 1, color: colors.ink, fontWeight: '800', fontSize: 19 },
  hero: { width: '100%', height: 126, borderRadius: 21, backgroundColor: colors.tint },
  loading: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 18 },
  form: { gap: 12, padding: 18, borderWidth: 1, borderColor: colors.line, borderRadius: 21, backgroundColor: colors.paper },
  intro: { gap: 5, marginBottom: 3 },
  title: { color: colors.forest, fontSize: 30, fontWeight: '800', letterSpacing: -0.7 },
  description: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  field: { gap: 6 },
  label: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  fieldSurface: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.canvas },
  input: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 9, color: colors.ink, fontSize: 16 },
  passwordField: { flexDirection: 'row', alignItems: 'center' },
  passwordInput: { flex: 1 },
  visibility: { minHeight: 44, minWidth: 54, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8 },
  forgot: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center' },
  linkText: { color: colors.forest, fontWeight: '700', fontSize: 14 },
  message: { color: colors.forest, backgroundColor: colors.tint, padding: 10, borderRadius: 10, lineHeight: 20 },
  error: { color: '#863B2D', fontSize: 14, lineHeight: 20 },
});
