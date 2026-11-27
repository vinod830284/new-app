import React, { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type TextInputInstance,
} from 'react-native';

import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Screen } from '@/shared/ui/Screen';
import { TextField } from '@/shared/ui/TextField';
import { spacing } from '@/shared/theme/tokens';

import { useLogin } from '../hooks/useLogin';
import { loginErrorMessage, validateLoginForm, type LoginFormErrors } from '../model/loginForm';

export function LoginScreen() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<LoginFormErrors>({});
  const passwordRef = useRef<TextInputInstance>(null);
  const login = useLogin();

  const submit = () => {
    const result = validateLoginForm({ username, password });
    if (!result.ok) {
      setFieldErrors(result.errors);
      return;
    }
    setFieldErrors({});
    // Errors are surfaced via login.error and logged centrally by the MutationCache.
    login.mutate(result.data);
  };

  return (
    <Screen>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <AppText variant="title" accessibilityRole="header">
            Welcome back
          </AppText>
          {__DEV__ ? (
            <AppText variant="caption" tone="muted">
              Demo account: emilys / emilyspass
            </AppText>
          ) : null}

          <View style={styles.form}>
            <TextField
              label="Username"
              value={username}
              onChangeText={setUsername}
              error={fieldErrors.username}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username"
              textContentType="username"
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus()}
              testID="login-username"
            />
            <TextField
              ref={passwordRef}
              label="Password"
              value={password}
              onChangeText={setPassword}
              error={fieldErrors.password}
              secureTextEntry
              autoComplete="current-password"
              textContentType="password"
              returnKeyType="go"
              onSubmitEditing={submit}
              testID="login-password"
            />
            {login.isError ? (
              <AppText tone="danger" accessibilityRole="alert" testID="login-error">
                {loginErrorMessage(login.error)}
              </AppText>
            ) : null}
            <Button
              title="Sign in"
              onPress={submit}
              loading={login.isPending}
              testID="login-submit"
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.sm },
  form: { marginTop: spacing.xl, gap: spacing.lg },
});
