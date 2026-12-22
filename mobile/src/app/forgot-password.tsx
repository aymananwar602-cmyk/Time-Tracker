import { useRouter } from 'expo-router';
import { useState } from 'react';
import { AuthScreen } from '@/components/AuthScreen';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Message';
import { TextField } from '@/components/TextField';
import { request } from '@/lib/request';

export default function ForgotPassword() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [result, setResult] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/login'));

  const submit = async () => {
    setBusy(true);
    try {
      const { message } = await request<{ message: string }>('/auth/forgot-password', { method: 'POST', body: { email: email.trim() } });
      setResult({ text: message, ok: true });
    } catch (error) {
      setResult({ text: (error as Error).message, ok: false });
    }
    setBusy(false);
  };

  return (
    <AuthScreen title="Reset your password" intro="Enter your email and we will send you a link to choose a new one.">
      {result && <Notice text={result.text} tone={result.ok ? 'good' : 'bad'} />}
      {!result?.ok && (
        <>
          <TextField label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" onSubmitEditing={() => void submit()} />
          <Button label="Send reset link" busy={busy} disabled={!email.trim()} onPress={() => void submit()} />
        </>
      )}
      <Button label="Back to sign in" look={result?.ok ? 'primary' : 'bare'} onPress={back} />
    </AuthScreen>
  );
}
