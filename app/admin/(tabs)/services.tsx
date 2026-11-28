import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AdminHeader } from '@/components/ui/AdminHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { Screen } from '@/components/ui/Screen';
import { SwitchRow } from '@/components/ui/SwitchRow';
import { TextField } from '@/components/ui/TextField';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import {
  createService,
  deleteService,
  listAllServices,
  removeServiceImage,
  setServiceActive,
  updateService,
  uploadServiceImage,
} from '@/services/catalog';
import { SERVICE_CATEGORIES } from '@/constants/business';
import { listCategories } from '@/services/categories';
import {
  buildServicePayload,
  formatPromoValidity,
  isPromotionalPackageExpired,
  isPromotionalPackagePending,
  type ServiceFormValues,
} from '@/utils/service';
import { FormValidationError } from '@/utils/validation';
import { formatCurrencyBRL, formatCurrencyInput, currencyInputToNumber, numberToCurrencyInput, sanitizeCurrencyInput } from '@/utils/currency';
import { formatBirthDateInput, formatIsoToBr } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import type { Service, ServiceCategory } from '@/types/database';

const DURATION_SHORTCUTS = [10, 20, 30, 40, 50, 60] as const;

const emptyForm: ServiceFormValues = {
  name: '',
  category: 'Depilação',
  description: '',
  price: '',
  durationMinutes: '30',
  returnCycleDays: '',
  loyaltyPoints: '1',
  isPromotionalPackage: false,
  isActive: true,
  promoStartDate: '',
  promoEndDate: '',
};

export default function AdminServicesScreen() {
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [categories, setCategories] = useState<ServiceCategory[]>([
    ...SERVICE_CATEGORIES,
  ]);
  const [activeCategories, setActiveCategories] = useState<ServiceCategory[]>([
    ...SERVICE_CATEGORIES,
  ]);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showInactive, setShowInactive] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [form, setForm] = useState<ServiceFormValues>(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof ServiceFormValues, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [removedImages, setRemovedImages] = useState<string[]>([]);
  const [pendingImages, setPendingImages] = useState<{ preview: string; base64: string; mimeType: string }[]>([]);
  const [uploading, setUploading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Service | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [list, allCategories, enabledCategories] = await Promise.all([
        listAllServices(),
        listCategories({ includeInactive: true }).catch(() => []),
        listCategories().catch(() => []),
      ]);
      setServices(list);
      if (allCategories.length > 0) {
        setCategories(allCategories.map((category) => category.name));
      }
      if (enabledCategories.length > 0) {
        setActiveCategories(enabledCategories.map((category) => category.name));
      }
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!success) return;
    const timeout = setTimeout(() => setSuccess(null), 3000);
    return () => clearTimeout(timeout);
  }, [success]);

  const filteredServices = useMemo(() => {
    return services.filter((service) => {
      if (categoryFilter !== 'all' && service.category !== categoryFilter) return false;
      if (!showInactive && !service.is_active) return false;
      return true;
    });
  }, [services, categoryFilter, showInactive]);

  // Categorias inativas não entram no seletor novo, mas continuam aparecendo
  // quando estamos editando um serviço antigo delas.
  const formCategories = useMemo(() => {
    if (form.category && !activeCategories.includes(form.category)) {
      return [...activeCategories, form.category];
    }
    return activeCategories;
  }, [activeCategories, form.category]);

  function openCreate() {
    setEditing(null);
    setForm({ ...emptyForm, category: activeCategories[0] ?? SERVICE_CATEGORIES[0] });
    setFieldErrors({});
    setFormError(null);
    setExistingImages([]);
    setRemovedImages([]);
    setPendingImages([]);
    setModalOpen(true);
  }

  function openEdit(service: Service) {
    setEditing(service);
    setForm({
      name: service.name,
      category: service.category as ServiceCategory,
      description: service.description ?? '',
      price: service.price > 0 ? formatCurrencyInput(String(Math.round(service.price * 100))) : '',
      durationMinutes: String(service.duration_minutes),
      returnCycleDays: service.return_cycle_days ? String(service.return_cycle_days) : '',
      loyaltyPoints: String(service.loyalty_points ?? 1),
      isPromotionalPackage: service.is_promotional_package ?? false,
      isActive: service.is_active,
      promoStartDate: formatIsoToBr(service.promo_start_date),
      promoEndDate: formatIsoToBr(service.promo_end_date),
    });
    setFieldErrors({});
    setFormError(null);
    setExistingImages(service.before_after_images ?? []);
    setRemovedImages([]);
    setPendingImages([]);
    setModalOpen(true);
  }

  async function handlePickImages() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: 5,
        base64: true,
        quality: 0.7,
      });

      if (result.canceled) return;

      const selected = result.assets
        .map((asset) => ({
          preview: asset.uri,
          base64: asset.base64 ?? '',
          mimeType: asset.mimeType ?? 'image/jpeg',
        }))
        .filter((item) => item.base64.length > 0);

      setPendingImages((current) => [...current, ...selected].slice(0, 12));
    } catch (pickError) {
      setFormError(getErrorMessage(pickError));
    }
  }

  async function handleSave() {
    if (saving) return;

    setFieldErrors({});
    setFormError(null);

    let payload;
    try {
      payload = buildServicePayload(form, formCategories);
    } catch (validationError) {
      if (validationError instanceof FormValidationError) {
        setFieldErrors({ [validationError.field]: validationError.message });
        return;
      }
      setFormError(getErrorMessage(validationError));
      return;
    }

    setSaving(true);
    setUploading(pendingImages.length > 0);

    try {
      const service = editing
        ? await updateService(editing.id, payload)
        : await createService(payload);

      const uploadedUrls: string[] = [];
      for (const photo of pendingImages) {
        const url = await uploadServiceImage(service.id, photo);
        uploadedUrls.push(url);
      }

      for (const url of removedImages) {
        await removeServiceImage(url).catch(() => undefined);
      }

      const finalImages = [...existingImages, ...uploadedUrls];

      if (
        finalImages.length !== (service.before_after_images ?? []).length ||
        removedImages.length > 0 ||
        uploadedUrls.length > 0
      ) {
        await updateService(service.id, { before_after_images: finalImages });
      }

      setSuccess(editing ? 'Serviço atualizado.' : 'Serviço criado.');
      setModalOpen(false);
      await load();
    } catch (saveError) {
      setFormError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
      setUploading(false);
    }
  }

  async function handleToggleActive(service: Service) {
    try {
      await setServiceActive(service.id, !service.is_active);
      setSuccess(service.is_active ? 'Serviço desativado.' : 'Serviço ativado.');
      await load();
    } catch (toggleError) {
      setError(getErrorMessage(toggleError));
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      await deleteService(deleteTarget.id);
      setSuccess('Serviço excluído.');
      setDeleteTarget(null);
      await load();
    } catch (deleteError) {
      setError(getErrorMessage(deleteError));
      setDeleteTarget(null);
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <Screen scroll>
      <AdminHeader
        title="Serviços"
        subtitle={`${services.length} cadastrados · ${services.filter((service) => service.is_active).length} ativos`}
        right={
          <Button
            title="Novo"
            size="md"
            leftIcon={<Ionicons name="add" size={18} color={colors.white} />}
            onPress={openCreate}
            style={styles.newButton}
          />
        }
      />

      {success ? <ErrorBanner message={success} tone="info" /> : null}
      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      <View style={styles.filters}>
        <Chip
          label="Todos"
          selected={categoryFilter === 'all'}
          onPress={() => setCategoryFilter('all')}
          size="md"
        />
        {categories.map((category) => (
          <Chip
            key={category}
            label={category}
            selected={categoryFilter === category}
            onPress={() => setCategoryFilter(category)}
            size="md"
          />
        ))}
        <Chip
          label={showInactive ? 'Ocultar inativos' : 'Mostrar inativos'}
          selected={showInactive}
          onPress={() => setShowInactive((value) => !value)}
          size="md"
          icon={showInactive ? 'eye-off-outline' : 'eye-outline'}
        />
      </View>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : filteredServices.length === 0 ? (
        <EmptyState
          icon="cut-outline"
          title="Nenhum serviço encontrado"
          description="Cadastre o primeiro serviço ou ajuste os filtros."
          actionLabel="Novo serviço"
          onAction={openCreate}
        />
      ) : (
        <View style={styles.list}>
          {filteredServices.map((service) => {
            const validity = formatPromoValidity(service);
            const expired = isPromotionalPackageExpired(service);
            const pending = isPromotionalPackagePending(service);

            return (
            <Card key={service.id} style={styles.serviceCard} onPress={() => openEdit(service)}>
              <View style={styles.serviceHeader}>
                <View style={styles.serviceTitle}>
                  <Text style={styles.serviceName}>{service.name}</Text>
                  <Text style={styles.serviceCategory}>{service.category}</Text>
                </View>
                <View style={styles.cardBadges}>
                  {service.is_promotional_package ? (
                    <Badge label="Promocional" tone="warning" />
                  ) : null}
                  {expired ? <Badge label="Expirado" tone="danger" /> : null}
                  {pending ? <Badge label="Aguardando" tone="accent" /> : null}
                  <Badge
                    label={service.is_active ? 'Ativo' : 'Inativo'}
                    tone={service.is_active ? 'success' : 'muted'}
                  />
                </View>
              </View>

              <View style={styles.serviceMetaRow}>
                <View style={styles.metaItem}>
                  <Text style={styles.metaLabel}>Preço</Text>
                  <Text style={styles.metaValue}>{formatCurrencyBRL(service.price)}</Text>
                </View>
                <View style={styles.metaItem}>
                  <Text style={styles.metaLabel}>Duração</Text>
                  <Text style={styles.metaValue}>{service.duration_minutes} min</Text>
                </View>
                <View style={styles.metaItem}>
                  <Text style={styles.metaLabel}>Retorno</Text>
                  <Text style={styles.metaValue}>
                    {service.return_cycle_days ? `${service.return_cycle_days} dias` : '—'}
                  </Text>
                </View>
                <View style={styles.metaItem}>
                  <Text style={styles.metaLabel}>Fotos</Text>
                  <Text style={styles.metaValue}>{service.before_after_images.length}</Text>
                </View>
              </View>

              {validity ? (
                <Text style={[styles.promoValidity, expired && styles.promoValidityExpired]}>
                  Vigência: {validity}
                </Text>
              ) : null}

              {service.before_after_images.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.imageRow}
                >
                  {service.before_after_images.map((url) => (
                    <Image key={url} source={{ uri: url }} style={styles.thumbnail} />
                  ))}
                </ScrollView>
              ) : null}

              {service.description ? (
                <Text style={styles.serviceDescription} numberOfLines={2}>
                  {service.description}
                </Text>
              ) : null}

              <View style={styles.serviceActions}>
                <Button
                  title={service.is_active ? 'Desativar' : 'Ativar'}
                  variant="ghost"
                  size="md"
                  onPress={() => void handleToggleActive(service)}
                />
                <Button
                  title="Excluir"
                  variant="ghost"
                  size="md"
                  onPress={() => setDeleteTarget(service)}
                />
              </View>
            </Card>
            );
          })}
        </View>
      )}

      <ModalSheet
        visible={modalOpen}
        title={editing ? 'Editar serviço' : 'Novo serviço'}
        subtitle="Preço, duração, ciclo de retorno e fotos de antes e depois."
        onClose={() => setModalOpen(false)}
        size="lg"
        footer={
          <Button
            title={uploading ? 'Enviando fotos...' : 'Salvar serviço'}
            size="lg"
            loading={saving}
            disabled={saving}
            onPress={() => void handleSave()}
          />
        }
      >
        {formError ? <ErrorBanner message={formError} /> : null}

        <TextField
          label="Nome do serviço"
          value={form.name}
          onChangeText={(value) => {
            setForm((current) => ({ ...current, name: value }));
            setFieldErrors((current) => ({ ...current, name: undefined }));
          }}
          placeholder="Ex.: Pernas Completas"
          autoCapitalize="words"
          error={fieldErrors.name}
          required
        />

        <View style={styles.formSection}>
          <Text style={styles.formLabel}>Categoria</Text>
          <View style={styles.chipRow}>
            {formCategories.map((category) => (
              <Chip
                key={category}
                label={category}
                selected={form.category === category}
                onPress={() => setForm((current) => ({ ...current, category }))}
                size="md"
              />
            ))}
          </View>
          {fieldErrors.category ? (
            <Text style={styles.fieldError}>{fieldErrors.category}</Text>
          ) : null}
        </View>

        <TextField
          label="Descrição (opcional)"
          value={form.description}
          onChangeText={(value) => setForm((current) => ({ ...current, description: value }))}
          placeholder="Detalhes do atendimento"
          multiline
          error={fieldErrors.description}
        />

        <View style={styles.formRow}>
          <View style={styles.formField}>
            <TextField
              label="Preço (R$)"
              value={form.price}
              onChangeText={(value) => {
                setForm((current) => ({ ...current, price: sanitizeCurrencyInput(value) }));
                setFieldErrors((current) => ({ ...current, price: undefined }));
              }}
              onBlur={() => {
                setForm((current) => ({
                  ...current,
                  price: numberToCurrencyInput(currencyInputToNumber(current.price)),
                }));
              }}
              placeholder="0,00"
              keyboardType="number-pad"
              leftIcon="cash-outline"
              error={fieldErrors.price}
            />
          </View>
          <View style={styles.formField}>
            <TextField
              label="Duração (min)"
              value={form.durationMinutes}
              onChangeText={(value) => {
                setForm((current) => ({
                  ...current,
                  durationMinutes: value.replace(/\D/g, '').slice(0, 3),
                }));
                setFieldErrors((current) => ({ ...current, durationMinutes: undefined }));
              }}
              placeholder="30"
              keyboardType="number-pad"
              leftIcon="time-outline"
              error={fieldErrors.durationMinutes}
              required
            />
          </View>
        </View>

        <View style={styles.formSection}>
          <Text style={styles.formLabel}>Atalhos de duração</Text>
          <View style={styles.chipRow}>
            {DURATION_SHORTCUTS.map((minutes) => (
              <Chip
                key={minutes}
                label={`${minutes} min`}
                selected={form.durationMinutes === String(minutes)}
                onPress={() =>
                  setForm((current) => ({ ...current, durationMinutes: String(minutes) }))
                }
                size="md"
              />
            ))}
          </View>
        </View>

        <TextField
          label="Ciclo de retorno (dias, opcional)"
          value={form.returnCycleDays}
          onChangeText={(value) => {
            setForm((current) => ({
              ...current,
              returnCycleDays: value.replace(/\D/g, '').slice(0, 3),
            }));
            setFieldErrors((current) => ({ ...current, returnCycleDays: undefined }));
          }}
          placeholder="Ex.: 30"
          keyboardType="number-pad"
          leftIcon="refresh-outline"
          hint="Usado no lembrete de retorno da cliente."
          error={fieldErrors.returnCycleDays}
        />

        <TextField
          label="Pontos de fidelidade"
          value={form.loyaltyPoints}
          onChangeText={(value) => {
            setForm((current) => ({
              ...current,
              loyaltyPoints: value.replace(/\D/g, '').slice(0, 3),
            }));
            setFieldErrors((current) => ({ ...current, loyaltyPoints: undefined }));
          }}
          placeholder="1"
          keyboardType="number-pad"
          leftIcon="gift-outline"
          hint={
            form.isPromotionalPackage
              ? 'Ignorado para pacotes promocionais: este serviço não gera pontos nem aceita desconto.'
              : 'Pontos creditados ao concluir um atendimento com este serviço (usado se os pontos por visita forem 0).'
          }
          error={fieldErrors.loyaltyPoints}
        />

        <SwitchRow
          label="Pacote promocional"
          description="Não aceita desconto por pontos e não gera pontos de fidelidade. Em agendamento misto, os demais serviços continuam elegíveis."
          value={form.isPromotionalPackage}
          onValueChange={(value) =>
            setForm((current) => ({ ...current, isPromotionalPackage: value }))
          }
        />

        {form.isPromotionalPackage ? (
          <View style={styles.formSection}>
            <View style={styles.formRow}>
              <View style={styles.formField}>
                <TextField
                  label="Data de início"
                  value={form.promoStartDate}
                  onChangeText={(value) => {
                    setForm((current) => ({
                      ...current,
                      promoStartDate: formatBirthDateInput(value),
                    }));
                    setFieldErrors((current) => ({ ...current, promoStartDate: undefined }));
                  }}
                  placeholder="DD/MM/AAAA"
                  keyboardType="number-pad"
                  leftIcon="calendar-outline"
                  hint="Primeiro dia em que o pacote aparece para as clientes."
                  error={fieldErrors.promoStartDate}
                  required
                />
              </View>
              <View style={styles.formField}>
                <TextField
                  label="Data final"
                  value={form.promoEndDate}
                  onChangeText={(value) => {
                    setForm((current) => ({
                      ...current,
                      promoEndDate: formatBirthDateInput(value),
                    }));
                    setFieldErrors((current) => ({ ...current, promoEndDate: undefined }));
                  }}
                  placeholder="DD/MM/AAAA"
                  keyboardType="number-pad"
                  leftIcon="calendar-outline"
                  hint="Último dia válido; no dia seguinte ele é desativado."
                  error={fieldErrors.promoEndDate}
                  required
                />
              </View>
            </View>
            <Text style={styles.formHint}>
              Após a data final, edite as datas e ative o mesmo pacote para reutilizá-lo.
            </Text>
          </View>
        ) : null}

        <SwitchRow
          label="Serviço ativo"
          description="Serviços inativos não aparecem para as clientes."
          value={form.isActive}
          onValueChange={(value) => setForm((current) => ({ ...current, isActive: value }))}
        />

        <View style={styles.formSection}>
          <View style={styles.photosHeader}>
            <Text style={styles.formLabel}>Fotos antes e depois</Text>
            <Button
              title="Adicionar fotos"
              variant="outline"
              size="md"
              leftIcon={<Ionicons name="images-outline" size={18} color={colors.primary} />}
              onPress={() => void handlePickImages()}
            />
          </View>

          {existingImages.length === 0 && pendingImages.length === 0 ? (
            <Text style={styles.emptyText}>Nenhuma foto cadastrada.</Text>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.imageRow}
            >
              {existingImages.map((url) => (
                <View key={url} style={styles.photoWrapper}>
                  <Image source={{ uri: url }} style={styles.photo} />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Remover foto"
                    onPress={() => {
                      setExistingImages((current) => current.filter((item) => item !== url));
                      setRemovedImages((current) => [...current, url]);
                    }}
                    style={styles.photoRemove}
                  >
                    <Ionicons name="close" size={14} color={colors.white} />
                  </Pressable>
                </View>
              ))}
              {pendingImages.map((photo, index) => (
                <View key={`${photo.preview}-${index}`} style={styles.photoWrapper}>
                  <Image source={{ uri: photo.preview }} style={styles.photo} />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Remover foto"
                    onPress={() =>
                      setPendingImages((current) =>
                        current.filter((_, itemIndex) => itemIndex !== index),
                      )
                    }
                    style={styles.photoRemove}
                  >
                    <Ionicons name="close" size={14} color={colors.white} />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          )}
        </View>
      </ModalSheet>

      <ConfirmDialog
        visible={deleteTarget !== null}
        title="Excluir serviço"
        message={
          deleteTarget
            ? `Excluir "${deleteTarget.name}"? Se ele já foi usado em agendamentos, a exclusão será bloqueada.`
            : ''
        }
        confirmLabel="Excluir"
        tone="danger"
        loading={deleteLoading}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  newButton: {
    paddingHorizontal: spacing.lg,
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  loading: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  list: {
    gap: spacing.md,
  },
  serviceCard: {
    gap: spacing.md,
  },
  serviceHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  cardBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: spacing.xs,
  },
  serviceTitle: {
    flex: 1,
    gap: 2,
  },
  serviceName: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  serviceCategory: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  serviceMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  metaItem: {
    minWidth: 70,
    gap: 2,
  },
  metaLabel: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  metaValue: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  imageRow: {
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  thumbnail: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  serviceDescription: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    lineHeight: 18,
  },
  promoValidity: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  promoValidityExpired: {
    color: colors.danger,
  },
  serviceActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  formSection: {
    gap: spacing.sm,
  },
  formLabel: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  formRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  formField: {
    flex: 1,
  },
  fieldError: {
    fontSize: fontSize.xs,
    color: colors.danger,
  },
  formHint: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  photosHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  photoWrapper: {
    position: 'relative',
  },
  photo: {
    width: 84,
    height: 84,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  photoRemove: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(47, 40, 55, 0.7)',
  },
  emptyText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    fontStyle: 'italic',
  },
});
