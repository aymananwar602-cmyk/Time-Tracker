import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/lib/theme';
import { PressableScale } from './motion';
import { Text } from './Text';

interface Props {
  label: string;
  onPress(): void;
  look?: 'primary' | 'quiet' | 'bare' | 'danger';
  icon?: LucideIcon;
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Read out after the label, for example why the button is disabled. */
  hint?: string;
}

export function Button({ label, onPress, look = 'primary', icon: Icon, busy = false, disabled = false, style, hint }: Props) {
  const theme = useTheme();
  const [fill, edge, ink] = {
    primary: [theme.action, theme.action, theme.onAction],
    quiet: [theme.well, theme.line, theme.ink],
    bare: ['transparent', 'transparent', theme.accent],
    danger: [theme.badFill, 'transparent', theme.bad],
  }[look] as [string, string, string];

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: fill, borderColor: edge, opacity: disabled ? 0.45 : pressed ? 0.88 : 1 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={ink} /> : Icon && <Icon size={19} color={ink} strokeWidth={2.2} />}
      <Text variant="strong" style={{ color: ink }}>
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 52, borderRadius: 16, borderWidth: 1, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
});
