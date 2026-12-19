import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../AppContext';
import { Screen } from '../components/Screen';
import { Button, Choices, Field, Muted, Notice, Section, ToggleRow } from '../components/basics';
import {
  FIELD_TYPES,
  TONES,
  newField,
  validateTemplate,
  type FieldType,
  type Template,
  type TemplateField,
  type TemplateIssue,
} from '../../domain/templates';
import { shortId } from '../../domain/ids';
import { RepositoryError } from '../../db/repository';
import type { TranslationKey } from '../../i18n';

export function TemplatesScreen() {
  const { repo, i18n, palette: p, nav, dataVersion } = useApp();
  const t = i18n.t;
  const [templates, setTemplates] = useState<(Template & { reportCount: number })[] | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  useEffect(() => {
    repo.listTemplates({ includeArchived: true }).then(setTemplates);
  }, [repo, dataVersion]);
  const visible = (templates ?? []).filter(x => showArchived || !x.archived);
  return (
    <Screen
      title={t('templates.title')}
      right={<Button testID="new-template" label={t('templates.new')} variant="primary" onPress={() => nav.push({ name: 'template' })} />}>
      {templates && visible.length === 0 ? <Muted style={styles.empty}>{t('templates.empty')}</Muted> : null}
      {visible.map(x => (
        <Pressable
          key={x.id}
          onPress={() => nav.push({ name: 'template', id: x.id })}
          accessibilityRole="button"
          accessibilityLabel={`${t('a11y.openTemplate', { name: x.current.name })}. ${t('templates.version', {
            version: x.currentVersion,
          })}. ${i18n.tn('templates.fields', x.current.fields.length)}${x.archived ? `. ${t('templates.archived')}` : ''}`}
          style={({ pressed }) => [styles.card, { backgroundColor: p.surface, borderColor: p.divider, opacity: pressed ? 0.85 : 1 }]}>
          <Text style={[styles.title, { color: p.text }]}>{x.current.name}</Text>
          {x.current.description ? (
            <Text style={[styles.sub, { color: p.textMuted }]} numberOfLines={2}>
              {x.current.description}
            </Text>
          ) : null}
          <Text style={[styles.sub, { color: p.textMuted }]}>
            {[
              t('templates.version', { version: x.currentVersion }),
              i18n.tn('templates.fields', x.current.fields.length),
              i18n.tn('sites.reports', x.reportCount),
              x.archived ? t('templates.archived') : '',
              x.example ? t('common.example') : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </Pressable>
      ))}
      <ToggleRow label={t('templates.showArchived')} value={showArchived} onValueChange={setShowArchived} />
    </Screen>
  );
}

function FieldEditor({
  field,
  index,
  count,
  onChange,
  onMove,
  onDelete,
}: {
  field: TemplateField;
  index: number;
  count: number;
  onChange: (f: TemplateField) => void;
  onMove: (delta: -1 | 1) => void;
  onDelete: () => void;
}) {
  const { i18n, palette: p } = useApp();
  const t = i18n.t;
  const n = index + 1;
  return (
    <View style={[styles.fieldCard, { borderColor: p.divider, backgroundColor: p.surface }]}>
      <Text accessibilityRole="header" style={[styles.fieldHeading, { color: p.text }]}>
        {`${n}. ${t(`templates.type.${field.type}` as TranslationKey)}`}
      </Text>
      <Field
        label={`${t('templates.fieldLabel')} (${n})`}
        value={field.label}
        onChangeText={label => onChange({ ...field, label })}
        maxLength={200}
      />
      <Field
        label={`${t('templates.fieldHelp')} (${t('common.optional')})`}
        value={field.help ?? ''}
        onChangeText={help => onChange({ ...field, help })}
        maxLength={300}
      />
      <ToggleRow label={t('templates.fieldRequired')} value={field.required} onValueChange={required => onChange({ ...field, required })} />
      {field.type === 'choice' ? (
        <View>
          <Text style={[styles.subHeading, { color: p.text }]}>{t('templates.options')}</Text>
          {field.options.map((o, i) => (
            <View key={o.id} style={[styles.option, { borderColor: p.divider }]}>
              <Field
                label={t('templates.optionLabel', { index: i + 1 })}
                value={o.label}
                maxLength={80}
                onChangeText={label =>
                  onChange({ ...field, options: field.options.map(x => (x.id === o.id ? { ...x, label } : x)) })
                }
              />
              <Muted>{t('templates.optionTone')}</Muted>
              <Choices
                label={`${t('templates.optionTone')}: ${t('templates.optionLabel', { index: i + 1 })}`}
                value={o.tone}
                onChange={tone =>
                  onChange({ ...field, options: field.options.map(x => (x.id === o.id ? { ...x, tone: tone ?? x.tone } : x)) })
                }
                items={TONES.map(tone => ({ value: tone, label: t(`tone.${tone}`), tone }))}
              />
              {field.options.length > 2 ? (
                <Button
                  label={t('templates.deleteOption')}
                  variant="ghost"
                  onPress={() => onChange({ ...field, options: field.options.filter(x => x.id !== o.id) })}
                  style={styles.inline}
                />
              ) : null}
            </View>
          ))}
          {field.options.length < 20 ? (
            <Button
              label={t('templates.addOption')}
              onPress={() =>
                onChange({ ...field, options: [...field.options, { id: shortId('o'), label: '', tone: 'neutral' }] })
              }
            />
          ) : null}
        </View>
      ) : null}
      {field.type === 'number' ? (
        <View>
          <Field label={t('templates.unit')} value={field.unit ?? ''} maxLength={20} onChangeText={unit => onChange({ ...field, unit })} />
          <Field label={t('templates.min')} value={field.min ?? ''} keyboardType="numbers-and-punctuation" onChangeText={min => onChange({ ...field, min: min || undefined })} />
          <Field label={t('templates.max')} value={field.max ?? ''} keyboardType="numbers-and-punctuation" onChangeText={max => onChange({ ...field, max: max || undefined })} />
          <Field
            label={t('templates.decimals')}
            value={String(field.decimals)}
            keyboardType="number-pad"
            maxLength={1}
            onChangeText={v => onChange({ ...field, decimals: Number(v.replace(/\D/g, '') || 0) })}
          />
        </View>
      ) : null}
      {field.type === 'photos' ? (
        <Field
          label={t('templates.maxPhotos')}
          value={String(field.maxPhotos)}
          keyboardType="number-pad"
          maxLength={2}
          onChangeText={v => onChange({ ...field, maxPhotos: Number(v.replace(/\D/g, '') || 0) })}
        />
      ) : null}
      <View style={styles.fieldActions}>
        <Button label={t('common.moveUp')} accessibilityLabel={`${t('common.moveUp')}: ${field.label || n}`} variant="ghost" disabled={index === 0} onPress={() => onMove(-1)} />
        <Button label={t('common.moveDown')} accessibilityLabel={`${t('common.moveDown')}: ${field.label || n}`} variant="ghost" disabled={index === count - 1} onPress={() => onMove(1)} />
        <Button label={t('templates.deleteField')} accessibilityLabel={`${t('templates.deleteField')}: ${field.label || n}`} variant="ghost" onPress={onDelete} />
      </View>
    </View>
  );
}

export function TemplateScreen({ id }: { id?: string }) {
  const { repo, i18n, nav, dataChanged, notify } = useApp();
  const t = i18n.t;
  const [template, setTemplate] = useState<(Template & { reportCount?: number }) | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [fields, setFields] = useState<TemplateField[]>([]);
  const [newType, setNewType] = useState<FieldType>('text');
  const [issues, setIssues] = useState<TemplateIssue[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) {
      return;
    }
    repo.listTemplates({ includeArchived: true }).then(list => {
      const x = list.find(y => y.id === id);
      if (x) {
        setTemplate(x);
        setName(x.current.name);
        setDescription(x.current.description);
        setFields(x.current.fields);
      }
    });
  }, [repo, id]);

  const save = async () => {
    const draft = { name, description, fields };
    const found = validateTemplate(draft);
    setIssues(found);
    if (found.length) {
      return;
    }
    setBusy(true);
    try {
      if (id) {
        await repo.saveTemplate(id, draft);
      } else {
        await repo.createTemplate(draft);
      }
      dataChanged();
      nav.pop();
    } catch (e) {
      if (e instanceof RepositoryError && e.code === 'invalid') {
        setIssues(e.details as TemplateIssue[]);
      } else {
        notify(t('common.error', { message: String((e as Error).message ?? e) }));
      }
      setBusy(false);
    }
  };

  const move = (index: number, delta: -1 | 1) => {
    const next = [...fields];
    const [f] = next.splice(index, 1);
    next.splice(index + delta, 0, f);
    setFields(next);
  };

  const archive = async () => {
    if (!template) {
      return;
    }
    await repo.setTemplateArchived(template.id, !template.archived);
    dataChanged();
    nav.pop();
  };

  const remove = () => {
    if (!template) {
      return;
    }
    Alert.alert(t('templates.delete'), t('templates.deleteConfirm', { name: template.current.name }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await repo.deleteTemplate(template.id);
            dataChanged();
            nav.pop();
          } catch (e) {
            notify(e instanceof RepositoryError && e.code === 'inUse' ? t('templates.inUse') : String(e));
          }
        },
      },
    ]);
  };

  const uniqueIssues = [...new Set(issues.map(i => i.code))];

  return (
    <Screen title={id ? t('templates.edit') : t('templates.new')} back>
      {uniqueIssues.length ? (
        <Notice tone="fault">{uniqueIssues.map(code => t(`templates.issue.${code}` as TranslationKey)).join('\n')}</Notice>
      ) : null}
      {template ? (
        <Muted style={styles.versionNote}>
          {t('templates.version', { version: template.currentVersion })}. {t('templates.versionNote', { next: template.currentVersion + 1 })}
        </Muted>
      ) : null}
      <Field testID="template-name" label={`${t('templates.name')} *`} value={name} onChangeText={setName} maxLength={100} />
      <Field label={t('templates.description')} value={description} onChangeText={setDescription} multiline maxLength={1000} />
      <Section title={t('templates.fieldsHeading')}>
        {fields.map((f, i) => (
          <FieldEditor
            key={f.id}
            field={f}
            index={i}
            count={fields.length}
            onChange={next => setFields(fields.map(x => (x.id === f.id ? next : x)))}
            onMove={delta => move(i, delta)}
            onDelete={() => setFields(fields.filter(x => x.id !== f.id))}
          />
        ))}
        <Muted>{t('templates.fieldType')}</Muted>
        <Choices
          label={t('templates.fieldType')}
          value={newType}
          onChange={v => setNewType(v ?? 'text')}
          items={FIELD_TYPES.map(type => ({ value: type, label: t(`templates.type.${type}` as TranslationKey) }))}
        />
        <Button
          testID="add-field"
          label={t('templates.addField')}
          onPress={() => setFields([...fields, newField(newType, shortId('f'), () => shortId('o'))])}
        />
      </Section>
      <View style={styles.actions}>
        <Button testID="save-template" label={t('common.save')} variant="primary" onPress={save} busy={busy} />
        {template ? (
          <>
            <Button label={template.archived ? t('templates.unarchive') : t('templates.archive')} onPress={archive} />
            <Muted>{t('templates.archiveHint')}</Muted>
            <Button label={t('templates.delete')} variant="danger" onPress={remove} />
          </>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { marginTop: 24, textAlign: 'center', fontSize: 16 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 10 },
  title: { fontSize: 17, fontWeight: '700' },
  sub: { fontSize: 14, marginTop: 3 },
  fieldCard: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 },
  fieldHeading: { fontSize: 16, fontWeight: '700', marginBottom: 8 },
  subHeading: { fontSize: 15, fontWeight: '700', marginTop: 6, marginBottom: 6 },
  option: { borderTopWidth: 1, paddingTop: 8, marginBottom: 8 },
  inline: { alignSelf: 'flex-start' },
  fieldActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  actions: { gap: 10 },
  versionNote: { marginBottom: 12 },
});
