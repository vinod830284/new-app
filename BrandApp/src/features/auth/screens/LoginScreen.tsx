import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets/images';
import { brand } from '@/core/config/brand';
import { useAppConfig } from '@/core/remoteConfig/useRemoteConfig';
import { useScreenCaptureProtection } from '@/core/security/screenProtection';
import { useCountdown } from '@/shared/hooks/useCountdown';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { ChoiceChips } from '@/shared/ui/ChoiceChips';
import { GlassSurface } from '@/shared/ui/GlassSurface';
import { PhotoBackdrop } from '@/shared/ui/PhotoBackdrop';
import { IconButton } from '@/shared/ui/IconButton';
import { OtpInput } from '@/shared/ui/OtpInput';
import { TextField } from '@/shared/ui/TextField';
import { glass, layout, onImage, radius, spacing } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { SignInMethods } from '../components/SignInMethods';
import { useCompleteRegistration, useRequestOtp, useVerifyOtp } from '../hooks/useAuthMutations';
import { authErrorMessage } from '../model/authMessages';
import { maskPhone, nationalDigits, toE164, type PhoneCountry } from '../model/phone';
import type { OtpChallenge } from '../model/types';

type Step =
  | { name: 'phone' }
  | { name: 'code'; challenge: OtpChallenge }
  | { name: 'profile'; registrationToken: string };

/**
 * Phone sign-in for everyone: number → code → (new numbers only) name.
 * An existing number always signs in to its account; there is no separate "sign up".
 * One screen with steps: no routes or deep links into a half-finished sign-in.
 */
export function LoginScreen() {
  useScreenCaptureProtection(); // codes on screen: no screenshots / recording (Android)
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { countries } = useAppConfig('auth');
  const [country, setCountry] = useState<PhoneCountry>(countries[0]!);
  const [number, setNumber] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [numberError, setNumberError] = useState<string>();
  const [step, setStep] = useState<Step>({ name: 'phone' });

  const requestOtp = useRequestOtp();
  const verifyOtp = useVerifyOtp();
  const register = useCompleteRegistration();
  const resendIn = useCountdown(
    step.name === 'code' ? step.challenge.resendAvailableAt : undefined,
  );

  const goBack = () => {
    verifyOtp.reset();
    register.reset();
    setCode('');
    setStep({ name: 'phone' });
  };

  // Android back steps back through the flow instead of leaving the app.
  const goBackRef = useRef(goBack);
  goBackRef.current = goBack;
  useEffect(() => {
    if (step.name === 'phone') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      goBackRef.current();
      return true;
    });
    return () => sub.remove();
  }, [step.name]);

  const sendCode = () => {
    if (requestOtp.isPending) return;
    const phone = toE164(country, number);
    if (!phone) {
      setNumberError(t('auth.phoneInvalid', { count: country.nationalNumberLength }));
      return;
    }
    setNumberError(undefined);
    requestOtp.mutate(phone, {
      onSuccess: challenge => {
        setCode('');
        verifyOtp.reset();
        setStep({ name: 'code', challenge });
      },
    });
  };

  const submitCode = (value: string) => {
    if (step.name !== 'code' || verifyOtp.isPending) return;
    verifyOtp.mutate(
      { challengeId: step.challenge.challengeId, code: value },
      {
        onSuccess: result => {
          if (result.status === 'profile_required') {
            setStep({ name: 'profile', registrationToken: result.registrationToken });
          }
          // signed_in: the navigator swaps to the app.
        },
        onError: () => setCode(''),
      },
    );
  };

  const submitName = () => {
    if (step.name !== 'profile' || register.isPending) return;
    register.mutate({ registrationToken: step.registrationToken, displayName: name });
  };

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      {/* Light status bar over the photo; reverts to the app's when this unmounts. */}
      <StatusBar barStyle="light-content" />
      {/* Decorative brand photo behind a scrim; the form sits on a glass card. */}
      <PhotoBackdrop source={images.login} scrim={onImage.scrim} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.content,
            {
              paddingTop: insets.top + spacing.sm,
              paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.lg,
              paddingLeft: insets.left + layout.gutter,
              paddingRight: insets.right + layout.gutter,
            },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.topRow}>
            {step.name === 'phone' ? null : (
              <GlassSurface effect="clear" interactive style={styles.backPill}>
                <IconButton
                  icon="back"
                  label={t('common.back')}
                  onPress={goBack}
                  testID="header-back"
                />
              </GlassSurface>
            )}
          </View>
          <View style={styles.brand}>
            <AppText variant="label" style={styles.onImageMuted}>
              {brand.tagline}
            </AppText>
            <AppText variant="display" accessibilityRole="header" style={styles.onImageText}>
              {brand.displayName}
            </AppText>
          </View>
          <GlassSurface style={styles.card}>
            {step.name === 'phone' ? (
              <View style={styles.form} testID="login-phone-step">
                <AppText variant="subtitle">{t('auth.phoneTitle')}</AppText>
                <AppText tone="muted">{t('auth.phoneHint')}</AppText>
                {countries.length > 1 ? (
                  <ChoiceChips
                    label={t('auth.country')}
                    choices={countries.map(c => ({
                      value: c.iso,
                      label: `${c.name} ${c.dialCode}`,
                    }))}
                    value={country.iso}
                    onChange={iso => setCountry(countries.find(c => c.iso === iso) ?? country)}
                    testID="login-country"
                  />
                ) : null}
                <TextField
                  label={t('auth.phone')}
                  prefix={country.dialCode}
                  value={number}
                  onChangeText={text => setNumber(nationalDigits(text))}
                  error={numberError}
                  keyboardType="phone-pad"
                  textContentType="telephoneNumber"
                  autoComplete="tel-national"
                  maxLength={country.nationalNumberLength + 4}
                  returnKeyType="go"
                  onSubmitEditing={sendCode}
                  testID="login-phone"
                />
                {requestOtp.isError ? (
                  <AppText tone="danger" accessibilityRole="alert" testID="login-error">
                    {authErrorMessage(requestOtp.error)}
                  </AppText>
                ) : null}
                <Button
                  title={t('auth.sendCode')}
                  onPress={sendCode}
                  loading={requestOtp.isPending}
                  testID="login-send-code"
                />
                {__DEV__ ? (
                  <AppText variant="caption" tone="muted" testID="demo-accounts">
                    {t('auth.demoAccounts')}
                  </AppText>
                ) : null}
                <SignInMethods />
              </View>
            ) : null}

            {step.name === 'code' ? (
              <View style={styles.form} testID="login-code-step">
                <AppText variant="subtitle">{t('auth.codeTitle')}</AppText>
                <AppText tone="muted">
                  {t('auth.codeHint', {
                    count: step.challenge.codeLength,
                    phone: maskPhone(step.challenge.phone),
                  })}
                </AppText>
                {__DEV__ && step.challenge.devCode ? (
                  <View style={[styles.devCode, { borderColor: colors.border }]}>
                    <AppText variant="caption" tone="muted" testID="dev-code">
                      {t('auth.devCode', { code: step.challenge.devCode })}
                    </AppText>
                  </View>
                ) : null}
                <OtpInput
                  length={step.challenge.codeLength}
                  value={code}
                  onChange={setCode}
                  onComplete={submitCode}
                  label={t('auth.code')}
                  error={verifyOtp.isError ? authErrorMessage(verifyOtp.error) : undefined}
                  testID="login-code"
                />
                <Button
                  title={t('auth.verify')}
                  onPress={() => submitCode(code)}
                  loading={verifyOtp.isPending}
                  disabled={code.length !== step.challenge.codeLength}
                  testID="login-verify"
                />
                <Button
                  title={
                    resendIn > 0 ? t('auth.resendIn', { seconds: resendIn }) : t('auth.resend')
                  }
                  variant="ghost"
                  disabled={resendIn > 0 || requestOtp.isPending}
                  onPress={() =>
                    requestOtp.mutate(step.challenge.phone, {
                      onSuccess: challenge => {
                        setCode('');
                        verifyOtp.reset();
                        setStep({ name: 'code', challenge });
                      },
                    })
                  }
                  testID="login-resend"
                />
                {requestOtp.isError ? (
                  <AppText tone="danger" accessibilityRole="alert">
                    {authErrorMessage(requestOtp.error)}
                  </AppText>
                ) : null}
              </View>
            ) : null}

            {step.name === 'profile' ? (
              <View style={styles.form} testID="login-profile-step">
                <AppText variant="subtitle">{t('auth.profileTitle')}</AppText>
                <AppText tone="muted">{t('auth.profileHint')}</AppText>
                <TextField
                  label={t('auth.displayName')}
                  value={name}
                  onChangeText={setName}
                  autoComplete="name"
                  textContentType="name"
                  autoCapitalize="words"
                  maxLength={60}
                  returnKeyType="done"
                  onSubmitEditing={submitName}
                  autoFocus
                  error={register.isError ? authErrorMessage(register.error) : undefined}
                  testID="login-name"
                />
                <Button
                  title={t('auth.createAccount')}
                  onPress={submitName}
                  loading={register.isPending}
                  disabled={name.trim().length < 2}
                  testID="login-create-account"
                />
              </View>
            ) : null}
          </GlassSurface>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'space-between', gap: spacing.xl },
  topRow: { height: layout.minTouch, flexDirection: 'row' },
  backPill: { borderRadius: layout.minTouch / 2, overflow: 'hidden' },
  brand: { gap: spacing.xs, marginTop: 'auto' },
  onImageText: { color: onImage.text },
  onImageMuted: { color: onImage.textMuted },
  card: { borderRadius: glass.radius, padding: spacing.xl },
  form: { gap: spacing.lg },
  devCode: { padding: spacing.md, borderRadius: radius.sm, borderWidth: StyleSheet.hairlineWidth },
});
