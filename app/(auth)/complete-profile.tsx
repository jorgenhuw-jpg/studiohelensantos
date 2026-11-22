import { Ionicons } from '@expo/vector-icons';
import { Link, Redirect } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BrandMark } from '@/components/brand/BrandMark';
import { ProfileErrorScreen } from '@/components/auth/ProfileErrorScreen';
import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LoadingScreen } from '@/components/ui/LoadingScreen';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { colors, fontSize, spacing } from '@/constants/theme';
import { saveClientProfile } from '@/services/users';
import { useAuth } from '@/store/auth-context';
import { formatCpf, isValidCpf, onlyDigits } from '@/utils/cpf';
import { birthDateToIso, formatBirthDateInput, isoToBirthDateInput } from '@/utils/date';
import { getErrorMessage, isUniqueViolation } from '@/utils/errors';
import { formatWhatsapp, isValidWhatsapp } from '@/utils/phone';
import { isAdminRole, isProfileComplete } from '@/utils/profile';

interface FieldErrors {
  name?: string;
  whatsapp?: string;
  cpf?: string;
  birthDate?: string;
}

export default function CompleteProfileScreen() {
  const {
    session,
    profile,
    profileError,
    isBootstrapping,
    refreshProfile,
    signOut,
  } = useAuth();

  const [name, setName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [cpf, setCpf] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const prefilled = useRef(false);

  useEffect(() => {
    if (!profile || prefilled.current) return;
    prefilled.current = true;

    setName(profile.name ?? '');
    setWhatsapp(formatWhatsapp(profile.whatsapp ?? ''));
    setCpf(formatCpf(profile.cpf ?? ''));
    setBirthDate(isoToBirthDateInput(profile.birth_date));
  }, [profile]);

  if (isBootstrapping) {
    return <LoadingScreen brand message="Verificando sua sessão..." />;
  }

  if (!session) {
    return <Redirect href="/login" />;
  }

  if (profileError) {
    return (
      <ProfileErrorScreen
        message={profileError}
        onRetry={refreshProfile}
        onSignOut={signOut}
      />
    );
  }

  if (!profile) {
    return <LoadingScreen message="Carregando seu perfil..." />;
  }

  if (isAdminRole(profile.role)) {
    return <Redirect href="/admin" />;
  }

  if (isProfileComplete(profile)) {
    return <Redirect href="/client" />;
  }

  function clearFieldError(field: keyof FieldErrors) {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function handleSubmit() {
    if (saving || !session || !profile) return;

    const trimmedName = name.trim();
    const digitsCpf = onlyDigits(cpf);
    const digitsWhatsapp = onlyDigits(whatsapp);
    const isoBirthDate = birthDateToIso(birthDate);

    const errors: FieldErrors = {};

    if (trimmedName.split(/\s+/).filter(Boolean).length < 2) {
      errors.name = 'Informe seu nome completo (nome e sobrenome).';
    }
    if (!isValidWhatsapp(digitsWhatsapp)) {
      errors.whatsapp = 'Informe um WhatsApp válido com DDD.';
    }
    if (!isValidCpf(digitsCpf)) {
      errors.cpf = 'CPF inválido. Confira os números digitados.';
    }
    if (!isoBirthDate) {
      errors.birthDate = 'Informe uma data válida no formato dd/mm/aaaa.';
    }

    setFieldErrors(errors);
    setFormError(null);

    if (Object.keys(errors).length > 0 || !isoBirthDate) {
      return;
    }

    setSaving(true);

    try {
      await saveClientProfile(
        session.user.id,
        profile.email || session.user.email || '',
        {
          name: trimmedName,
          whatsapp: digitsWhatsapp,
          cpf: digitsCpf,
          birth_date: isoBirthDate,
        },
      );

      // Atualiza o contexto; esta tela redireciona para /client ao concluir.
      refreshProfile();
      setSaving(false);
    } catch (saveError) {
      if (isUniqueViolation(saveError, 'users_cpf_unique')) {
        setFieldErrors({ cpf: 'Este CPF já está cadastrado. Fale com o salão.' });
      } else {
        setFormError(getErrorMessage(saveError));
      }
      setSaving(false);
    }
  }

  return (
    <Screen scroll centered keyboardAvoiding>
      <BrandMark compact />

      <View style={styles.header}>
        <Text style={styles.title}>Complete seu cadastro</Text>
        <Text style={styles.subtitle}>
          Precisamos de mais alguns dados para liberar seus agendamentos. Tudo é
          usado apenas no atendimento do Studio Helen Santos.
        </Text>
      </View>

      {formError ? <ErrorBanner message={formError} /> : null}

      <View style={styles.form}>
        <TextField
          label="Nome completo"
          value={name}
          onChangeText={(value) => {
            setName(value);
            clearFieldError('name');
          }}
          placeholder="Seu nome e sobrenome"
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          leftIcon="person-outline"
          error={fieldErrors.name}
          editable={!saving}
          required
        />

        <TextField
          label="WhatsApp"
          value={whatsapp}
          onChangeText={(value) => {
            setWhatsapp(formatWhatsapp(value));
            clearFieldError('whatsapp');
          }}
          placeholder="(11) 91234-5678"
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          leftIcon="logo-whatsapp"
          error={fieldErrors.whatsapp}
          hint="Com DDD. Usado para avisos do salão."
          maxLength={16}
          editable={!saving}
          required
        />

        <TextField
          label="CPF"
          value={cpf}
          onChangeText={(value) => {
            setCpf(formatCpf(value));
            clearFieldError('cpf');
          }}
          placeholder="000.000.000-00"
          keyboardType="number-pad"
          leftIcon="card-outline"
          error={fieldErrors.cpf}
          hint="Somente números. Não compartilhamos seu CPF."
          maxLength={14}
          editable={!saving}
          required
        />

        <TextField
          label="Data de nascimento"
          value={birthDate}
          onChangeText={(value) => {
            setBirthDate(formatBirthDateInput(value));
            clearFieldError('birthDate');
          }}
          placeholder="dd/mm/aaaa"
          keyboardType="number-pad"
          leftIcon="calendar-outline"
          error={fieldErrors.birthDate}
          maxLength={10}
          editable={!saving}
          required
        />

        <Button
          title="Salvar e continuar"
          size="lg"
          loading={saving}
          disabled={saving}
          leftIcon={<Ionicons name="checkmark-circle-outline" size={20} color={colors.white} />}
          onPress={handleSubmit}
        />
      </View>

      <View style={styles.footer}>
        <Link href="/login" style={styles.backLink}>
          Voltar para o login
        </Link>
        <Button
          title="Sair da conta"
          variant="ghost"
          onPress={() => void signOut()}
          style={styles.signOut}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: spacing.xl,
    marginBottom: spacing.xl,
    gap: spacing.sm,
  },
  title: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    textAlign: 'center',
    color: colors.text,
  },
  subtitle: {
    fontSize: fontSize.sm,
    lineHeight: 20,
    textAlign: 'center',
    color: colors.textMuted,
  },
  form: {
    gap: spacing.lg,
  },
  footer: {
    marginTop: spacing.xl,
    alignItems: 'center',
    gap: spacing.xs,
  },
  backLink: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.primary,
  },
  signOut: {
    marginTop: spacing.sm,
  },
});
