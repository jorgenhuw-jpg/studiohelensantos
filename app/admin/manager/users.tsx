import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { AdminHeader, HeaderIconButton } from '@/components/ui/AdminHeader';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { colors, fontSize, radius, spacing } from '@/constants/theme';
import { changeUserRole, getManagedUsers } from '@/services/manager';
import { useAuth } from '@/store/auth-context';
import type { User, UserRole } from '@/types/database';
import { getErrorMessage } from '@/utils/errors';
import { getRoleLabel } from '@/utils/profile';

const ROLES: readonly UserRole[] = ['client', 'admin', 'admin_manager'];

const ROLE_TONES: Record<UserRole, 'muted' | 'primary' | 'accent'> = {
  client: 'muted',
  admin: 'primary',
  admin_manager: 'accent',
};

const ROLE_HINTS: Record<UserRole, string> = {
  client: 'Área da cliente',
  admin: 'Painel da administradora',
  admin_manager: 'Acesso ilimitado',
};

export default function ManagerUsersScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editing, setEditing] = useState<User | null>(null);
  const [pending, setPending] = useState<{ user: User; role: UserRole } | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setUsers(await getManagedUsers());
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return users;
    return users.filter(
      (item) =>
        item.name.toLowerCase().includes(term) || item.email.toLowerCase().includes(term),
    );
  }, [search, users]);

  async function handleChange() {
    if (!pending || saving) return;
    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      await changeUserRole(pending.user.id, pending.role);
      setSuccess(`${pending.user.name} agora é ${getRoleLabel(pending.role)}.`);
      setPending(null);
      setEditing(null);
      await load();
    } catch (reason) {
      setError(getErrorMessage(reason));
      setPending(null);
    } finally {
      setSaving(false);
    }
  }

  const isSelf = editing?.id === profile?.id;

  return (
    <Screen scroll>
      <AdminHeader
        title="Usuários e acessos"
        subtitle="Gerencie a hierarquia: Admin Manager > Administradora > Cliente."
        right={
          <HeaderIconButton
            icon="arrow-back-outline"
            accessibilityLabel="Voltar ao hub do Manager"
            onPress={() => router.back()}
          />
        }
      />

      {success ? <ErrorBanner message={success} tone="info" /> : null}
      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      <TextField
        label="Buscar usuário"
        value={search}
        onChangeText={setSearch}
        placeholder="Nome ou e-mail"
        leftIcon="search-outline"
        autoCapitalize="none"
      />

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title="Nenhum usuário encontrado"
          description="Ajuste a busca ou aguarde novos cadastros."
        />
      ) : (
        <View style={styles.list}>
          {filtered.map((user) => (
            <Card key={user.id} style={styles.row}>
              <View style={styles.rowText}>
                <Text style={styles.name}>{user.name}</Text>
                <Text style={styles.email}>{user.email}</Text>
                <View style={styles.badgeRow}>
                  <Badge label={getRoleLabel(user.role)} tone={ROLE_TONES[user.role]} size="md" />
                  {user.id === profile?.id ? <Badge label="Você" tone="muted" /> : null}
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Alterar acesso de ${user.name}`}
                onPress={() => {
                  setSuccess(null);
                  setEditing(user);
                }}
                style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}
              >
                <Ionicons name="create-outline" size={18} color={colors.primary} />
              </Pressable>
            </Card>
          ))}
        </View>
      )}

      <ModalSheet
        visible={editing !== null}
        title="Perfil de acesso"
        subtitle={editing?.name}
        onClose={() => setEditing(null)}
      >
        {isSelf ? (
          <ErrorBanner
            message="Você não pode alterar o seu próprio perfil de acesso."
            tone="warning"
          />
        ) : (
          <View style={styles.roleOptions}>
            {ROLES.map((role) => {
              const active = editing?.role === role;
              return (
                <Pressable
                  key={role}
                  accessibilityRole="button"
                  accessibilityLabel={`Definir como ${getRoleLabel(role)}`}
                  disabled={active}
                  onPress={() => editing && setPending({ user: editing, role })}
                  style={({ pressed }) => [
                    styles.roleOption,
                    active && styles.roleOptionActive,
                    pressed && !active && styles.pressed,
                  ]}
                >
                  <View style={styles.roleOptionText}>
                    <Text style={[styles.roleName, active && styles.roleNameActive]}>
                      {getRoleLabel(role)}
                    </Text>
                    <Text style={styles.roleHint}>{ROLE_HINTS[role]}</Text>
                  </View>
                  {active ? (
                    <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                  ) : (
                    <Ionicons name="chevron-forward-outline" size={20} color={colors.textMuted} />
                  )}
                </Pressable>
              );
            })}
          </View>
        )}
      </ModalSheet>

      <ConfirmDialog
        visible={pending !== null}
        title="Alterar perfil de acesso"
        message={
          pending
            ? `Alterar ${pending.user.name} de ${getRoleLabel(pending.user.role)} para ${getRoleLabel(pending.role)}?`
            : ''
        }
        confirmLabel="Alterar"
        loading={saving}
        onConfirm={() => void handleChange()}
        onClose={() => setPending(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: {
    padding: spacing.xxxl,
    alignItems: 'center',
  },
  list: {
    gap: spacing.md,
    marginTop: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  rowText: {
    flex: 1,
    gap: 4,
  },
  name: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  email: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
    alignItems: 'center',
  },
  editButton: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  pressed: {
    opacity: 0.7,
  },
  roleOptions: {
    gap: spacing.sm,
  },
  roleOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  roleOptionActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  roleOptionText: {
    flex: 1,
    gap: 2,
  },
  roleName: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  roleNameActive: {
    color: colors.primaryDark,
  },
  roleHint: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
});
