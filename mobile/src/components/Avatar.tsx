import { Image, View } from 'react-native';
import { Text } from './Text';

export function Avatar({ name, url, size }: { name: string; url: string | null; size: number }) {
  const shape = { width: size, height: size, borderRadius: size / 2 };
  if (url) return <Image source={{ uri: url }} style={shape} accessibilityIgnoresInvertColors />;
  const initials = name.split(' ').slice(0, 2).map((part) => part[0]).join('');
  return (
    <View style={[shape, { backgroundColor: '#2F4A63', alignItems: 'center', justifyContent: 'center' }]}>
      <Text variant="strong" maxFontSizeMultiplier={1} style={{ color: '#CFEAE0', fontSize: size * 0.36, lineHeight: size * 0.46 }}>
        {initials}
      </Text>
    </View>
  );
}
