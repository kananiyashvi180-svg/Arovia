import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';

import en from './translations/en.json';
import gu from './translations/gu.json';
import hi from './translations/hi.json';

export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English', nativeLabel: 'English', flag: '🇬🇧' },
  { code: 'gu', label: 'Gujarati', nativeLabel: 'ગુજરાતી', flag: '🇮🇳' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', flag: '🇮🇳' },
];

export const LANGUAGE_STORAGE_KEY = '@arovia_language';

// Synchronously initialize with bundled resources so UI never blocks waiting on i18next boot
if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    compatibilityJSON: 'v3',
    resources: {
      en: { translation: en },
      gu: { translation: gu },
      hi: { translation: hi },
    },
    lng: 'en',
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
  });
}

export const getStoredLanguage = async () => {
  try {
    const entries = await AsyncStorage.multiGet([LANGUAGE_STORAGE_KEY, '@mediguide_language']);
    return entries[0]?.[1] || entries[1]?.[1] || 'en';
  } catch {
    return 'en';
  }
};

export const saveLanguage = async (lang) => {
  try {
    await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // fail silently
  }
};

const initI18n = async () => {
  const savedLang = await getStoredLanguage();
  if (savedLang && savedLang !== i18n.language) {
    await i18n.changeLanguage(savedLang);
  }
  return i18n;
};

export default initI18n;
export { i18n };
