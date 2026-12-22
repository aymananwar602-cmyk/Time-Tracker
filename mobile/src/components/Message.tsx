import { CloudOff, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { Button } from './Button';
import { Text } from './Text';

export function Message({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text: string; action?: { label: string; onPress(): void } }) {
  const theme = useTheme();
  return (
    <View style={styles.box}>
      <View style={[styles.icon, { backgroundColor: theme.well }]}>
        <Icon size={26} color={theme.accent} />
      </View>
      <Text variant="heading" style={styles.center}>
        {title}
      </Text>
      <Text color="soft" style={styles.center}>
        {text}
      </Text>
      {action && <Button look="quiet" label={action.label} onPress={action.onPress} style={{ marginTop: 14 }} />}
    </View>
  );
}

export const LoadError = ({ error, retry }: { error: Error; retry(): void }) => (
  <Message icon={CloudOff} title="This could not be loaded" text={error.message} action={{ label: 'Try again', onPress: retry }} />
);

/** A problem with something the person just did. */
export function Notice({ text, tone = 'bad' }: { text: string; tone?: 'bad' | 'warn' | 'good' }) {
  const theme = useTheme();
  const [fill, ink] = { bad: [theme.badFill, 'bad'], warn: [theme.warnFill, 'warn'], good: [theme.goodFill, 'good'] }[tone] as [string, 'bad' | 'warn' | 'good'];
  return (
    <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={[styles.notice, { backgroundColor: fill }]}>
      <Text variant="label" color={ink}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24, gap: 6 },
  icon: { width: 60, height: 60, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  center: { textAlign: 'center' },
  notice: { borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12 },
});
