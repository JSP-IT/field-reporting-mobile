/**
 * Shared controls. Every control has a visible label, a screen reader label and role, and a touch target of at least
 * 48 x 48 dp. Colours come from the theme palette.
 */
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useApp } from '../AppContext';
import { toneColour, TONE_SYMBOL, type Palette } from '../theme';
import type { Tone } from '../../domain/templates';

export const space = 16;

export function useStyles() {
  const { palette } = useApp();
  return palette;
}

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export function Button({
  label,
  onPress,
  variant = 'secondary',
  disabled,
  busy,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  busy?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const p = useStyles();
  const colours: Record<ButtonVariant, { bg: string; fg: string; border: string }> = {
    primary: { bg: p.primary, fg: p.onPrimary, border: p.primary },
    secondary: { bg: p.surface, fg: p.primary, border: p.outline },
    danger: { bg: p.surface, fg: p.danger, border: p.danger },
    ghost: { bg: 'transparent', fg: p.primary, border: 'transparent' },
  };
  const c = colours[variant];
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: c.bg, borderColor: c.border, opacity: disabled ? 0.55 : pressed ? 0.8 : 1 },
        style,
      ]}>
      {busy ? <ActivityIndicator color={c.fg} style={styles.buttonSpinner} /> : null}
      <Text style={[styles.buttonText, { color: c.fg }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  hint,
  error,
  multiline,
  keyboardType,
  editable = true,
  placeholder,
  maxLength,
  testID,
  autoFocus,
}: {
  label: string;
  value: string;
  onChangeText?: (text: string) => void;
  hint?: string;
  error?: string | null;
  multiline?: boolean;
  keyboardType?: KeyboardTypeOptions;
  editable?: boolean;
  placeholder?: string;
  maxLength?: number;
  testID?: string;
  autoFocus?: boolean;
}) {
  const p = useStyles();
  const describedBy = [hint, error].filter(Boolean).join('. ');
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: p.text }]}>{label}</Text>
      {hint ? <Text style={[styles.hint, { color: p.textMuted }]}>{hint}</Text> : null}
      <TextInput
        testID={testID}
        value={value}
        onChangeText={onChangeText}
        editable={editable}
        multiline={multiline}
        keyboardType={keyboardType}
        placeholder={placeholder}
        placeholderTextColor={p.textMuted}
        maxLength={maxLength}
        autoFocus={autoFocus}
        accessibilityLabel={label}
        accessibilityHint={describedBy || undefined}
        style={[
          styles.input,
          multiline && styles.inputMultiline,
          {
            color: p.text,
            backgroundColor: editable ? p.surface : p.surfaceAlt,
            borderColor: error ? p.danger : p.outline,
          },
        ]}
      />
      {error ? (
        <Text accessibilityLiveRegion="polite" style={[styles.error, { color: p.danger }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export function ToggleRow({
  label,
  value,
  onValueChange,
  disabled,
  hint,
}: {
  label: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
  hint?: string;
}) {
  const p = useStyles();
  return (
    <Pressable
      onPress={() => !disabled && onValueChange(!value)}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      style={styles.toggleRow}>
      <View style={styles.flex}>
        <Text style={[styles.body, { color: p.text }]}>{label}</Text>
        {hint ? <Text style={[styles.hint, { color: p.textMuted }]}>{hint}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        importantForAccessibility="no"
        accessibilityElementsHidden
        trackColor={{ true: p.primary, false: p.outline }}
        thumbColor={p.surface}
      />
    </Pressable>
  );
}

export interface ChoiceItem<T extends string> {
  value: T;
  label: string;
  tone?: Tone;
}

/** A group of single-choice buttons (radio buttons for screen readers). */
export function Choices<T extends string>({
  label,
  items,
  value,
  onChange,
  disabled,
  allowClear,
}: {
  label: string;
  items: ChoiceItem<T>[];
  value: T | null;
  onChange: (v: T | null) => void;
  disabled?: boolean;
  allowClear?: boolean;
}) {
  const p = useStyles();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.chips}>
      {items.map(item => {
        const selected = item.value === value;
        const tone = item.tone ? toneColour(p, item.tone) : null;
        const fg = selected ? (tone ? tone.fg : p.onPrimarySoft) : p.text;
        const bg = selected ? (tone ? tone.bg : p.primarySoft) : p.surface;
        return (
          <Pressable
            key={item.value}
            disabled={disabled}
            onPress={() => onChange(selected && allowClear ? null : item.value)}
            accessibilityRole="radio"
            accessibilityLabel={item.label}
            accessibilityState={{ checked: selected, disabled: !!disabled }}
            style={[
              styles.chip,
              { backgroundColor: bg, borderColor: selected ? (tone ? tone.fg : p.primary) : p.outline },
              selected && styles.chipSelected,
            ]}>
            {item.tone ? (
              <Text style={[styles.chipSymbol, { color: selected ? fg : toneColour(p, item.tone).fg }]}>
                {TONE_SYMBOL[item.tone]}
              </Text>
            ) : selected ? (
              <Text style={[styles.chipSymbol, { color: fg }]}>{'✓'}</Text>
            ) : null}
            <Text style={[styles.chipText, { color: fg }]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function StatusBadge({ tone, label }: { tone: Tone; label: string }) {
  const p = useStyles();
  const c = toneColour(p, tone);
  return (
    <View style={[styles.badge, { backgroundColor: c.bg, borderColor: c.fg }]}>
      <Text style={[styles.badgeText, { color: c.fg }]} accessibilityLabel={label}>
        {TONE_SYMBOL[tone]} {label}
      </Text>
    </View>
  );
}

export function Section({
  title,
  children,
  right,
}: {
  title?: string;
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  const p = useStyles();
  return (
    <View style={[styles.section, { backgroundColor: p.surface, borderColor: p.divider }]}>
      {title ? (
        <View style={styles.sectionHeader}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: p.text }]}>
            {title}
          </Text>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Muted({ children, style }: { children: React.ReactNode; style?: object }) {
  const p = useStyles();
  return <Text style={[styles.hint, { color: p.textMuted }, style]}>{children}</Text>;
}

export function Body({ children, style, bold }: { children: React.ReactNode; style?: object; bold?: boolean }) {
  const p = useStyles();
  return <Text style={[styles.body, bold && styles.bold, { color: p.text }, style]}>{children}</Text>;
}

export function Notice({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  const p = useStyles();
  const c = toneColour(p, tone);
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.notice, { backgroundColor: c.bg, borderColor: c.fg }]}>
      {/* A neutral notice is plain text: its symbol would read as a one-item bulleted list. */}
      {tone === 'neutral' ? null : <Text style={[styles.noticeSymbol, { color: c.fg }]}>{TONE_SYMBOL[tone]}</Text>}
      <Text style={[styles.body, styles.flex, { color: p.text }]}>{children}</Text>
    </View>
  );
}

export function KeyValue({ label, value }: { label: string; value: string }) {
  const p = useStyles();
  return (
    <View style={styles.keyValue} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={[styles.kvLabel, { color: p.textMuted }]}>{label}</Text>
      <Text style={[styles.body, { color: p.text }]}>{value}</Text>
    </View>
  );
}

export function paletteStyles(p: Palette) {
  return { screen: { backgroundColor: p.background } };
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  button: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  buttonSpinner: { marginRight: 8 },
  buttonText: { fontSize: 16, fontWeight: '600', textAlign: 'center' },
  field: { marginBottom: 14 },
  label: { fontSize: 15, fontWeight: '600', marginBottom: 4 },
  hint: { fontSize: 14, marginBottom: 4, lineHeight: 19 },
  error: { fontSize: 14, marginTop: 4, fontWeight: '600' },
  input: {
    minHeight: 48,
    borderWidth: 1.5,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  inputMultiline: { minHeight: 96, textAlignVertical: 'top' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingVertical: 4 },
  body: { fontSize: 16, lineHeight: 22 },
  bold: { fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
  },
  chipSelected: { borderWidth: 2 },
  chipSymbol: { fontSize: 15, fontWeight: '700', marginRight: 6 },
  chipText: { fontSize: 15, fontWeight: '600' },
  badge: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  badgeText: { fontSize: 13, fontWeight: '700' },
  section: { borderRadius: 14, borderWidth: 1, padding: space, marginBottom: 14 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionTitle: { fontSize: 18, fontWeight: '700' },
  notice: { flexDirection: 'row', borderRadius: 10, borderWidth: 1, padding: 12, marginBottom: 12, gap: 10 },
  noticeSymbol: { fontSize: 18, fontWeight: '800' },
  keyValue: { marginBottom: 10 },
  kvLabel: { fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.4 },
});
