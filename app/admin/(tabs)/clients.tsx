import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { Screen } from '@/components/ui/Screen';
import { SwitchRow } from '@/components/ui/SwitchRow';
import { TextField } from '@/components/ui/TextField';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/store/auth-context';
import { listClients, getClientDetail, saveAnamnesis, updateClientProfile, listRedemptions, approveRedemption, rejectRedemption, deleteClient } from '@/services/admin';
import { waiveClientFine } from '@/services/scheduling';
import { formatCurrencyBRL } from '@/utils/currency';
import { formatDateBr, formatSalonDateTime } from '@/utils/date';
import { getErrorMessage } from '@/utils/errors';
import { getInitials, normalizeSearch } from '@/utils/text';
import { formatCpf } from '@/utils/cpf';
import { formatBirthDateInput, isoToBirthDateInput } from '@/utils/date';
import { formatWhatsapp } from '@/utils/phone';
import { validateClientProfileForm } from '@/utils/client';
import { isUniqueViolation } from '@/utils/errors';
import type { Anamnesis, Appointment, LoyaltyRedemption, User } from '@/types/database';

export default function AdminClientsScreen() {
  const { profile: adminProfile } = useAuth();
  const [clients, setClients] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof getClientDetail>> | null>(null);
  const [clientRedemptions, setClientRedemptions] = useState<LoyaltyRedemption[]>([]);

  const [anamnesisDraft, setAnamnesisDraft] = useState<{
    uses_acids: boolean;
    allergies: string;
    is_pregnant: boolean;
    skin_observations: string;
  }>({
    uses_acids: false,
    allergies: '',
    is_pregnant: false,
    skin_observations: '',
  });
  const [editingAnamnesis, setEditingAnamnesis] = useState(false);
  const [savingAnamnesis, setSavingAnamnesis] = useState(false);

  const [waiveLoading, setWaiveLoading] = useState(false);
  const [waiveConfirm, setWaiveConfirm] = useState(false);

  const [editingProfile, setEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: '',
    whatsapp: '',
    cpf: '',
    birthDate: '',
  });
  const [profileErrors, setProfileErrors] = useState<Partial<Record<'name' | 'whatsapp' | 'cpf' | 'birthDate', string>>>({});
  const [profileFormError, setProfileFormError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deletingClient, setDeletingClient] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const list = await listClients();
      setClients(list);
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

  const filteredClients = useMemo(() => {
    const needle = normalizeSearch(search);
    if (!needle) return clients;
    return clients.filter((client) => {
      const haystack = normalizeSearch(
        `${client.name} ${client.cpf ?? ''} ${client.whatsapp ?? ''} ${client.email}`,
      );
      return haystack.includes(needle);
    });
  }, [clients, search]);

  const totalPendingFine = clients.reduce(
    (sum, client) => sum + (client.pending_fine_amount ?? 0),
    0,
  );

  async function openDetail(clientId: string) {
    setSelectedId(clientId);
    setDetailLoading(true);
    setDetailError(null);
    setDetail(null);
    setEditingAnamnesis(false);
    setDeleteConfirm(false);

    try {
      const result = await getClientDetail(clientId);
      setDetail(result);
      setClientRedemptions(await listRedemptions(undefined, clientId));
      setAnamnesisDraft({
        uses_acids: result.anamnesis?.uses_acids ?? false,
        allergies: result.anamnesis?.allergies ?? '',
        is_pregnant: result.anamnesis?.is_pregnant ?? false,
        skin_observations: result.anamnesis?.skin_observations ?? '',
      });
      setProfileForm({
        name: result.user.name ?? '',
        whatsapp: result.user.whatsapp ? formatWhatsapp(result.user.whatsapp) : '',
        cpf: result.user.cpf ? formatCpf(result.user.cpf) : '',
        birthDate: isoToBirthDateInput(result.user.birth_date),
      });
      setEditingProfile(false);
      setProfileErrors({});
      setProfileFormError(null);
    } catch (detailLoadError) {
      setDetailError(getErrorMessage(detailLoadError));
    } finally {
      setDetailLoading(false);
    }
  }

  function closeDetail() {
    setSelectedId(null);
    setDetail(null);
    setDetailError(null);
    setClientRedemptions([]);
    setEditingAnamnesis(false);
    setDeleteConfirm(false);
  }

  async function handleApproveRedemption(id: string) {
    if (!detail) return;
    try {
      await approveRedemption(id, adminProfile?.id ?? '');
      setSuccess('Resgate aprovado.');
      setClientRedemptions(await listRedemptions(undefined, detail.user.id));
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function handleRejectRedemption(id: string) {
    if (!detail) return;
    try {
      await rejectRedemption(id, adminProfile?.id ?? '');
      setSuccess('Resgate recusado.');
      setClientRedemptions(await listRedemptions(undefined, detail.user.id));
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function handleSaveAnamnesis() {
    if (!selectedId) return;
    setSavingAnamnesis(true);
    try {
      const saved = await saveAnamnesis(selectedId, {
        uses_acids: anamnesisDraft.uses_acids,
        allergies: anamnesisDraft.allergies.trim() || null,
        is_pregnant: anamnesisDraft.is_pregnant,
        skin_observations: anamnesisDraft.skin_observations.trim() || null,
      });
      setDetail((current) =>
        current ? { ...current, anamnesis: saved } : current,
      );
      setEditingAnamnesis(false);
      setSuccess('Ficha de anamnese salva.');
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setSavingAnamnesis(false);
    }
  }

  async function handleSaveProfile() {
    if (!selectedId || savingProfile) return;

    const { errors, payload } = validateClientProfileForm(profileForm);

    setProfileErrors(errors);
    setProfileFormError(null);

    if (!payload) return;

    setSavingProfile(true);
    try {
      await updateClientProfile(selectedId, payload);
      setSuccess('Cadastro atualizado.');
      setEditingProfile(false);
      await openDetail(selectedId);
      await load();
    } catch (saveError) {
      if (isUniqueViolation(saveError, 'users_cpf_unique')) {
        setProfileErrors({ cpf: 'Este CPF já está cadastrado.' });
      } else {
        setProfileFormError(getErrorMessage(saveError));
      }
    } finally {
      setSavingProfile(false);
    }
  }
  async function handleWaive() {
    if (!selectedId || !detail) return;
    setWaiveLoading(true);
    try {
      await waiveClientFine(selectedId);
      setSuccess('Multa perdoada.');
      setWaiveConfirm(false);
      await openDetail(selectedId);
      await load();
    } catch (waiveError) {
      setError(getErrorMessage(waiveError));
      setWaiveConfirm(false);
    } finally {
      setWaiveLoading(false);
    }
  }

  async function handleDeleteClient() {
    if (!selectedId || !detail || deletingClient) return;
    setDeletingClient(true);
    try {
      await deleteClient(selectedId);
      setSuccess('Cadastro excluído.');
      setDeleteConfirm(false);
      closeDetail();
      await load();
    } catch (deleteError) {
      setError(getErrorMessage(deleteError));
      setDeleteConfirm(false);
    } finally {
      setDeletingClient(false);
    }
  }

  async function handleWhatsApp(client: User) {
    const digits = (client.whatsapp ?? '').replace(/\D/g, '');
    if (!digits) return;
    const url = `https://wa.me/55${digits}`;
    const supported = await Linking.canOpenURL(url);
    if (supported) await Linking.openURL(url);
  }

  const serviceMap = useMemo(() => {
    const map = new Map<string, string>();
    (detail?.services ?? []).forEach((service) => {
      map.set(service.id, service.name);
    });
    return map;
  }, [detail?.services]);

  function appointmentServices(appointment: Appointment): string {
    return appointment.service_ids
      .map((id) => serviceMap.get(id) ?? 'Serviço')
      .join(' + ');
  }

  return (
    <Screen scroll>
      <AdminHeader
        title="Clientes"
        subtitle={`${clients.length} cadastradas · ${formatCurrencyBRL(totalPendingFine)} em multas pendentes`}
      />

      {success ? <ErrorBanner message={success} tone="info" /> : null}
      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      <TextField
        label="Buscar cliente"
        value={search}
        onChangeText={setSearch}
        placeholder="Nome, CPF ou WhatsApp"
        leftIcon="search-outline"
        autoCapitalize="words"
      />

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : filteredClients.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title="Nenhuma cliente encontrada"
          description="Ajuste a busca ou aguarde novos cadastros."
        />
      ) : (
        <View style={styles.list}>
          {filteredClients.map((client) => (
            <Card key={client.id} style={styles.clientCard} onPress={() => void openDetail(client.id)}>
              <View style={styles.clientRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{getInitials(client.name)}</Text>
                </View>
                <View style={styles.clientInfo}>
                  <Text style={styles.clientName} numberOfLines={1}>
                    {client.name}
                  </Text>
                  <Text style={styles.clientMeta} numberOfLines={1}>
                    {client.whatsapp ? client.whatsapp : 'Sem WhatsApp'} · {client.email}
                  </Text>
                </View>
                <View style={styles.badges}>
                  {client.pending_fine_amount > 0 ? (
                    <Badge label="Multa" tone="danger" />
                  ) : null}
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </View>
              </View>
            </Card>
          ))}
        </View>
      )}

      <ModalSheet
        visible={selectedId !== null}
        title={detail?.user.name ?? 'Cliente'}
        subtitle={detail?.user.email}
        onClose={closeDetail}
        size="lg"
      >
        {detailLoading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : detailError ? (
          <ErrorBanner message={detailError} />
        ) : detail ? (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.detailContent}>
            <View style={styles.detailHeader}>
              <View style={styles.avatarLarge}>
                <Text style={styles.avatarLargeText}>{getInitials(detail.user.name)}</Text>
              </View>
              <View style={styles.detailHeaderText}>
                <Text style={styles.detailName}>{detail.user.name}</Text>
                <Text style={styles.detailMeta}>{detail.user.email}</Text>
                {detail.user.whatsapp ? (
                  <Text style={styles.detailMeta}>{detail.user.whatsapp}</Text>
                ) : null}
                {detail.user.cpf ? (
                  <Text style={styles.detailMeta}>CPF {formatCpf(detail.user.cpf)}</Text>
                ) : null}
                {detail.user.birth_date ? (
                  <Text style={styles.detailMeta}>
                    Nascimento {formatDateBr(detail.user.birth_date)}
                  </Text>
                ) : null}
              </View>
            </View>

            <Card style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>Dados cadastrais</Text>
                {!editingProfile ? (
                  <Button
                    title="Editar"
                    variant="ghost"
                    size="md"
                    onPress={() => setEditingProfile(true)}
                  />
                ) : null}
              </View>

              {profileFormError ? <ErrorBanner message={profileFormError} /> : null}

              {editingProfile ? (
                <View style={styles.form}>
                  <TextField
                    label="Nome completo"
                    value={profileForm.name}
                    onChangeText={(value) => {
                      setProfileForm((current) => ({ ...current, name: value }));
                      setProfileErrors((current) => ({ ...current, name: undefined }));
                    }}
                    autoCapitalize="words"
                    error={profileErrors.name}
                    required
                  />
                  <TextField
                    label="WhatsApp"
                    value={profileForm.whatsapp}
                    onChangeText={(value) => {
                      setProfileForm((current) => ({
                        ...current,
                        whatsapp: formatWhatsapp(value),
                      }));
                      setProfileErrors((current) => ({ ...current, whatsapp: undefined }));
                    }}
                    keyboardType="phone-pad"
                    maxLength={16}
                    error={profileErrors.whatsapp}
                    required
                  />
                  <TextField
                    label="CPF"
                    value={profileForm.cpf}
                    onChangeText={(value) => {
                      setProfileForm((current) => ({ ...current, cpf: formatCpf(value) }));
                      setProfileErrors((current) => ({ ...current, cpf: undefined }));
                    }}
                    keyboardType="number-pad"
                    maxLength={14}
                    error={profileErrors.cpf}
                    required
                  />
                  <TextField
                    label="Data de nascimento"
                    value={profileForm.birthDate}
                    onChangeText={(value) => {
                      setProfileForm((current) => ({
                        ...current,
                        birthDate: formatBirthDateInput(value),
                      }));
                      setProfileErrors((current) => ({ ...current, birthDate: undefined }));
                    }}
                    keyboardType="number-pad"
                    maxLength={10}
                    error={profileErrors.birthDate}
                    required
                  />
                  <View style={styles.formActions}>
                    <Button
                      title="Cancelar"
                      variant="ghost"
                      disabled={savingProfile}
                      onPress={() => {
                        setEditingProfile(false);
                        setProfileErrors({});
                        setProfileFormError(null);
                        if (detail) {
                          setProfileForm({
                            name: detail.user.name ?? '',
                            whatsapp: detail.user.whatsapp ? formatWhatsapp(detail.user.whatsapp) : '',
                            cpf: detail.user.cpf ? formatCpf(detail.user.cpf) : '',
                            birthDate: isoToBirthDateInput(detail.user.birth_date),
                          });
                        }
                      }}
                    />
                    <Button
                      title="Salvar cadastro"
                      loading={savingProfile}
                      disabled={savingProfile}
                      onPress={() => void handleSaveProfile()}
                    />
                  </View>
                </View>
              ) : (
                <View style={styles.profileView}>
                  <View style={styles.profileRow}>
                    <Text style={styles.profileLabel}>Nome</Text>
                    <Text style={styles.profileValue}>{detail.user.name}</Text>
                  </View>
                  <View style={styles.profileRow}>
                    <Text style={styles.profileLabel}>E-mail</Text>
                    <Text style={styles.profileValue}>{detail.user.email}</Text>
                  </View>
                  <View style={styles.profileRow}>
                    <Text style={styles.profileLabel}>WhatsApp</Text>
                    <Text style={styles.profileValue}>
                      {detail.user.whatsapp ? formatWhatsapp(detail.user.whatsapp) : '—'}
                    </Text>
                  </View>
                  <View style={styles.profileRow}>
                    <Text style={styles.profileLabel}>CPF</Text>
                    <Text style={styles.profileValue}>
                      {detail.user.cpf ? formatCpf(detail.user.cpf) : '—'}
                    </Text>
                  </View>
                  <View style={styles.profileRow}>
                    <Text style={styles.profileLabel}>Nascimento</Text>
                    <Text style={styles.profileValue}>
                      {isoToBirthDateInput(detail.user.birth_date) || '—'}
                    </Text>
                  </View>
                </View>
              )}
            </Card>

            <View style={styles.actionRow}>
              {detail.user.whatsapp ? (
                <Button
                  title="WhatsApp"
                  variant="secondary"
                  leftIcon={<Ionicons name="logo-whatsapp" size={18} color={colors.primaryDark} />}
                  onPress={() => void handleWhatsApp(detail.user)}
                />
              ) : null}
              {detail.user.pending_fine_amount > 0 ? (
                <Button
                  title={`Perdoar multa (${formatCurrencyBRL(detail.user.pending_fine_amount)})`}
                  variant="outline"
                  onPress={() => setWaiveConfirm(true)}
                />
              ) : null}
              {detail.user.role === 'client' && detail.user.id !== adminProfile?.id ? (
                <Button
                  title="Excluir cadastro"
                  variant="danger"
                  leftIcon={<Ionicons name="trash-outline" size={18} color={colors.white} />}
                  onPress={() => setDeleteConfirm(true)}
                />
              ) : null}
            </View>

            <Card style={styles.card}>
              <Text style={styles.cardTitle}>Fidelidade</Text>
              <View style={styles.statsRow}>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{detail.loyalty?.points ?? 0}</Text>
                  <Text style={styles.statLabel}>Pontos</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{detail.loyalty?.total_completed ?? 0}</Text>
                  <Text style={styles.statLabel}>Atendimentos</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={[styles.statValue, { color: colors.danger }]}>
                    {formatCurrencyBRL(detail.user.pending_fine_amount)}
                  </Text>
                  <Text style={styles.statLabel}>Multa pendente</Text>
                </View>
              </View>
            </Card>

            <Card style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>Resgates de fidelidade</Text>
              </View>
              {clientRedemptions.length === 0 ? (
                <Text style={styles.emptyText}>Nenhum resgate solicitado.</Text>
              ) : (
                <View style={styles.redemptionList}>
                  {clientRedemptions.map((redemption) => (
                    <View key={redemption.id} style={styles.redemptionRow}>
                      <View style={styles.redemptionInfo}>
                        <Text style={styles.redemptionDescription} numberOfLines={1}>
                          {redemption.reward_description}
                        </Text>
                        <Text style={styles.redemptionMeta}>
                          {redemption.points_spent} pontos ·{' '}
                          {new Date(redemption.created_at).toLocaleDateString('pt-BR')}
                        </Text>
                      </View>
                      <View style={styles.redemptionActions}>
                        <Badge
                          label={
                            redemption.status === 'pending'
                              ? 'Pendente'
                              : redemption.status === 'approved'
                                ? 'Aprovado'
                                : 'Recusado'
                          }
                          tone={
                            redemption.status === 'pending'
                              ? 'warning'
                              : redemption.status === 'approved'
                                ? 'success'
                                : 'danger'
                          }
                        />
                        {redemption.status === 'pending' ? (
                          <View style={styles.redemptionButtons}>
                            <Button
                              title="Aprovar"
                              variant="secondary"
                              size="md"
                              onPress={() => void handleApproveRedemption(redemption.id)}
                            />
                            <Button
                              title="Recusar"
                              variant="ghost"
                              size="md"
                              onPress={() => void handleRejectRedemption(redemption.id)}
                            />
                          </View>
                        ) : null}
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </Card>

            <Card style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>Anamnese</Text>
                {!editingAnamnesis ? (
                  <Button
                    title="Editar"
                    variant="ghost"
                    size="md"
                    onPress={() => setEditingAnamnesis(true)}
                  />
                ) : null}
              </View>

              {editingAnamnesis ? (
                <View style={styles.form}>
                  <SwitchRow
                    label="Usa ácidos"
                    value={anamnesisDraft.uses_acids}
                    onValueChange={(value) =>
                      setAnamnesisDraft((current) => ({ ...current, uses_acids: value }))
                    }
                  />
                  <SwitchRow
                    label="Gestante"
                    value={anamnesisDraft.is_pregnant}
                    onValueChange={(value) =>
                      setAnamnesisDraft((current) => ({ ...current, is_pregnant: value }))
                    }
                  />
                  <TextField
                    label="Alergias"
                    value={anamnesisDraft.allergies}
                    onChangeText={(value) =>
                      setAnamnesisDraft((current) => ({ ...current, allergies: value }))
                    }
                    placeholder="Nenhuma"
                    multiline
                  />
                  <TextField
                    label="Observações de pele"
                    value={anamnesisDraft.skin_observations}
                    onChangeText={(value) =>
                      setAnamnesisDraft((current) => ({ ...current, skin_observations: value }))
                    }
                    placeholder="Sensibilidade, manchas, etc."
                    multiline
                  />
                  <View style={styles.formActions}>
                    <Button
                      title="Cancelar"
                      variant="ghost"
                      disabled={savingAnamnesis}
                      onPress={() => setEditingAnamnesis(false)}
                    />
                    <Button
                      title="Salvar ficha"
                      loading={savingAnamnesis}
                      disabled={savingAnamnesis}
                      onPress={() => void handleSaveAnamnesis()}
                    />
                  </View>
                </View>
              ) : (
                <View style={styles.anamnesisView}>
                  <View style={styles.anamnesisRow}>
                    <Text style={styles.anamnesisLabel}>Ácidos</Text>
                    <Text style={styles.anamnesisValue}>
                      {detail.anamnesis?.uses_acids ? 'Sim' : 'Não'}
                    </Text>
                  </View>
                  <View style={styles.anamnesisRow}>
                    <Text style={styles.anamnesisLabel}>Gestante</Text>
                    <Text style={styles.anamnesisValue}>
                      {detail.anamnesis?.is_pregnant ? 'Sim' : 'Não'}
                    </Text>
                  </View>
                  <View style={styles.anamnesisRow}>
                    <Text style={styles.anamnesisLabel}>Alergias</Text>
                    <Text style={styles.anamnesisValue}>
                      {detail.anamnesis?.allergies || 'Nenhuma informada'}
                    </Text>
                  </View>
                  <View style={styles.anamnesisRow}>
                    <Text style={styles.anamnesisLabel}>Observações</Text>
                    <Text style={styles.anamnesisValue}>
                      {detail.anamnesis?.skin_observations || 'Nenhuma'}
                    </Text>
                  </View>
                </View>
              )}
            </Card>

            <Card style={styles.card}>
              <Text style={styles.cardTitle}>Últimos agendamentos</Text>
              {detail.appointments.length === 0 ? (
                <Text style={styles.emptyText}>Nenhum agendamento registrado.</Text>
              ) : (
                <View style={styles.appointmentList}>
                  {detail.appointments.map((appointment) => (
                    <View key={appointment.id} style={styles.appointmentRow}>
                      <View style={styles.appointmentInfo}>
                        <Text style={styles.appointmentDate}>
                          {formatSalonDateTime(appointment.start_time)}
                        </Text>
                        <Text style={styles.appointmentServices} numberOfLines={1}>
                          {appointmentServices(appointment)}
                        </Text>
                      </View>
                      <View style={styles.appointmentMeta}>
                        <Badge
                          label={statusLabel(appointment.status)}
                          tone={statusTone(appointment.status)}
                        />
                        <Text style={styles.appointmentPrice}>
                          {formatCurrencyBRL(appointment.total_price)}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </Card>
          </ScrollView>
        ) : null}
      </ModalSheet>

      <ConfirmDialog
        visible={waiveConfirm}
        title="Perdoar multa"
        message={
          detail
            ? `Zerar a multa pendente de ${detail.user.name} (${formatCurrencyBRL(
                detail.user.pending_fine_amount,
              )})?`
            : ''
        }
        confirmLabel="Perdoar"
        loading={waiveLoading}
        onConfirm={() => void handleWaive()}
        onClose={() => setWaiveConfirm(false)}
      />

      <ConfirmDialog
        visible={deleteConfirm}
        title="Excluir cadastro"
        message={
          detail
            ? `Excluir o cadastro de ${detail.user.name}? O login, os dados pessoais, agendamentos, fidelidade e anamnese serão removidos. Esta ação não pode ser desfeita.`
            : ''
        }
        confirmLabel="Excluir cadastro"
        tone="danger"
        loading={deletingClient}
        onConfirm={() => void handleDeleteClient()}
        onClose={() => setDeleteConfirm(false)}
      />
    </Screen>
  );
}

function statusLabel(status: Appointment['status']): string {
  const labels: Record<Appointment['status'], string> = {
    scheduled: 'Aguardando',
    confirmed: 'Confirmado',
    completed: 'Concluído',
    canceled: 'Cancelado',
    no_show: 'Falta',
  };
  return labels[status];
}

function statusTone(status: Appointment['status']): 'warning' | 'success' | 'primary' | 'muted' | 'danger' {
  switch (status) {
    case 'scheduled':
      return 'warning';
    case 'confirmed':
      return 'success';
    case 'completed':
      return 'primary';
    case 'canceled':
      return 'muted';
    case 'no_show':
      return 'danger';
  }
}

const styles = StyleSheet.create({
  loading: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  list: {
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  clientCard: {
    padding: spacing.md,
  },
  clientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  avatarText: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  clientInfo: {
    flex: 1,
    gap: 2,
  },
  clientName: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  clientMeta: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  detailContent: {
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatarLarge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  avatarLargeText: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  detailHeaderText: {
    flex: 1,
    gap: 2,
  },
  detailName: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.text,
  },
  detailMeta: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  card: {
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  statValue: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.text,
  },
  statLabel: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  form: {
    gap: spacing.md,
  },
  formActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  anamnesisView: {
    gap: spacing.sm,
  },
  anamnesisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  anamnesisLabel: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.textMuted,
  },
  anamnesisValue: {
    flex: 1,
    fontSize: fontSize.sm,
    color: colors.text,
    textAlign: 'right',
  },
  appointmentList: {
    gap: spacing.sm,
  },
  appointmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  appointmentInfo: {
    flex: 1,
    gap: 2,
  },
  appointmentDate: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.text,
  },
  appointmentServices: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  appointmentMeta: {
    alignItems: 'flex-end',
    gap: 4,
  },
  appointmentPrice: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.text,
  },
  emptyText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    fontStyle: 'italic',
  },
  redemptionList: {
    gap: spacing.sm,
  },
  redemptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  redemptionInfo: {
    flex: 1,
    gap: 2,
  },
  redemptionDescription: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  redemptionMeta: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  redemptionActions: {
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  redemptionButtons: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  profileView: {
    gap: spacing.sm,
  },
  profileRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  profileLabel: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.textMuted,
  },
  profileValue: {
    flex: 1,
    fontSize: fontSize.sm,
    color: colors.text,
    textAlign: 'right',
  },
});
