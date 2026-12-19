import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../AppContext';
import { space } from './basics';

export function Header({ title, back, right }: { title: string; back?: boolean; right?: React.ReactNode }) {
  const { palette: p, nav, i18n } = useApp();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.header,
        { paddingTop: insets.top + 6, backgroundColor: p.surface, borderBottomColor: p.divider },
      ]}>
      {back ? (
        <Pressable
          onPress={() => nav.pop()}
          accessibilityRole="button"
          accessibilityLabel={i18n.t('common.back')}
          hitSlop={8}
          style={styles.back}>
          <Text style={[styles.backText, { color: p.primary }]}>{'←'}</Text>
        </Pressable>
      ) : null}
      <Text accessibilityRole="header" numberOfLines={2} style={[styles.title, { color: p.text }]}>
        {title}
      </Text>
      {right}
    </View>
  );
}

/** A screen with a header and scrolling content that stays clear of the system bars and the keyboard. */
export function Screen({
  title,
  back,
  right,
  children,
  footer,
  scroll = true,
}: {
  title: string;
  back?: boolean;
  right?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  scroll?: boolean;
}) {
  const { palette: p } = useApp();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: p.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title={title} back={back} right={right} />
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[styles.content, { paddingBottom: space * 2 + (footer ? 0 : insets.bottom) }]}
          keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={styles.flex}>{children}</View>
      )}
      {footer}
    </KeyboardAvoidingView>
  );
}

export interface PickerOption {
  value: string;
  label: string;
  detail?: string;
}

/** A full-screen list to choose one option from (sites, templates). */
export function OptionPicker({
  visible,
  title,
  options,
  selected,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: PickerOption[];
  selected: string | null;
  onSelect: (value: string) => void;
  onClose: () => void;
}) {
  const { palette: p, i18n } = useApp();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.flex, { backgroundColor: p.background, paddingBottom: insets.bottom }]}>
        <View
          style={[
            styles.header,
            { paddingTop: insets.top + 6, backgroundColor: p.surface, borderBottomColor: p.divider },
          ]}>
          <Text accessibilityRole="header" style={[styles.title, { color: p.text }]}>
            {title}
          </Text>
          <Pressable onPress={onClose} accessibilityRole="button" style={styles.close}>
            <Text style={[styles.closeText, { color: p.primary }]}>{i18n.t('common.close')}</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content} accessibilityRole="radiogroup">
          {options.map(o => {
            const isSelected = o.value === selected;
            return (
              <Pressable
                key={o.value}
                onPress={() => onSelect(o.value)}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={o.detail ? `${o.label}, ${o.detail}` : o.label}
                style={[
                  styles.option,
                  { backgroundColor: isSelected ? p.primarySoft : p.surface, borderColor: isSelected ? p.primary : p.divider },
                ]}>
                <Text style={[styles.optionMark, { color: isSelected ? p.onPrimarySoft : p.textMuted }]}>
                  {isSelected ? '◉' : '○'}
                </Text>
                <View style={styles.flex}>
                  <Text style={[styles.optionLabel, { color: isSelected ? p.onPrimarySoft : p.text }]}>{o.label}</Text>
                  {o.detail ? (
                    <Text style={[styles.optionDetail, { color: isSelected ? p.onPrimarySoft : p.textMuted }]}>
                      {o.detail}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space,
    paddingBottom: 10,
    borderBottomWidth: 1,
    minHeight: 56,
    gap: 8,
  },
  back: { minWidth: 48, minHeight: 48, justifyContent: 'center' },
  backText: { fontSize: 26, fontWeight: '600' },
  title: { flex: 1, fontSize: 21, fontWeight: '700' },
  content: { padding: space },
  close: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'flex-end' },
  closeText: { fontSize: 16, fontWeight: '600' },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 8,
  },
  optionMark: { fontSize: 20 },
  optionLabel: { fontSize: 16, fontWeight: '600' },
  optionDetail: { fontSize: 14, marginTop: 2 },
});
