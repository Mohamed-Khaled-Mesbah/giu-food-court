import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { ImageSourcePropType } from 'react-native';

import { colors } from './theme';

export function FoodPhoto({ source, size }: { source?: ImageSourcePropType; size: number }) {
  const [failed, setFailed] = useState(false);

  return (
    <View style={[styles.photo, { width: size, height: size }]}>
      {!source || failed
        ? <Text style={styles.fallback}>Photo unavailable</Text>
        : <Image source={source} accessible={false} style={styles.image} onError={() => setFailed(true)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { overflow: 'hidden', borderRadius: 12, backgroundColor: colors.tint, justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
  fallback: { color: colors.muted, fontSize: 11, textAlign: 'center' },
});
