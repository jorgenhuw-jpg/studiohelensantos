import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { colors, fontSize, radius, spacing } from '@/constants/theme';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  size?: 'sm' | 'md';
  style?: ViewStyle;
}

export function Chip({ label, selected = false, onPress, icon, size = 'sm', style }: ChipProps) {
  const content = (
    <View style={[styles.content, size === 'md' && styles.contentMd]}>
      {icon ? (
        <Ionicons
          name={icon}
          size={size === 'md' ? 16 : 14}
          color={selected ? colors.white : colors.primary}
        />
      ) : null}
      <Text style={[styles.label, size === 'md' && styles.labelMd, selected && styles.labelSelected]}>
        {label}
      </Text>
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        onPress={onPress}
        style={({ pressed }) => [
          styles.base,
          size === 'md' && styles.baseMd,
          selected ? styles.selected : styles.unselected,
          pressed && styles.pressed,
          style,
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return (
    <View
      style={[
        styles.base,
        size === 'md' && styles.baseMd,
        selected ? styles.selected : styles.unselected,
        style,
      ]}
    >
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  baseMd: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  unselected: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  selected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  contentMd: {
    gap: spacing.sm,
  },
  label: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.primary,
  },
  labelMd: {
    fontSize: fontSize.sm,
  },
  labelSelected: {
    color: colors.white,
  },
  pressed: {
    opacity: 0.85,
  },
});
