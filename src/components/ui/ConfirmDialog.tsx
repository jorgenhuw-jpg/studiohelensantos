import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { colors, fontSize, spacing } from '@/constants/theme';

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Voltar',
  tone = 'primary',
  loading = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <ModalSheet
      visible={visible}
      title={title}
      onClose={loading ? () => undefined : onClose}
      footer={
        <>
          <Button
            title={cancelLabel}
            variant="ghost"
            disabled={loading}
            onPress={onClose}
          />
          <Button
            title={confirmLabel}
            variant={tone === 'danger' ? 'danger' : 'primary'}
            loading={loading}
            disabled={loading}
            onPress={onConfirm}
          />
        </>
      }
    >
      <Text style={styles.message}>{message}</Text>
      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : null}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  message: {
    fontSize: fontSize.md,
    lineHeight: 22,
    color: colors.text,
  },
  loading: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
});
