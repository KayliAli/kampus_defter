import { StyleSheet } from 'react-native';

export type ThemeMode = 'light' | 'dark';

type ThemeColors = {
  primary: string;
  primaryAction: string;
  primaryAccent: string;
  primaryDark: string;
  primaryLight: string;
  border: string;
  borderStrong: string;
  bg: string;
  surface: string;
  headerSurface: string;
  tabBarSurface: string;
  navigationBorder: string;
  navigationHighlight: string;
  text: string;
  muted: string;
  warningBg: string;
  warningBorder: string;
  warningText: string;
  danger: string;
  dangerBg: string;
  success: string;
  successBg: string;
  inboxAccent: string;
  inboxAction: string;
  plannerAccent: string;
  plannerAction: string;
  notesAccent: string;
  notesAction: string;
  notesSoft: string;
  settingsAccent: string;
  settingsAction: string;
  homeSurface: string;
  plannerSurface: string;
  notesSurface: string;
  inboxSurface: string;
  settingsSurface: string;
  homeHeroBg: string;
  homeHeroEyebrow: string;
  homeHeroTitle: string;
  homeHeroSubtitle: string;
};

const PALETTES: Record<ThemeMode, ThemeColors> = {
  light: {
    primary: '#23418F',
    primaryAction: '#23418F',
    primaryAccent: '#23418F',
    primaryDark: '#193270',
    primaryLight: '#EAF0FC',
    border: '#DCE3EF',
    borderStrong: '#B5C1D5',
    bg: '#F5F7FB',
    surface: '#FFFFFF',
    headerSurface: '#F7F9FC',
    tabBarSurface: '#FFFFFF',
    navigationBorder: '#D9E1ED',
    navigationHighlight: '#E8EEF8',
    text: '#17233E',
    muted: '#66738A',
    warningBg: '#FFF4E0',
    warningBorder: '#E5B763',
    warningText: '#7A4E00',
    danger: '#B42318',
    dangerBg: '#FEF3F2',
    success: '#067647',
    successBg: '#ECFDF3',
    inboxAccent: '#4F46E5',
    inboxAction: '#4F46E5',
    plannerAccent: '#0F766E',
    plannerAction: '#0F766E',
    notesAccent: '#7C3AED',
    notesAction: '#7C3AED',
    notesSoft: '#F3E8FF',
    settingsAccent: '#475569',
    settingsAction: '#475569',
    homeSurface: '#F3F6FC',
    plannerSurface: '#EFF8F6',
    notesSurface: '#F7F3FD',
    inboxSurface: '#F2F3FF',
    settingsSurface: '#F3F5F8',
    homeHeroBg: '#193270',
    homeHeroEyebrow: '#A8D9D3',
    homeHeroTitle: '#FFFFFF',
    homeHeroSubtitle: '#D7E1F4',
  },
  dark: {
    primary: '#355AA8',
    primaryAction: '#355AA8',
    primaryAccent: '#9FB6FF',
    primaryDark: '#DFE7FA',
    primaryLight: '#2A3853',
    border: '#313D4D',
    borderStrong: '#4A5A70',
    bg: '#10151D',
    surface: '#1A222D',
    headerSurface: '#171F2B',
    tabBarSurface: '#141B25',
    navigationBorder: '#2D3949',
    navigationHighlight: '#26354A',
    text: '#E8EDF5',
    muted: '#A6B1C0',
    warningBg: '#392F1E',
    warningBorder: '#8C6D32',
    warningText: '#F5D589',
    danger: '#FF9A9A',
    dangerBg: '#3D262A',
    success: '#75DDB0',
    successBg: '#1C382D',
    inboxAccent: '#A5A0FF',
    inboxAction: '#4338CA',
    plannerAccent: '#56C7B9',
    plannerAction: '#0F766E',
    notesAccent: '#C4A5FF',
    notesAction: '#6D28D9',
    notesSoft: '#352747',
    settingsAccent: '#B3C0D1',
    settingsAction: '#475569',
    homeSurface: '#151D2C',
    plannerSurface: '#142321',
    notesSurface: '#211B2C',
    inboxSurface: '#1A1B2C',
    settingsSurface: '#191F28',
    homeHeroBg: '#202F4F',
    homeHeroEyebrow: '#71D4C7',
    homeHeroTitle: '#F7F9FD',
    homeHeroSubtitle: '#D2DBEA',
  },
};

export const COLORS: ThemeColors = { ...PALETTES.light };

function createUi(colors: ThemeColors, mode: ThemeMode) {
  return StyleSheet.create({
    page: {
      flex: 1,
      width: '100%',
      maxWidth: 520,
      alignSelf: 'center',
      padding: 24,
      gap: 14,
      justifyContent: 'center',
      backgroundColor: colors.bg,
    },
    scroll: { padding: 20, gap: 14, backgroundColor: colors.bg, flexGrow: 1 },
    title: { fontSize: 26, fontWeight: '700', color: colors.primaryDark },
    sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.primaryDark },
    subtitle: { fontSize: 13, color: colors.muted },
    input: {
      borderWidth: 1,
      borderColor: colors.borderStrong,
      borderRadius: 12,
      padding: 12,
      minHeight: 48,
      color: colors.text,
      backgroundColor: colors.surface,
    },
    passwordInput: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.borderStrong,
      borderRadius: 12,
      backgroundColor: colors.surface,
    },
    passwordTextInput: { flex: 1, paddingHorizontal: 12, paddingVertical: 12, color: colors.text },
    passwordVisibilityButton: { paddingHorizontal: 13, paddingVertical: 10 },
    button: {
      backgroundColor: colors.primaryAction,
      borderRadius: 12,
      padding: 14,
      alignItems: 'center',
    },
    buttonDisabled: { opacity: 0.6 },
    buttonText: { color: '#fff', fontWeight: '600', fontSize: 15 },
    outlineButton: {
      borderWidth: 1,
      borderColor: colors.primaryAccent,
      borderRadius: 12,
      padding: 11,
      alignItems: 'center',
      backgroundColor: colors.surface,
    },
    outlineButtonText: { color: colors.primaryAccent, fontWeight: '600', fontSize: 14 },
    dangerButton: {
      borderWidth: 1,
      borderColor: colors.danger,
      borderRadius: 10,
      padding: 11,
      alignItems: 'center',
      backgroundColor: colors.dangerBg,
    },
    dangerButtonText: { color: colors.danger, fontWeight: '600', fontSize: 14 },
    link: { color: colors.primaryAccent, textAlign: 'center', padding: 8, fontWeight: '500' },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 14,
      gap: 8,
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: mode === 'dark' ? 0.16 : 0.045,
      shadowRadius: 10,
      elevation: 2,
    },
    iconButton: {
      width: 42,
      height: 42,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 14,
      backgroundColor: colors.primaryLight,
    },
    homeHero: {
      padding: 20,
      gap: 7,
      borderRadius: 18,
      backgroundColor: colors.homeHeroBg,
    },
    homeHeroEyebrow: { color: colors.homeHeroEyebrow, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
    homeHeroTitle: { color: colors.homeHeroTitle, fontSize: 21, lineHeight: 27, fontWeight: '700' },
    homeHeroSubtitle: { color: colors.homeHeroSubtitle, fontSize: 13, lineHeight: 19 },
    warningBanner: {
      backgroundColor: colors.warningBg,
      borderWidth: 1,
      borderColor: colors.warningBorder,
      borderRadius: 10,
      padding: 12,
    },
    warningText: { color: colors.warningText, fontSize: 13, lineHeight: 18 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
    },
    chipActive: { backgroundColor: colors.primaryAction, borderColor: colors.primaryAction },
    chipText: { fontSize: 13, color: colors.text, fontWeight: '500' },
    chipTextActive: { color: '#fff', fontWeight: '600' },
    badge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
      backgroundColor: colors.primaryLight,
      alignSelf: 'flex-start',
    },
    badgeText: { fontSize: 11, color: colors.primaryDark, fontWeight: '600' },
    divider: { height: 1, backgroundColor: colors.border },
  });
}

type UiStyles = ReturnType<typeof createUi>;
const uiByMode: Record<ThemeMode, UiStyles> = {
  light: createUi(PALETTES.light, 'light'),
  dark: createUi(PALETTES.dark, 'dark'),
};
let activeUi = uiByMode.light;

export const ui = new Proxy({} as UiStyles, {
  get: (_target, property) => activeUi[property as keyof UiStyles],
});

export function applyThemeMode(mode: ThemeMode) {
  Object.assign(COLORS, PALETTES[mode]);
  activeUi = uiByMode[mode];
}
