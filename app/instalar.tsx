import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { AlertDialog } from '@/components/ui/AlertDialog';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { colors, fontSize, radius, spacing } from '@/constants/theme';

type Device = 'android' | 'ios' | 'desktop';

const INSTALL_URL = 'https://studio-helen-santos.vercel.app/instalar';

function detectDevice(): Device {
  if (Platform.OS === 'android') return 'android';
  if (Platform.OS === 'ios') return 'ios';
  if (typeof navigator === 'undefined') return 'desktop';

  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

export default function InstallScreen() {
  const router = useRouter();
  const [device, setDevice] = useState<Device>('desktop');
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [dialog, setDialog] = useState<{ open: boolean; title: string; message: string }>({
    open: false,
    title: '',
    message: '',
  });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setDevice(detectDevice());

    const handler = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  async function handleInstall() {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice?.outcome === 'accepted') {
        setDeferredPrompt(null);
        setDialog({
          open: true,
          title: 'App instalado!',
          message: 'O Studio Helen Santos já está na sua tela inicial. Abra e faça login para começar.',
        });
      }
      return;
    }

    if (device === 'ios') {
      setDialog({
        open: true,
        title: 'Instalar no iPhone',
        message:
          'Abra este link no Safari, toque no botão Compartilhar (quadrado com seta para cima) e escolha “Adicionar à Tela de Início”. Depois é só abrir o ícone na tela inicial.',
      });
      return;
    }

    setDialog({
      open: true,
      title: 'Instalar no celular',
      message:
        'Abra este link no Chrome do Android, toque no menu ⋮ e escolha “Instalar app”. Se a opção não aparecer, use “Adicionar à Tela de Início”.',
    });
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(INSTALL_URL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setDialog({
        open: true,
        title: 'Copiar link',
        message: INSTALL_URL,
      });
    }
  }

  return (
    <Screen scroll>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={20} color={colors.text} />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>STUDIO HELEN SANTOS</Text>
          <Text style={styles.title}>Instale o aplicativo</Text>
        </View>
      </View>

      <Card style={styles.card}>
        <Text style={styles.intro}>
          Acesse seus agendamentos, cartão fidelidade e lembretes com um toque.
          Não precisa baixar nada de loja — é grátis e leva menos de um minuto.
        </Text>

        <View style={styles.qrBox}>
          <Image source={{ uri: '/instalar-qr.png' }} style={styles.qr} resizeMode="contain" />
          <Text style={styles.qrCaption}>Aponte a câmera do celular para o QR code</Text>
        </View>

        <Button title="Copiar link de instalação" variant="secondary" onPress={() => void handleCopy()} />
        {copied ? <Text style={styles.copied}>Link copiado!</Text> : null}
        <Text style={styles.link}>{INSTALL_URL}</Text>
      </Card>

      {device === 'ios' ? (
        <Card style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="logo-apple" size={22} color={colors.primary} />
            <Text style={styles.cardTitle}>iPhone / iPad</Text>
          </View>
          <Text style={styles.step}>1. Abra este link no navegador Safari.</Text>
          <Text style={styles.step}>2. Toque em Compartilhar (quadrado com seta para cima).</Text>
          <Text style={styles.step}>3. Escolha “Adicionar à Tela de Início”.</Text>
          <Text style={styles.step}>4. Confirme e abra o ícone na tela inicial.</Text>
          <Text style={styles.note}>
            Para receber lembretes no iPhone, use o app a partir da tela inicial (iOS 16.4 ou superior).
          </Text>
        </Card>
      ) : null}

      {device === 'android' ? (
        <Card style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="logo-android" size={22} color={colors.primary} />
            <Text style={styles.cardTitle}>Android</Text>
          </View>
          <Text style={styles.step}>1. Abra este link no Chrome.</Text>
          <Text style={styles.step}>2. Toque no menu ⋮ (canto superior direito).</Text>
          <Text style={styles.step}>3. Escolha “Instalar app” ou “Adicionar à Tela de Início”.</Text>
          <Text style={styles.step}>4. Confirme e abra o ícone na tela inicial.</Text>
        </Card>
      ) : null}

      {device === 'desktop' ? (
        <Card style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="desktop-outline" size={22} color={colors.primary} />
            <Text style={styles.cardTitle}>No computador</Text>
          </View>
          <Text style={styles.step}>
            Abra esta página no celular usando o QR code ou copiando o link acima.
            Assim as instruções aparecem para o seu sistema.
          </Text>
        </Card>
      ) : null}

      <Button title="Instalar agora" onPress={() => void handleInstall()} />
      <Button
        title="Já tenho o app — ir para o login"
        variant="ghost"
        onPress={() => router.push('/login' as never)}
      />

      <AlertDialog
        visible={dialog.open}
        title={dialog.title}
        message={dialog.message}
        onClose={() => setDialog({ open: false, title: '', message: '' })}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 3,
    fontWeight: '700',
    color: colors.accent,
  },
  title: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.text,
  },
  card: {
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  intro: {
    fontSize: fontSize.sm,
    lineHeight: 20,
    color: colors.textMuted,
  },
  qrBox: {
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceMuted,
  },
  qr: {
    width: 200,
    height: 200,
  },
  qrCaption: {
    marginTop: spacing.sm,
    fontSize: fontSize.xs,
    color: colors.textMuted,
    textAlign: 'center',
  },
  copied: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.success,
  },
  link: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    textAlign: 'center',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  step: {
    fontSize: fontSize.sm,
    lineHeight: 20,
    color: colors.text,
  },
  note: {
    marginTop: spacing.xs,
    fontSize: fontSize.xs,
    lineHeight: 18,
    color: colors.textMuted,
  },
});
