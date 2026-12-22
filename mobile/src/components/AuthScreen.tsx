import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Dial } from './Dial';
import { Panel } from './Panel';
import { Screen } from './Screen';
import { Text } from './Text';

const HOUR = 3_600_000;
// A fixed example day for the decoration: 9:00 to 17:30 in Cairo, with a break at 13:00.
const NINE = Date.parse('2026-01-05T07:00:00Z');

export function AuthScreen({ title, intro, children, footer }: { title: string; intro: string; children: ReactNode; footer?: ReactNode }) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingTop: top + 32, paddingBottom: bottom + 24 }]}>
          <View style={styles.brand} aria-hidden>
            <Dial
              size={132}
              planned={[NINE, NINE + 8.5 * HOUR]}
              worked={[[NINE, NINE + 3.8 * HOUR], [NINE + 4.8 * HOUR, NINE + 7 * HOUR]]}
              now={NINE + 7 * HOUR}
            />
          </View>
          <View style={{ gap: 6 }}>
            <Text variant="title">{title}</Text>
            <Text color="soft">{intro}</Text>
          </View>
          <Panel style={{ gap: 18, padding: 20 }}>{children}</Panel>
          {footer}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 24, gap: 22 },
  brand: { alignItems: 'flex-start', marginLeft: -4 },
});
