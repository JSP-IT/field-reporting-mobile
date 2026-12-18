import React, { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../AppContext';
import { Body, Button, Choices, Field, Muted, StatusBadge, ToggleRow } from '../components/basics';
import type { TemplateField } from '../../domain/templates';
import type { FieldValue, ValueIssue } from '../../domain/reports';
import type { Photo } from '../../domain/photos';
import { fieldValueText } from '../../export/csv';
import type { TranslationKey } from '../../i18n';
import { formatDecimal } from '../../domain/numbers';

export function issueText(t: (k: TranslationKey) => string, issue: ValueIssue | null): string | null {
  return issue ? t(`field.issue.${issue}` as TranslationKey) : null;
}

function numberHint(field: Extract<TemplateField, { type: 'number' }>, language: string, t: (k: TranslationKey, p?: Record<string, string>) => string) {
  const parts: string[] = [];
  if (field.unit) {
    parts.push(t('field.unit', { unit: field.unit }));
  }
  const min = field.min !== undefined ? formatDecimal(field.min, language) : undefined;
  const max = field.max !== undefined ? formatDecimal(field.max, language) : undefined;
  if (min !== undefined && max !== undefined) {
    parts.push(t('field.range', { min, max }));
  } else if (min !== undefined) {
    parts.push(t('field.min', { min }));
  } else if (max !== undefined) {
    parts.push(t('field.max', { max }));
  }
  return parts.join('. ');
}

/** One template field, editable in a draft and read-only in a completed report. Photo fields are drawn elsewhere. */
export function FieldInput({
  field,
  value,
  onChange,
  editable,
  issue,
}: {
  field: Exclude<TemplateField, { type: 'photos' }>;
  value: FieldValue | undefined;
  onChange: (v: FieldValue) => void;
  editable: boolean;
  issue: ValueIssue | null;
}) {
  const { i18n, palette: p } = useApp();
  const t = i18n.t;
  const label = field.required ? `${field.label} *` : field.label;
  const a11yLabel = field.required ? `${field.label}, ${t('common.required')}` : field.label;
  const error = issueText(t, issue);
  if (!editable) {
    const text = fieldValueText(field, value, i18n);
    const option = field.type === 'choice' ? field.options.find(o => o.id === value) : undefined;
    return (
      <View style={styles.readOnly} accessible accessibilityLabel={`${field.label}: ${text || t('field.notAnswered')}`}>
        <Text style={[styles.label, { color: p.textMuted }]}>{field.label}</Text>
        {option && option.tone !== 'neutral' ? (
          <StatusBadge tone={option.tone} label={option.label} />
        ) : (
          <Body style={text ? undefined : { color: p.textMuted }}>{text || t('field.notAnswered')}</Body>
        )}
      </View>
    );
  }
  switch (field.type) {
    case 'text':
    case 'multiline':
      return (
        <Field
          label={label}
          hint={field.help}
          value={typeof value === 'string' ? value : ''}
          onChangeText={onChange}
          multiline={field.type === 'multiline'}
          error={error}
          maxLength={field.type === 'text' ? 500 : 5000}
        />
      );
    case 'number':
      return (
        <Field
          label={label}
          hint={[field.help, numberHint(field, i18n.language, t)].filter(Boolean).join('. ')}
          value={typeof value === 'string' ? (i18n.language === 'fi' ? value.replace('.', ',') : value) : ''}
          onChangeText={onChange}
          keyboardType="decimal-pad"
          error={error}
          maxLength={24}
        />
      );
    case 'checkbox':
      return (
        <View style={styles.block}>
          <ToggleRow label={a11yLabel} value={value === true} onValueChange={onChange} hint={field.help} />
          {error ? <Text style={[styles.error, { color: p.danger }]}>{error}</Text> : null}
        </View>
      );
    case 'choice':
      return (
        <View style={styles.block}>
          <Text style={[styles.label, { color: p.text }]}>{label}</Text>
          {field.help ? <Muted>{field.help}</Muted> : null}
          <Choices
            label={a11yLabel}
            items={field.options.map(o => ({ value: o.id, label: o.label, tone: o.tone }))}
            value={typeof value === 'string' && value ? value : null}
            onChange={v => onChange(v ?? '')}
            allowClear={!field.required}
          />
          {error ? (
            <Text accessibilityLiveRegion="polite" style={[styles.error, { color: p.danger }]}>
              {error}
            </Text>
          ) : null}
        </View>
      );
  }
}

export function PhotoStrip({
  label,
  photos,
  max,
  editable,
  busy,
  onAdd,
  onOpen,
  error,
}: {
  label: string;
  photos: Photo[];
  max: number | null;
  editable: boolean;
  busy: boolean;
  onAdd: (kind: 'camera' | 'library') => void;
  onOpen: (photo: Photo) => void;
  error?: string | null;
}) {
  const { i18n, palette: p, service } = useApp();
  const t = i18n.t;
  const full = max !== null && photos.length >= max;
  return (
    <View style={styles.block}>
      <View style={styles.photoHeader}>
        <Text style={[styles.label, styles.flex, { color: p.text }]}>{label}</Text>
        {max !== null ? <Muted>{t('photos.count', { count: photos.length, max })}</Muted> : null}
      </View>
      {photos.length === 0 ? <Muted>{t('photos.none')}</Muted> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs}>
        {photos.map((photo, i) => (
          <Pressable
            key={photo.id}
            onPress={() => onOpen(photo)}
            accessibilityRole="imagebutton"
            accessibilityLabel={`${t('photos.photoOf', { index: i + 1, count: photos.length })}${
              photo.caption ? `: ${photo.caption}` : ''
            }`}>
            <Image
              source={{ uri: service.media.photoUri(photo.fileName) }}
              style={[styles.thumb, { borderColor: p.divider, backgroundColor: p.surfaceAlt }]}
              resizeMode="cover"
            />
          </Pressable>
        ))}
      </ScrollView>
      {error ? <Text style={[styles.error, { color: p.danger }]}>{error}</Text> : null}
      {editable ? (
        <View style={styles.photoButtons}>
          <Button
            testID="take-photo"
            label={t('photos.takePhoto')}
            accessibilityLabel={`${t('photos.takePhoto')}: ${label}`}
            onPress={() => onAdd('camera')}
            disabled={full}
            busy={busy}
            style={styles.flex}
          />
          <Button
            label={t('photos.choose')}
            accessibilityLabel={`${t('photos.choose')}: ${label}`}
            onPress={() => onAdd('library')}
            disabled={full || busy}
            style={styles.flex}
          />
        </View>
      ) : null}
      {busy ? <Muted>{t('photos.processing')}</Muted> : null}
    </View>
  );
}

export function PhotoModal({
  photo,
  editable,
  onClose,
  onCaption,
  onDelete,
}: {
  photo: Photo | null;
  editable: boolean;
  onClose: () => void;
  onCaption: (photo: Photo, caption: string) => void;
  onDelete: (photo: Photo) => void;
}) {
  const { i18n, palette: p, service } = useApp();
  const insets = useSafeAreaInsets();
  const [caption, setCaption] = useState(photo?.caption ?? '');
  const [missing, setMissing] = useState(false);
  const t = i18n.t;
  React.useEffect(() => {
    setCaption(photo?.caption ?? '');
    setMissing(false);
  }, [photo]);
  if (!photo) {
    return null;
  }
  const close = () => {
    if (editable && caption !== photo.caption) {
      onCaption(photo, caption);
    }
    onClose();
  };
  return (
    <Modal visible animationType="fade" onRequestClose={close} statusBarTranslucent>
      <ScrollView
        style={{ backgroundColor: p.background }}
        contentContainerStyle={[styles.modal, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}
        keyboardShouldPersistTaps="handled">
        {missing ? (
          <Muted>{t('photos.missing')}</Muted>
        ) : (
          <Image
            source={{ uri: service.media.photoUri(photo.fileName) }}
            style={[styles.full, { aspectRatio: photo.width / Math.max(1, photo.height) }]}
            resizeMode="contain"
            onError={() => setMissing(true)}
            accessibilityLabel={photo.caption || t('a11y.photo', { index: photo.position + 1 })}
          />
        )}
        <Muted>
          {photo.width} × {photo.height} px · {Math.round(photo.byteSize / 1024)} kB · {i18n.dateTime(photo.createdAt)}
        </Muted>
        {editable ? (
          <Field label={t('photos.caption')} value={caption} onChangeText={setCaption} maxLength={300} />
        ) : photo.caption ? (
          <Body>{photo.caption}</Body>
        ) : null}
        <View style={styles.photoButtons}>
          {editable ? (
            <Button label={t('photos.delete')} variant="danger" onPress={() => onDelete(photo)} style={styles.flex} />
          ) : null}
          <Button label={t('common.close')} variant="primary" onPress={close} style={styles.flex} />
        </View>
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { marginBottom: 14 },
  label: { fontSize: 15, fontWeight: '600', marginBottom: 4 },
  error: { fontSize: 14, fontWeight: '600', marginTop: 2 },
  readOnly: { marginBottom: 12 },
  photoHeader: { flexDirection: 'row', alignItems: 'center' },
  thumbs: { gap: 8, paddingVertical: 6 },
  thumb: { width: 96, height: 96, borderRadius: 8, borderWidth: 1 },
  photoButtons: { flexDirection: 'row', gap: 8, marginTop: 8 },
  modal: { padding: 16, gap: 12 },
  full: { width: '100%', borderRadius: 8 },
});
