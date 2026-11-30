import React, { useEffect, useRef } from 'react';
import {
  StyleSheet,
  Animated,
  Image,
} from 'react-native';
import * as SplashScreen from 'expo-splash-screen';

const SPLASH_BG_COLOR = '#EBFBF5';
const LOGO_ASPECT_RATIO = 987 / 1024;
const SPLASH_ASSET = require('../../assets/images/arovia-splash.png');

/**
 * Displays the exact Arovia splash logo on a matching soft mint/white background
 * and smoothly fades out once the app is ready.
 */
export default function AppSplashScreen({ isReady = true, onFinish }) {
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const finishTriggered = useRef(false);

  const handleLayout = () => {
    SplashScreen.hideAsync().catch(() => {});
  };

  useEffect(() => {
    if (!isReady || finishTriggered.current) return;

    // Fade out cleanly as soon as essential app state is ready (no long fixed delay)
    const timer = setTimeout(() => {
      if (finishTriggered.current) return;
      finishTriggered.current = true;

      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 220,
        useNativeDriver: true,
      }).start(() => {
        if (onFinish) onFinish();
      });
    }, 150);

    return () => clearTimeout(timer);
  }, [isReady, fadeAnim, onFinish]);

  return (
    <Animated.View
      onLayout={handleLayout}
      style={[styles.container, { opacity: fadeAnim }]}
      pointerEvents="auto"
    >
      <Image
        source={SPLASH_ASSET}
        style={styles.logo}
        resizeMode="contain"
        accessibilityLabel="Arovia Splash Logo"
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: SPLASH_BG_COLOR,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
  },
  logo: {
    width: '82%',
    maxWidth: 420,
    maxHeight: '78%',
    aspectRatio: LOGO_ASPECT_RATIO,
  },
});
