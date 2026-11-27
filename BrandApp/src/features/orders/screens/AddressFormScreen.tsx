import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type TextInputInstance,
} from 'react-native';

import { useScreenCaptureProtection } from '@/core/security/screenProtection';
import { AppHeader } from '@/shared/ui/AppHeader';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Screen } from '@/shared/ui/Screen';
import { TextField } from '@/shared/ui/TextField';
import { layout, spacing } from '@/shared/theme/tokens';

import { useAddresses, useDeleteAddress, useSaveAddress } from '../hooks/orderQueries';
import { validateAddress, type AddressErrors, type AddressField } from '../model/addressForm';
import { orderErrorMessage } from '../model/orderMessages';
import type { AddressInput } from '../model/types';

interface Props {
  /** Edit an existing address; omitted = new address. */
  addressId?: string;
  /** National number of the signed-in user, to prefill the phone. */
  defaultPhone?: string;
  onDone: () => void;
}

const DIAL = '+91';
/** Return key moves to the next field (the phone is usually prefilled, so it's skipped). */
const NEXT: Partial<Record<AddressField, AddressField>> = {
  fullName: 'line1',
  phone: 'line1',
  line1: 'line2',
  line2: 'city',
  city: 'state',
  state: 'pincode',
};
type FormValues = Record<AddressField, string>;

const FIELDS: {
  key: AddressField;
  labelKey: `address.${AddressField}`;
  props?: Partial<React.ComponentProps<typeof TextField>>;
}[] = [
  {
    key: 'fullName',
    labelKey: 'address.fullName',
    props: { autoComplete: 'name', textContentType: 'name' },
  },
  {
    key: 'phone',
    labelKey: 'address.phone',
    props: { keyboardType: 'phone-pad', prefix: DIAL, autoComplete: 'tel-national', maxLength: 10 },
  },
  { key: 'line1', labelKey: 'address.line1', props: { autoComplete: 'address-line1' } },
  { key: 'line2', labelKey: 'address.line2', props: { autoComplete: 'address-line2' } },
  { key: 'city', labelKey: 'address.city', props: { autoComplete: 'postal-address-locality' } },
  { key: 'state', labelKey: 'address.state', props: { autoComplete: 'postal-address-region' } },
  {
    key: 'pincode',
    labelKey: 'address.pincode',
    props: { keyboardType: 'number-pad', autoComplete: 'postal-code', maxLength: 6 },
  },
];

/** Add or edit a delivery address. Validated here for speed and again by the repository. */
export function AddressFormScreen({ addressId, defaultPhone = '', onDone }: Props) {
  useScreenCaptureProtection(); // personal data (Android)
  const { t } = useTranslation();
  const existing = useAddresses().data?.find(a => a.id === addressId);
  const save = useSaveAddress();
  const remove = useDeleteAddress();
  const [values, setValues] = useState<FormValues>(() => ({
    fullName: existing?.fullName ?? '',
    phone: (existing?.phone ?? defaultPhone).replace(DIAL, ''),
    line1: existing?.line1 ?? '',
    line2: existing?.line2 ?? '',
    city: existing?.city ?? '',
    state: existing?.state ?? '',
    pincode: existing?.pincode ?? '',
  }));
  const [errors, setErrors] = useState<AddressErrors>({});
  const refs = useRef<Partial<Record<AddressField, TextInputInstance | null>>>({});

  const input = (): AddressInput => ({
    ...values,
    phone: `${DIAL}${values.phone.replace(/\D/g, '')}`,
  });

  const submit = () => {
    if (save.isPending) return;
    const found = validateAddress(input());
    setErrors(found);
    if (Object.keys(found).length) return;
    save.mutate({ input: input(), id: addressId }, { onSuccess: onDone });
  };

  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <AppHeader title={t('address.title')} onBack={onDone} backLabel={t('common.back')} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          testID="address-form"
        >
          {FIELDS.map(field => (
            <TextField
              key={field.key}
              ref={el => {
                refs.current[field.key] = el;
              }}
              returnKeyType={NEXT[field.key] ? 'next' : 'done'}
              submitBehavior={NEXT[field.key] ? 'submit' : 'blurAndSubmit'}
              onSubmitEditing={() => {
                const next = NEXT[field.key];
                if (next) refs.current[next]?.focus();
                else submit();
              }}
              label={t(field.labelKey)}
              value={values[field.key]}
              onChangeText={text => setValues(v => ({ ...v, [field.key]: text }))}
              error={errors[field.key] && t(errors[field.key]!)}
              testID={`address-${field.key}`}
              {...field.props}
            />
          ))}
          {save.isError ? (
            <AppText tone="danger" accessibilityRole="alert">
              {orderErrorMessage(save.error)}
            </AppText>
          ) : null}
          <View style={styles.actions}>
            <Button
              title={t('address.save')}
              onPress={submit}
              loading={save.isPending}
              testID="address-save"
            />
            {addressId ? (
              <Button
                title={t('address.delete')}
                variant="ghost"
                onPress={() => remove.mutate(addressId, { onSuccess: onDone })}
                testID="address-delete"
              />
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: layout.gutter, gap: spacing.lg, paddingBottom: spacing.xxxl },
  actions: { gap: spacing.sm, marginTop: spacing.md },
});
