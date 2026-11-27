import { useQuery } from '@tanstack/react-query';
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StatusBar, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { images } from '@/assets/images';
import { brand } from '@/core/config/brand';
import { useAppConfig, useRemoteConfig } from '@/core/remoteConfig/useRemoteConfig';
import { useSessionStatus } from '@/features/auth';
import { AppText } from '@/shared/ui/AppText';
import { GlassSurface } from '@/shared/ui/GlassSurface';
import { PhotoBackdrop } from '@/shared/ui/PhotoBackdrop';
import { motion, onImage, radius, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { localDataQueryKey } from './DatabaseGate';
import { prepareLocalData } from './localData';

/**
 * Animated brand splash over the starting app. It stays until startup work is done (config resolved,
 * database ready or failed, session restored) AND the configured minimum time has passed
 * (`splash.minDurationMs`), then fades out and unmounts. The app renders underneath meanwhile, so
 * the splash never delays startup. "Reduce motion" turns the animation into a plain fade.
 */
const MAX_SPLASH_MS = 6000;

export function SplashOverlay() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { minDurationMs } = useAppConfig('splash');
  const config = useRemoteConfig();
  // Observes DatabaseGate's query without starting it: if a gate above it stops the app (force update,
  // compromised device) the database never opens, and the splash must not wait for it.
  const localData = useQuery({
    queryKey: localDataQueryKey,
    queryFn: prepareLocalData,
    enabled: false,
  });
  const session = useSessionStatus();
  const ready =
    !config.isPending && localData.fetchStatus !== 'fetching' && session !== 'restoring';
  const dbFailed = localData.status === 'error';
  const [capped, setCapped] = useState(false);

  const [minElapsed, setMinElapsed] = useState(false);
  const [visible, setVisible] = useState(true);
  const intro = useRef(new Animated.Value(0)).current;
  const line = useRef(new Animated.Value(0)).current;
  const exit = useRef(new Animated.Value(1)).current;
  const reduceMotion = useRef(false);

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then(reduce => {
        if (cancelled) return;
        reduceMotion.current = reduce;
        Animated.parallel([
          Animated.timing(intro, {
            toValue: 1,
            duration: reduce ? 0 : motion.slow * 2,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(line, {
            toValue: 1,
            duration: reduce ? 0 : motion.slow * 2,
            delay: reduce ? 0 : motion.slow,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true,
          }),
        ]).start();
      })
      .catch(() => undefined);
    const timer = setTimeout(() => setMinElapsed(true), minDurationMs);
    // Never longer than this, whatever happens underneath (the gates show their own states).
    const cap = setTimeout(() => setCapped(true), MAX_SPLASH_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearTimeout(cap);
    };
    // Once per launch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // A storage failure shows an error screen with a retry: don't hide it behind the splash.
    if (!(ready && minElapsed) && !dbFailed && !capped) return;
    if (reduceMotion.current) {
      setVisible(false);
      return;
    }
    Animated.timing(exit, {
      toValue: 0,
      duration: motion.slow,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(({ finished }) => finished && setVisible(false));
  }, [ready, minElapsed, dbFailed, capped, exit]);

  if (!visible) return null;

  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        styles.root,
        { backgroundColor: colors.background, opacity: exit },
      ]}
      accessibilityLabel={t('splash.loading')}
      accessibilityRole="progressbar"
      testID="splash"
    >
      {/* Light status bar over the photo; reverts to the app's when this unmounts. */}
      <StatusBar barStyle="light-content" />
      <PhotoBackdrop source={images.splash} scrim={onImage.scrimStrong} />
      <Animated.View
        style={{
          opacity: intro,
          transform: [
            { translateY: intro.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) },
            { scale: intro.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
          ],
        }}
      >
        <AppText variant="display" style={[styles.wordmark, styles.onImage]}>
          {brand.displayName.toUpperCase()}
        </AppText>
      </Animated.View>
      <View style={styles.lineTrack}>
        <Animated.View style={[styles.line, styles.lineColor, { transform: [{ scaleX: line }] }]} />
      </View>
      <Animated.View style={{ opacity: line }}>
        <GlassSurface effect="clear" tone="onImage" style={styles.pill}>
          <AppText variant="label" style={styles.onImage}>
            {brand.tagline}
          </AppText>
        </GlassSurface>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  onImage: { color: onImage.text },
  wordmark: { letterSpacing: 6, fontWeight: '300' },
  pill: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    overflow: 'hidden',
  },
  lineColor: { backgroundColor: onImage.text },
  lineTrack: { width: 120, height: 1, overflow: 'hidden' },
  line: { width: 120, height: 1 },
});
