import { Eye, EyeOff } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { fonts, useTheme } from '@/lib/theme';
import { FadeSwap } from './motion';
import { Text } from './Text';

interface Props extends TextInputProps {
  label: string;
  error?: string;
  /** A positive note under the field, such as "Passwords match". */
  success?: string;
  password?: boolean;
}

export function TextField({ label, error, success, password = false, ...props }: Props) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const Toggle = visible ? EyeOff : Eye;
  return (
    <View style={{ gap: 7 }}>
      <Text variant="label" color="soft">
        {label}
      </Text>
      <View style={[styles.field, { backgroundColor: theme.well, borderColor: error ? theme.bad : success ? theme.good : focused ? theme.accent : theme.line }]}>
        <TextInput
          accessibilityLabel={label}
          cursorColor={theme.accent}
          selectionColor={theme.accent}
          underlineColorAndroid="transparent"
          secureTextEntry={password && !visible}
          {...props}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.input, { color: theme.ink }]}
        />
        {password && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
            hitSlop={14}
            onPress={() => setVisible(!visible)}
          >
            <Toggle size={20} color={theme.faint} />
          </Pressable>
        )}
      </View>
      {error ? (
        <FadeSwap key="error">
          <Text variant="small" color="bad" accessibilityLiveRegion="polite" role="alert">
            {error}
          </Text>
        </FadeSwap>
      ) : success ? (
        <FadeSwap key="success">
          <Text variant="small" color="good" accessibilityLiveRegion="polite">
            {success}
          </Text>
        </FadeSwap>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { height: 54, borderRadius: 16, borderWidth: 1, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, height: '100%', fontFamily: fonts.regular, fontSize: 16, padding: 0 },
});
