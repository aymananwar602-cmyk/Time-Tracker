import { Text as NativeText, type TextProps, type TextStyle } from 'react-native';
import { fonts, useTheme, type Theme } from '@/lib/theme';

const variants = {
  title: { fontFamily: fonts.heavy, fontSize: 30, lineHeight: 36, letterSpacing: -0.6 },
  heading: { fontFamily: fonts.display, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  number: { fontFamily: fonts.heavy, fontSize: 24, lineHeight: 30, letterSpacing: -0.4 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23 },
  strong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 23 },
  label: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  small: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
} satisfies Record<string, TextStyle>;

interface Props extends TextProps {
  variant?: keyof typeof variants;
  color?: { [Key in keyof Theme]: Theme[Key] extends string ? Key : never }[keyof Theme];
}

export function Text({ variant = 'body', color = 'ink', style, ...props }: Props) {
  const theme = useTheme();
  return (
    // Text grows with the phone's setting, up to a size at which the layout still holds.
    <NativeText
      maxFontSizeMultiplier={1.4}
      {...props}
      style={[variants[variant], { color: theme[color], fontVariant: ['tabular-nums'] }, style]}
    />
  );
}
