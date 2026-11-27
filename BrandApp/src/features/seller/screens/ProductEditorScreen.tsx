import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { toUserMessage } from '@/core/errors/userMessage';
import { useAppConfig } from '@/core/remoteConfig/useRemoteConfig';
import { useCategories } from '@/features/catalog';
import { AppHeader } from '@/shared/ui/AppHeader';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { ChoiceChips } from '@/shared/ui/ChoiceChips';
import { Icon } from '@/shared/ui/Icon';
import { EmptyState } from '@/shared/ui/EmptyState';
import { ErrorState } from '@/shared/ui/ErrorState';
import { LoadingState } from '@/shared/ui/LoadingState';
import { Screen } from '@/shared/ui/Screen';
import { SwatchPicker } from '@/shared/ui/SwatchPicker';
import { TextField } from '@/shared/ui/TextField';
import { ToggleChips } from '@/shared/ui/ToggleChips';
import { layout, radius, spacing, typography } from '@/shared/theme/tokens';
import { useTheme } from '@/shared/theme/useTheme';

import { SellerError } from '../model/errors';
import { useSaveProduct, useSellerProduct, useSetProductStatus } from '../hooks/sellerQueries';
import { pickProductPhotos } from '../model/photoPicker';
import {
  LIMITS,
  SIZE_GROUPS,
  sizeGroupFor,
  validateProduct,
  type ProductDraft,
  type ProductErrors,
  type ProductStatus,
} from '../model/productForm';
import { formatRupeesInput } from '../model/rupees';

interface Props {
  /** Edit an existing product (own products only); omitted = new product. */
  productId?: string;
  onDone: () => void;
}

const key = (size: string, colour: string) => `${size}|${colour}`;

/**
 * Create or edit a product: photos, details, category, price (rupees text → paise), colours × sizes
 * with stock per variant. Validated here for fast feedback and again by the repository.
 */
export function ProductEditorScreen({ productId, onDone }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { colourSwatches } = useAppConfig('listing');
  const categories = useCategories();
  const existing = useSellerProduct(productId);
  const save = useSaveProduct();
  const setStatus = useSetProductStatus();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  /** Stock per variant key when the form was opened (compare-and-set on save). */
  const [loadedStock, setLoadedStock] = useState<Record<string, number>>();
  const [stockConflict, setStockConflict] = useState(false);
  const [price, setPrice] = useState('');
  const [colourList, setColourList] = useState<string[]>([]);
  const [sizes, setSizes] = useState<string[]>([]);
  const [stock, setStock] = useState<Record<string, string>>({});
  const [images, setImages] = useState<string[]>([]);
  const [errors, setErrors] = useState<ProductErrors>({});
  const [photoError, setPhotoError] = useState<string>();
  const priceRef = useRef<TextInputInstance>(null);

  // Fill the form once when editing.
  const loaded = useRef(false);
  useEffect(() => {
    const product = existing.data;
    if (!product || loaded.current) return;
    loaded.current = true;
    setTitle(product.title);
    setDescription(product.description);
    setCategoryId(product.categoryId);
    setPrice(formatRupeesInput(product.price.amountMinor));
    setColourList([...new Set(product.variants.map(v => v.colour))]);
    setSizes([...new Set(product.variants.map(v => v.size))]);
    setStock(
      Object.fromEntries(product.variants.map(v => [key(v.size, v.colour), String(v.stock)])),
    );
    setLoadedStock(Object.fromEntries(product.variants.map(v => [key(v.size, v.colour), v.stock])));
    setImages(product.images);
  }, [existing.data]);

  // New product: start with the first category (from data, not a hard-coded id).
  useEffect(() => {
    if (!productId && !categoryId && categories.data?.[0]) setCategoryId(categories.data[0].id);
  }, [productId, categoryId, categories.data]);

  /** Re-read the product after a stock conflict; keeps nothing stale. */
  const reload = () => {
    loaded.current = false;
    setStockConflict(false);
    existing.refetch().catch(() => undefined);
  };

  if (productId && (existing.isError || existing.data === null)) {
    return (
      <Screen edges={['left', 'right', 'bottom']}>
        <AppHeader
          title={t('sellerProduct.titleEdit')}
          onBack={onDone}
          backLabel={t('common.back')}
        />
        {existing.isError ? (
          <ErrorState
            title={t('common.somethingWentWrong')}
            message={toUserMessage(existing.error)}
            retryLabel={t('common.tryAgain')}
            onRetry={() => {
              existing.refetch().catch(() => undefined);
            }}
          />
        ) : (
          // Unknown id or another seller's product: never an empty "edit" form.
          <EmptyState title={t('sellerProduct.notFound')} />
        )}
      </Screen>
    );
  }

  if (productId && existing.isPending) {
    return (
      <Screen edges={['left', 'right', 'bottom']}>
        <AppHeader
          title={t('sellerProduct.titleEdit')}
          onBack={onDone}
          backLabel={t('common.back')}
        />
        <LoadingState label={t('common.loading')} />
      </Screen>
    );
  }

  const status: ProductStatus | undefined = existing.data?.status;
  const sizeOptions = SIZE_GROUPS[sizeGroupFor(categoryId)];
  const visibleSizes = sizes.filter(size => (sizeOptions as readonly string[]).includes(size));

  const draft = (): ProductDraft => ({
    title,
    description,
    categoryId,
    price,
    images,
    variants: colourList.flatMap(colour =>
      visibleSizes.map(size => {
        const text = stock[key(size, colour)] ?? '0';
        return { size, colour, stock: /^\d+$/.test(text) ? Number(text) : -1 };
      }),
    ),
  });

  const submit = (next: ProductStatus) => {
    if (save.isPending) return;
    const result = validateProduct(
      draft(),
      next,
      (categories.data ?? []).map(c => c.id),
    );
    setErrors(result.ok ? {} : result.errors);
    if (!result.ok) return;
    save.mutate(
      { draft: draft(), status: next, id: productId, loadedStock },
      {
        onSuccess: onDone,
        onError: error => {
          if (error instanceof SellerError) {
            setErrors(error.errors);
            setStockConflict(error.code === 'stock_changed');
          }
        },
      },
    );
  };

  const addPhotos = async () => {
    setPhotoError(undefined);
    const result = await pickProductPhotos(LIMITS.imagesMax - images.length);
    if (result.status === 'picked')
      setImages(current => [...current, ...result.images].slice(0, LIMITS.imagesMax));
    if (result.status === 'error') {
      setPhotoError(
        result.reason === 'too_large'
          ? t('sellerProduct.photoTooLarge')
          : t('sellerProduct.photoFailed'),
      );
    }
  };

  const errorText = (field: keyof ProductErrors) => (errors[field] ? t(errors[field]!) : undefined);

  return (
    <Screen edges={['left', 'right']}>
      <AppHeader
        title={productId ? t('sellerProduct.titleEdit') : t('sellerProduct.titleNew')}
        onBack={onDone}
        backLabel={t('common.back')}
      />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          testID="product-editor"
        >
          <View style={styles.section}>
            <AppText variant="label">{t('sellerProduct.photos')}</AppText>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.photos}
            >
              {images.map((uri, index) => (
                <View
                  key={`${index}-${uri.slice(-16)}`}
                  style={[styles.photo, { backgroundColor: colors.surfaceAlt }]}
                >
                  <Image
                    source={{ uri }}
                    style={StyleSheet.absoluteFill}
                    accessibilityIgnoresInvertColors
                  />
                  <Pressable
                    onPress={() => setImages(current => current.filter((_, i) => i !== index))}
                    accessibilityRole="button"
                    accessibilityLabel={t('sellerProduct.removePhoto', { index: index + 1 })}
                    style={[styles.removePhoto, { backgroundColor: colors.background }]}
                    hitSlop={8}
                    testID={`editor-remove-photo-${index}`}
                  >
                    <Icon name="close" color={colors.text} size={14} />
                  </Pressable>
                </View>
              ))}
              {images.length < LIMITS.imagesMax ? (
                <Pressable
                  onPress={() => {
                    addPhotos().catch(() => setPhotoError(t('sellerProduct.photoFailed')));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t('sellerProduct.addPhoto')}
                  style={[styles.photo, styles.addPhoto, { borderColor: colors.border }]}
                  testID="editor-add-photo"
                >
                  <Icon name="plus" color={colors.text} />
                </Pressable>
              ) : null}
            </ScrollView>
            <AppText variant="caption" tone={errors.images || photoError ? 'danger' : 'muted'}>
              {photoError ??
                errorText('images') ??
                t('sellerProduct.photoHint', { max: LIMITS.imagesMax })}
            </AppText>
          </View>

          <View style={styles.section}>
            <AppText variant="label">{t('sellerProduct.details')}</AppText>
            <TextField
              label={t('sellerProduct.name')}
              value={title}
              onChangeText={setTitle}
              maxLength={LIMITS.titleMax}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => priceRef.current?.focus()}
              error={errorText('title')}
              testID="editor-title"
            />
            <TextField
              label={t('sellerProduct.description')}
              value={description}
              onChangeText={setDescription}
              maxLength={LIMITS.descriptionMax}
              multiline
              style={styles.multiline}
              error={errorText('description')}
              testID="editor-description"
            />
            <TextField
              ref={priceRef}
              label={t('sellerProduct.price')}
              prefix="₹"
              value={price}
              onChangeText={setPrice}
              keyboardType="decimal-pad"
              placeholder={t('sellerProduct.priceHint')}
              error={errorText('price')}
              testID="editor-price"
            />
          </View>

          <View style={styles.section}>
            <AppText variant="label">{t('sellerProduct.category')}</AppText>
            <ChoiceChips
              label={t('sellerProduct.category')}
              choices={(categories.data ?? []).map(c => ({ value: c.id, label: c.name }))}
              value={categoryId}
              onChange={setCategoryId}
              testID="editor-category"
            />
            {errors.categoryId ? (
              <AppText variant="caption" tone="danger">
                {errorText('categoryId')}
              </AppText>
            ) : null}
          </View>

          <View style={styles.section}>
            <AppText variant="label">{t('sellerProduct.variants')}</AppText>
            <AppText variant="caption" tone="muted">
              {t('sellerProduct.colours')}
            </AppText>
            <SwatchPicker
              label={t('sellerProduct.colours')}
              options={Object.entries(colourSwatches).map(([name, color]) => ({
                value: name,
                label: name,
                color,
              }))}
              selected={colourList}
              onChange={setColourList}
              testID="editor-colour"
            />
            <AppText variant="caption" tone="muted">
              {t('sellerProduct.sizes')}
            </AppText>
            <ToggleChips
              label={t('sellerProduct.sizes')}
              choices={sizeOptions.map(size => ({ value: size, label: size }))}
              selected={visibleSizes}
              onChange={setSizes}
              testID="editor-size"
            />
            {colourList.length && visibleSizes.length ? (
              <View style={[styles.stockTable, { borderColor: colors.border }]}>
                {colourList.flatMap(colour =>
                  visibleSizes.map(size => (
                    <View
                      key={key(size, colour)}
                      style={[styles.stockRow, { borderBottomColor: colors.border }]}
                    >
                      <AppText style={styles.flex}>
                        {size} · {colour}
                      </AppText>
                      <TextInput
                        value={stock[key(size, colour)] ?? '0'}
                        onChangeText={text =>
                          setStock(current => ({
                            ...current,
                            [key(size, colour)]: text.replace(/\D/g, '').slice(0, 4),
                          }))
                        }
                        keyboardType="number-pad"
                        accessibilityLabel={t('sellerProduct.stockFor', { size, colour })}
                        style={[
                          styles.stockInput,
                          { color: colors.text, borderColor: colors.border },
                        ]}
                        selectTextOnFocus
                        testID={`editor-stock-${size}-${colour}`}
                      />
                    </View>
                  )),
                )}
              </View>
            ) : (
              <AppText variant="caption" tone="muted">
                {t('sellerProduct.noVariants')}
              </AppText>
            )}
            {errors.variants ? (
              <AppText variant="caption" tone="danger" testID="editor-variants-error">
                {errorText('variants')}
              </AppText>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {stockConflict ? (
        <View style={styles.conflict} testID="editor-stock-conflict">
          <AppText tone="danger" accessibilityRole="alert">
            {t('sellerProduct.errors.stockChanged')}
          </AppText>
          <Button
            title={t('sellerProduct.reload')}
            variant="secondary"
            onPress={reload}
            testID="editor-reload"
          />
        </View>
      ) : null}
      <View
        style={[
          styles.bar,
          {
            borderTopColor: colors.border,
            backgroundColor: colors.background,
            paddingBottom: Math.max(insets.bottom, spacing.md),
          },
        ]}
      >
        {status === 'active' ? (
          <>
            <Button
              title={t('sellerProduct.unpublish')}
              variant="secondary"
              flex
              onPress={() =>
                productId &&
                setStatus.mutate({ id: productId, status: 'draft' }, { onSuccess: onDone })
              }
              testID="editor-unpublish"
            />
            <Button
              title={t('sellerProduct.save')}
              flex
              loading={save.isPending}
              onPress={() => submit('active')}
              testID="editor-save"
            />
          </>
        ) : (
          <>
            <Button
              title={t('sellerProduct.saveDraft')}
              variant="secondary"
              flex
              disabled={save.isPending}
              onPress={() => submit('draft')}
              testID="editor-save-draft"
            />
            <Button
              title={t('sellerProduct.publish')}
              flex
              loading={save.isPending}
              onPress={() => submit('active')}
              testID="editor-publish"
            />
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: layout.gutter, gap: spacing.xxl, paddingBottom: spacing.xxxl },
  section: { gap: spacing.md },
  photos: { gap: spacing.sm },
  photo: { width: 72, height: 96, borderRadius: radius.sm, overflow: 'hidden' },
  addPhoto: {
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removePhoto: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  multiline: { minHeight: 96, textAlignVertical: 'top', paddingTop: spacing.md },
  stockTable: { borderTopWidth: StyleSheet.hairlineWidth },
  stockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  stockInput: {
    ...typography.body,
    width: 72,
    height: 40,
    borderWidth: 1,
    borderRadius: radius.sm,
    textAlign: 'center',
  },
  conflict: { paddingHorizontal: layout.gutter, paddingVertical: spacing.sm, gap: spacing.sm },
  bar: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: layout.gutter,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
