// SplashPage — Web fallback（跳过 reanimated 原生动画，静态渲染）
import { useEffect } from 'react';
import { StyleSheet, View, Text, Pressable } from 'react-native';
import { router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SafeImage } from '@/components/ui/SafeImage/SafeImage';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from 'react-i18next';
import { useTheme, spacing, typography, fontFamilies } from '@/theme';
import { DiamondPattern } from '@/components/cultural/DiamondPattern';
import { useAuthStore } from '@/store/authStore';
import { useAppStore } from '@/store/appStore';

SplashScreen.preventAutoHideAsync().catch(() => {});

const HERO_IMAGE =
  'https://lh3.googleusercontent.com/aida-public/AB6AXuDiv5iWgpp0XvikDOzbIN9KTwzoc1Ps3_K0Y5weXghZ-n1U7bdAvoEnt9OdAtZussEujHK4ETP_v-7XBEUubYsbgTF2up5GxB4-P4ERmm3WhPk3iCZOs_XVceypSa4kym7YiWasQ5NCE6U8JbKSBPkpu59H375qrfidXvZ-9dGQ1LR2JIteRxfgrWpKeRxD1tPdt7plKujqiSwyQV2OjuX0y7FnXj_atveqekuZxeYSCBB_IyhhzNa0i1lolYcxSAuC1xAvuuqU';

export default function SplashPage() {
  const { colors } = useTheme();
  const { t: translate } = useTranslation();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const onboardingCompleted = useAppStore((s) => s.onboardingCompleted);
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const setOnboardingCompleted = useAppStore((s) => s.setOnboardingCompleted);

  // 开发环境：清除所有存储并重置到登录页
  const resetDevState = async () => {
    await AsyncStorage.clear();
    clearAuth();
    setOnboardingCompleted(false);
    router.replace('/(auth)/login');
  };

  useEffect(() => {
    const t = setTimeout(() => {
      SplashScreen.hideAsync().catch(() => {});
      if (!onboardingCompleted) {
        router.replace('/onboarding');
      } else if (!isAuthenticated) {
        router.replace('/(auth)/login');
      } else {
        router.replace('/(main)/home');
      }
    }, 1500);
    return () => clearTimeout(t);
  }, [isAuthenticated, onboardingCompleted]);

  return (
    <View
      style={[styles.container, { backgroundColor: colors.background }]}
      accessibilityLabel="Mei Mart Splash Screen"
      accessibilityRole="image"
    >
      <DiamondPattern />

      <View style={styles.topCol}>
        <View
          style={[styles.logoBadge, { backgroundColor: colors.primary }]}
          accessibilityLabel="Mei Mart logo"
        >
          <Text style={[styles.logoText, { color: colors['on-primary'] }]}>M</Text>
        </View>
        <Text style={[styles.title, { color: colors['on-surface'] }]}>Mei Mart</Text>
        <Text style={[styles.slogan, { color: colors.primary }]}>Tolu Hamutuk Sosa Fácil</Text>
        <Text style={[styles.subtitle, { color: colors['on-surface-variant'] }]}>
          Your Local Marketplace in Timor-Leste
        </Text>
      </View>

      <View style={styles.heroWrap}>
        <SafeImage
          source={HERO_IMAGE}
          style={styles.heroImage}
          resizeMode="contain"
          transition={300}
          recyclingKey="mei-mart-hero"
        />
      </View>

      <View style={styles.bottomCol}>
        {/* 开发环境：重置按钮 */}
        {__DEV__ && (
          <Pressable
            onPress={resetDevState}
            style={[styles.resetBtn, { backgroundColor: colors.error }]}
            accessibilityLabel={translate('common.resetApp')}
          >
            <Text style={[styles.resetText, { color: colors['on-error'] }]}>
              Reset & Go to Login
            </Text>
          </Pressable>
        )}
        <View style={styles.dotsRow}>
          <View style={[styles.loadingDot, { backgroundColor: colors.secondary }]} />
          <View style={[styles.loadingDot, { backgroundColor: colors.primary }]} />
          <View style={[styles.loadingDot, { backgroundColor: colors.secondary }]} />
        </View>
        <View style={[styles.progressTrack, { backgroundColor: colors['surface-container'] }]}>
          <View style={[styles.progressFill, { backgroundColor: colors.primary, width: '60%' }]} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.lg,
    position: 'relative',
  },
  topCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
    width: '100%',
    maxWidth: 384,
    gap: spacing.xs,
  },
  logoBadge: {
    width: 96,
    height: 96,
    transform: [{ rotate: '45deg' }],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  logoText: {
    // 批2 D2：底 = colors.primary token（logoBadge）→ 字色渲染期 inline 注入 on-primary
    // 批3 白名单：splash 独立视觉（onboarding 命名空间同理由，设计稿仅 light）
    // P1-24 补修（审查批B Spec-a）：'Noto Serif'（带空格）注册名不匹配——同 profile 真bug
    fontFamily: fontFamilies.serif,
    fontSize: 32,
    fontWeight: '700',
    fontStyle: 'italic',
    transform: [{ rotate: '-45deg' }],
  },
  title: {
    ...typography.h1,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  slogan: {
    ...typography['label-caps'],
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 0.5,
    marginBottom: spacing.xs,
  },
  subtitle: {
    ...typography['body-sm'],
    textAlign: 'center',
    opacity: 0.8,
  },
  heroWrap: {
    width: '100%',
    alignItems: 'center',
    zIndex: 10,
    marginBottom: spacing.xl,
  },
  heroImage: {
    width: '100%',
    aspectRatio: 9 / 16,
    maxHeight: '50%',
  },
  bottomCol: {
    zIndex: 10,
    alignItems: 'center',
    paddingBottom: spacing.xl,
    gap: spacing.sm,
  },
  resetBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 8,
    marginBottom: spacing.sm,
  },
  resetText: {
    // 批2 D2：底 = colors.error token（resetBtn）→ 字色渲染期 inline 注入 on-error
    // 批3 白名单：splash 独立视觉（dev 重置钮，onboarding 命名空间同理由）
    fontWeight: '600',
    fontSize: 14,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  loadingDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  progressTrack: {
    width: 128,
    height: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
});
