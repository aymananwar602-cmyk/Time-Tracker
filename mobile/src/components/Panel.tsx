import { StyleSheet, View, type ViewProps } from 'react-native';
import { useTheme } from '@/lib/theme';

/** A translucent surface. The backdrop is already soft, so it needs no live blur to look like glass. */
export function Panel({ style, ...props }: ViewProps) {
  const theme = useTheme();
  return <View {...props} style={[styles.panel, { backgroundColor: theme.panel, borderColor: theme.line }, style]} />;
}

const styles = StyleSheet.create({ panel: { borderRadius: 22, borderWidth: 1, padding: 18 } });
