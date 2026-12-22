import { Link } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { AuthScreen } from '@/components/AuthScreen';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Message';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { useSession } from '@/lib/session';

export default function Login() {
  const { signIn, notice } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!email.trim() || !password) return setProblem('Enter your email and password.');
    setBusy(true);
    setProblem(null);
    try {
      await signIn(email.trim(), password);
    } catch (error) {
      setProblem((error as Error).message);
      setBusy(false);
    }
  };

  return (
    <AuthScreen
      title="Time Tracker"
      intro="Sign in to clock in, take breaks and see your shifts."
      footer={
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
          <Text color="soft">New here?</Text>
          <Link href="/register" replace>
            <Text variant="strong" color="accent">
              Create an account
            </Text>
          </Link>
        </View>
      }
    >
      {(problem ?? notice) && <Notice text={(problem ?? notice)!} tone={problem ? 'bad' : 'warn'} />}
      {/*
        The inputs get a real native container of their own. Without it, iOS flattens the layout-only
        wrappers away and draws the focused input's border straight into the translucent card, where it
        showed above the card's edge. collapsable={false} keeps the container; the gap matches the card's.
      */}
      <View collapsable={false} style={{ gap: 18 }}>
        <TextField label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" textContentType="username" />
        <TextField label="Password" password value={password} onChangeText={setPassword} autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={() => void submit()} />
      </View>
      <Button label="Sign in" busy={busy} onPress={() => void submit()} />
      <Link href="/forgot-password" style={{ alignSelf: 'center', paddingVertical: 4 }}>
        <Text variant="label" color="accent">
          Forgot password
        </Text>
      </Link>
    </AuthScreen>
  );
}
