import React, { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { View, ActivityIndicator, StyleSheet } from 'react-native';

import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ThemeModeProvider, useAppTheme } from '@/context/ThemeContext';
import { LanguageProvider } from '@/context/LanguageContext';
import { LocationProvider } from '@/context/LocationContext';
import { Palette } from '@/constants/theme';
import initI18n from '@/i18n/i18n';
import { I18nextProvider } from 'react-i18next';
import { i18n } from '@/i18n/i18n';
import AppSplashScreen from '@/components/AppSplashScreen';

SplashScreen.preventAutoHideAsync();

function RootNavigation({ onReady }: { onReady: () => void }) {
  const { isAuthenticated, loading } = useAuth();
  const theme = useAppTheme() as any;
  const colors = theme?.colors || { background: Palette.darkBg };
  const segments = useSegments();
  const router = useRouter();
  const initialRedirectDone = React.useRef(false);

  useEffect(() => {
    if (loading) return;
    onReady();

    const inAuthGroup = segments[0] === '(auth)';
    if (isAuthenticated && inAuthGroup && !initialRedirectDone.current) {
      initialRedirectDone.current = true;
      router.replace('/');
    }
  }, [isAuthenticated, loading, segments, onReady, router]);

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: '#EBFBF5' }]}>
        <ActivityIndicator size="large" color={Palette.primaryBlue} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="live-map" options={{ headerShown: false }} />
      <Stack.Screen name="symptoms" options={{ headerShown: false }} />
      <Stack.Screen name="hospitals" options={{ headerShown: false }} />
      <Stack.Screen name="hospital-details" options={{ headerShown: false }} />
      <Stack.Screen name="favorites" options={{ headerShown: false }} />
      <Stack.Screen name="notifications" options={{ headerShown: false }} />
      <Stack.Screen name="profile" options={{ headerShown: false }} />
      <Stack.Screen name="settings" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [i18nReady, setI18nReady] = useState(false);
  const [appReady, setAppReady] = useState(false);
  const [splashDone, setSplashDone] = useState(false);

  useEffect(() => {
    initI18n().then(() => setI18nReady(true));
  }, []);

  const handleReady = React.useCallback(() => {
    setAppReady(true);
  }, []);

  const handleSplashFinish = React.useCallback(() => {
    setSplashDone(true);
  }, []);

  return (
    <View style={styles.rootContainer}>
      {i18nReady ? (
        <I18nextProvider i18n={i18n}>
          <ThemeModeProvider>
            <LanguageProvider>
              <AuthProvider>
                <LocationProvider>
                  <RootNavigation onReady={handleReady} />
                </LocationProvider>
              </AuthProvider>
            </LanguageProvider>
          </ThemeModeProvider>
        </I18nextProvider>
      ) : null}

      {!splashDone && (
        <AppSplashScreen isReady={appReady} onFinish={handleSplashFinish} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: '#EBFBF5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
