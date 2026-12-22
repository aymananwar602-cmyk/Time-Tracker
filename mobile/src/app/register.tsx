import { Link, useRouter } from 'expo-router';
import { Check, Circle } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { AuthScreen } from '@/components/AuthScreen';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Message';
import { FadeSwap } from '@/components/motion';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { useSession } from '@/lib/session';
import { useTheme } from '@/lib/theme';
import { checkRegistration, matchState, passwordChecks, registrationRequest, type RegisterForm, type RegisterProblems } from '@/lib/validation';

export default function Register() {
  const router = useRouter();
  const theme = useTheme();
  const { register } = useSession();
  const [form, setForm] = useState<RegisterForm>({ name: '', email: '', password: '', confirmPassword: '' });
  // Problems of a field show once the person has left it, or after the first try to submit.
  const [touched, setTouched] = useState<Partial<Record<keyof RegisterForm, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [formProblem, setFormProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const problems: RegisterProblems = checkRegistration(form);
  const shown = (key: keyof RegisterForm) => (submitted || touched[key] ? problems[key] : undefined);
  const match = matchState(form.password, form.confirmPassword);
  const checks = passwordChecks(form.password);
  const valid = Object.keys(problems).length === 0;

  const set = (key: keyof RegisterForm) => (value: string) => setForm((old) => ({ ...old, [key]: value }));
  const leave = (key: keyof RegisterForm) => () => setTouched((old) => ({ ...old, [key]: true }));

  const submit = async () => {
    setSubmitted(true);
    if (!valid || busy) return;
    setBusy(true);
    setFormProblem(null);
    try {
      const { name, email, password } = registrationRequest(form);
      const signedIn = await register(name, email, password);
      if (!signedIn) setConfirm(true);
    } catch (error) {
      setFormProblem((error as Error).message);
    }
    setBusy(false);
  };

  if (confirm) {
    return (
      <AuthScreen title="Check your inbox" intro={`We sent a link to ${form.email.trim()}. Open it to confirm your account, then sign in.`}>
        <Button label="Go to sign in" onPress={() => router.replace('/login')} />
      </AuthScreen>
    );
  }
  return (
    <AuthScreen
      title="Create an account"
      intro="Your manager can plan shifts for you as soon as you are in."
      footer={
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
          <Text color="soft">Already registered?</Text>
          <Link href="/login" replace>
            <Text variant="strong" color="accent">
              Sign in
            </Text>
          </Link>
        </View>
      }
    >
      {formProblem && (
        <FadeSwap>
          <Notice text={formProblem} />
        </FadeSwap>
      )}
      <TextField label="Full name" value={form.name} onChangeText={set('name')} onEndEditing={leave('name')} error={shown('name')} autoComplete="name" textContentType="name" maxLength={80} />
      <TextField
        label="Email"
        value={form.email}
        onChangeText={set('email')}
        onEndEditing={leave('email')}
        error={shown('email')}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        keyboardType="email-address"
        textContentType="username"
      />
      <View style={{ gap: 10 }}>
        <TextField
          label="Password"
          password
          value={form.password}
          onChangeText={set('password')}
          onEndEditing={leave('password')}
          error={form.password ? undefined : shown('password')}
          autoComplete="new-password"
          textContentType="newPassword"
          maxLength={72}
        />
        {/* The rules fill in while typing, so a weak password never needs an error message. */}
        <View accessibilityLabel="Password rules" style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6 }}>
          {checks.map(({ label, met }) => (
            <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }} accessibilityLabel={`${label}: ${met ? 'done' : 'not yet'}`}>
              {met ? <Check size={14} color={theme.good} strokeWidth={3} /> : <Circle size={12} color={theme.faint} strokeWidth={2.4} />}
              <Text variant="small" color={met ? 'good' : (submitted || touched.password) ? 'warn' : 'faint'}>
                {label}
              </Text>
            </View>
          ))}
        </View>
      </View>
      <TextField
        label="Confirm password"
        password
        value={form.confirmPassword}
        onChangeText={set('confirmPassword')}
        onEndEditing={leave('confirmPassword')}
        error={match === 'mismatch' ? 'The passwords do not match.' : shown('confirmPassword')}
        success={match === 'match' && form.password ? 'Passwords match' : undefined}
        autoComplete="new-password"
        textContentType="newPassword"
        maxLength={72}
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />
      <Button label="Create account" busy={busy} disabled={!valid} hint={valid ? undefined : 'Fill in every field. The passwords must match.'} onPress={() => void submit()} />
    </AuthScreen>
  );
}
