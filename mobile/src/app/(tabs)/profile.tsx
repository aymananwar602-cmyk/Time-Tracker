import * as ImagePicker from 'expo-image-picker';
import { BellRing, Camera, LogOut } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Message';
import { Panel } from '@/components/Panel';
import { Screen, useScreenPadding } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Text } from '@/components/Text';
import { useUploadAvatar } from '@/lib/queries';
import { useReminderSwitch } from '@/lib/reminder-provider';
import { useMe, useSession } from '@/lib/session';
import { useTheme, useThemeChoice } from '@/lib/theme';

export default function ProfileScreen() {
  const theme = useTheme();
  const padding = useScreenPadding();
  const me = useMe();
  const { signOut } = useSession();
  const { choice, setChoice } = useThemeChoice();
  const upload = useUploadAvatar();
  const [reminders, setReminders] = useReminderSwitch();
  const [blocked, setBlocked] = useState(false);

  const choosePhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.6 });
    const uri = result.assets?.[0]?.uri;
    if (uri) upload.mutate(uri);
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={[styles.content, padding]}>
        <Text variant="title">Profile</Text>

        <Panel style={styles.person}>
          <Pressable accessibilityRole="button" accessibilityLabel="Change profile photo" disabled={upload.isPending} onPress={() => void choosePhoto()}>
            <Avatar name={me.name} url={me.avatarUrl} size={76} />
            <View style={[styles.camera, { backgroundColor: theme.action, borderColor: theme.canvas }]}>
              {upload.isPending ? <ActivityIndicator size="small" color={theme.onAction} /> : <Camera size={15} color={theme.onAction} />}
            </View>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text variant="heading" numberOfLines={2}>
              {me.name}
            </Text>
            <Text variant="label" color="soft" numberOfLines={1}>
              {me.email}
            </Text>
          </View>
        </Panel>
        {upload.error && <Notice text={upload.error.message} />}

        <Panel style={{ paddingVertical: 6 }}>
          <Row label="Role" value={me.role[0]!.toUpperCase() + me.role.slice(1)} />
          <Row label="Weekly target" value={`${me.weeklyTargetHours}h`} line />
          <Row label="Time zone" value={me.timezone.replace('_', ' ')} line />
        </Panel>

        <Panel style={{ gap: 12 }}>
          <View style={[styles.row, { paddingVertical: 0 }]}>
            <BellRing size={20} color={theme.accent} />
            <View style={{ flex: 1 }}>
              <Text variant="strong">Reminders</Text>
              <Text variant="small" color="soft">
                15 minutes before a shift, and when a break is due
              </Text>
            </View>
            <Switch
              accessibilityLabel="Reminders"
              value={reminders}
              onValueChange={(next) => void setReminders(next).then((allowed) => setBlocked(!allowed))}
              trackColor={{ true: theme.accent, false: theme.line }}
              thumbColor="#FFFFFF"
            />
          </View>
          {blocked && <Notice tone="warn" text="Notifications are blocked for this app. Allow them in your phone's settings, then try again." />}
        </Panel>

        <Panel style={{ gap: 12 }}>
          <Text variant="strong">Appearance</Text>
          <Segmented
            value={choice}
            onChange={setChoice}
            options={[
              { value: 'dark', label: 'Dark' },
              { value: 'light', label: 'Light' },
              { value: 'system', label: 'Like phone' },
            ]}
          />
        </Panel>

        <Button look="danger" icon={LogOut} label="Sign out" onPress={() => void signOut()} />
      </ScrollView>
    </Screen>
  );
}

function Row({ label, value, line = false }: { label: string; value: string; line?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.row, line && { borderTopWidth: 1, borderColor: theme.line }]}>
      <Text color="soft" style={{ flex: 1 }}>
        {label}
      </Text>
      <Text variant="strong">{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  camera: { position: 'absolute', right: -4, bottom: -2, width: 32, height: 32, borderRadius: 16, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
});
