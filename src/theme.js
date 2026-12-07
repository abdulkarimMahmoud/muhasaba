import { useColorScheme } from 'react-native';
import { useStore } from './store';

export const LIGHT = {
  mode: 'light',
  bg: '#F5F0E6', // رق دافئ
  surface: '#FFFDF8',
  surfaceAlt: '#EFE8D8',
  border: '#E1D8C3',
  text: '#1E2B26',
  textSoft: '#5E6B64',
  textFaint: '#97A19A',
  primary: '#1F6B52', // أخضر عميق
  primarySoft: '#DCEBE3',
  onPrimary: '#FFFFFF',
  accent: '#B8862F', // ذهبي
  accentSoft: '#F3E6C6',
  danger: '#B3402F',
  heat: ['#EFE8D8', '#CFE3D8', '#9CC9B3', '#5FAA88', '#1F6B52'],
};

export const DARK = {
  mode: 'dark',
  bg: '#0E1614',
  surface: '#16211E',
  surfaceAlt: '#1D2B27',
  border: '#27382F',
  text: '#E9F0EB',
  textSoft: '#A5B5AC',
  textFaint: '#6F8077',
  primary: '#4FB48E',
  primarySoft: '#1E3A31',
  onPrimary: '#0B1512',
  accent: '#D9AE5A',
  accentSoft: '#3A311B',
  danger: '#E3705E',
  heat: ['#1D2B27', '#23443A', '#2D6652', '#3F8F72', '#4FB48E'],
};

export function useTheme() {
  const system = useColorScheme();
  const pref = useStore((s) => s.settings.theme);
  const mode = pref === 'auto' ? (system === 'dark' ? 'dark' : 'light') : pref;
  return mode === 'dark' ? DARK : LIGHT;
}

export const FONT = {
  regular: 'Cairo_400Regular',
  semi: 'Cairo_600SemiBold',
  bold: 'Cairo_700Bold',
  quran: 'Amiri_400Regular',
  quranBold: 'Amiri_700Bold',
};

export const RADIUS = { sm: 10, md: 16, lg: 22 };
