import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../AppContext';
import { Screen, OptionPicker } from '../components/Screen';
import { Body, Button, Choices, Field, KeyValue, Muted, Notice, Section, StatusBadge } from '../components/basics';
import { FieldInput, PhotoModal, PhotoStrip, issueText } from './reportParts';
import {
  checkValue,
  normaliseValue,
  OBSERVATION_STATUSES,
  observationTone,
  type FieldValue,
  type FieldValues,
  type Observation,
  type ObservationStatus,
  type Report,
} from '../../domain/reports';
import type { TemplateVersion } from '../../domain/templates';
import type { Site } from '../../domain/sites';
import type { Photo, PhotoOwner } from '../../domain/photos';
import { RepositoryError, type ReportPatch } from '../../db/repository';
import { captureLocation, formatCoordinates, type LocationResult } from '../../location/location';
import { localTimestamp, offsetLabel } from '../../domain/time';
import { uuidv7 } from '../../domain/ids';
import { sortSites } from '../../domain/sites';
import type { TranslationKey } from '../../i18n';

type SaveState = 'idle' | 'saving' | 'saved';

function withNormalisedNumbers(template: TemplateVersion, values: FieldValues): FieldValues {
  const out: FieldValues = {};
  for (const [id, v] of Object.entries(values)) {
    const field = template.fields.find(f => f.id === id);
    out[id] = field ? normaliseValue(field, v) : v;
  }
  return out;
}

export function ReportScreen({ id }: { id: string }) {
  const app = useApp();
  const { repo, service, exporter, platform, i18n, palette: p, nav, dataChanged, notify } = app;
  const t = i18n.t;
  const [report, setReport] = useState<Report | null>(null);
  const [missing, setMissing] = useState(false);
  const [template, setTemplate] = useState<TemplateVersion | null>(null);
  const [site, setSite] = useState<Site | null>(null);
  const [sites, setSites] = useState<Site[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [title, setTitle] = useState('');
  const [values, setValues] = useState<FieldValues>({});
  const [observations, setObservations] = useState<Observation[]>([]);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [showIssues, setShowIssues] = useState(false);
  const [busyOwner, setBusyOwner] = useState<string | null>(null);
  const [openPhoto, setOpenPhoto] = useState<Photo | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationResult, setLocationResult] = useState<LocationResult['status'] | null>(null);
  const [sitePicker, setSitePicker] = useState(false);
  const [exporting, setExporting] = useState<'pdf' | 'zip' | null>(null);

  const pending = useRef<ReportPatch>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const templateRef = useRef<TemplateVersion | null>(null);

  const load = useCallback(async () => {
    const r = await repo.getReport(id);
    if (!r) {
      setMissing(true);
      return;
    }
    const tv = await repo.getTemplateVersion(r.templateId, r.templateVersion);
    templateRef.current = tv;
    setReport(r);
    setTemplate(tv);
    setTitle(r.title);
    setValues(r.values);
    setObservations(r.observations);
    setSite(r.siteId ? await repo.getSite(r.siteId) : null);
    setPhotos(await repo.listPhotos(id));
    setSites(sortSites(await repo.listSites(), i18n.language));
  }, [repo, id, i18n.language]);

  useEffect(() => {
    load();
  }, [load]);

  const flush = useCallback(async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const patch = pending.current;
    pending.current = {};
    if (Object.keys(patch).length === 0) {
      return;
    }
    if (patch.values && templateRef.current) {
      patch.values = withNormalisedNumbers(templateRef.current, patch.values);
    }
    try {
      const saved = await repo.updateDraft(id, patch);
      setReport(saved);
      setSaveState('saved');
      dataChanged();
    } catch (e) {
      if (!(e instanceof RepositoryError && e.code === 'notFound')) {
        notify(t('common.error', { message: String((e as Error).message ?? e) }));
      }
    }
  }, [repo, id, dataChanged, notify, t]);

  const save = useCallback(
    (patch: ReportPatch) => {
      pending.current = { ...pending.current, ...patch };
      setSaveState('saving');
      if (timer.current) {
        clearTimeout(timer.current);
      }
      timer.current = setTimeout(flush, 500);
    },
    [flush],
  );

  // Save at once when the app goes to the background or the screen closes.
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => {
      if (s !== 'active') {
        flush();
      }
    });
    return () => {
      sub.remove();
      flush();
    };
  }, [flush]);

  if (missing) {
    return (
      <Screen title={t('reports.title')} back>
        <Notice tone="attention">{t('report.notFound')}</Notice>
      </Screen>
    );
  }
  if (!report || !template) {
    return (
      <Screen title={t('common.loading')} back>
        <Muted>{t('common.loading')}</Muted>
      </Screen>
    );
  }

  const editable = report.status === 'draft';
  const photosOf = (owner: PhotoOwner) =>
    photos.filter(x => x.owner.kind === owner.kind && x.owner.id === owner.id).sort((a, b) => a.position - b.position);

  const setValue = (fieldId: string, v: FieldValue) => {
    const next = { ...values, [fieldId]: v };
    if (v === '') {
      delete next[fieldId];
    }
    setValues(next);
    save({ values: next });
  };

  const setObservationList = (next: Observation[]) => {
    setObservations(next);
    save({ observations: next });
  };

  const addPhotos = async (owner: PhotoOwner, kind: 'camera' | 'library') => {
    await flush();
    let room: number;
    try {
      room = await repo.photoRoom(id, owner);
    } catch (e) {
      notify(t('common.error', { message: String((e as Error).message ?? e) }));
      return;
    }
    if (room <= 0) {
      notify(t('photos.full'));
      return;
    }
    const picked = await platform.pickImages(kind, room);
    if (picked.status === 'cancelled') {
      return;
    }
    if (picked.status === 'error') {
      notify(t(`photos.error.${picked.code}` as TranslationKey));
      return;
    }
    setBusyOwner(`${owner.kind}:${owner.id}`);
    try {
      const result = await service.addPhotos(id, owner, picked.images, kind);
      if (result.failed.length) {
        const code = result.failed[0].code;
        const reason =
          code === 'limit' ? t('photos.full') : code === 'other' ? t('photos.error.other') : t(`photos.error.${code}` as TranslationKey);
        notify(t('photos.skipped', { count: result.failed.length, reason }));
      }
    } finally {
      setBusyOwner(null);
      setPhotos(await repo.listPhotos(id));
      setReport(await repo.getReport(id));
      dataChanged();
    }
  };

  const deletePhoto = (photo: Photo) => {
    Alert.alert(t('photos.delete'), t('photos.deleteConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          await service.deletePhoto(photo.id);
          setOpenPhoto(null);
          setPhotos(await repo.listPhotos(id));
          dataChanged();
        },
      },
    ]);
  };

  const setCaption = async (photo: Photo, caption: string) => {
    await repo.setPhotoCaption(photo.id, caption);
    setPhotos(await repo.listPhotos(id));
  };

  const addObservation = () => {
    setObservationList([
      ...observations,
      { id: uuidv7(), text: '', status: 'attention', createdAt: localTimestamp() },
    ]);
  };

  const deleteObservation = (o: Observation) => {
    Alert.alert(t('report.deleteObservation'), t('report.deleteObservationConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          const next = observations.filter(x => x.id !== o.id);
          setObservations(next);
          pending.current = { ...pending.current, observations: next };
          await flush();
          await service.deleteObservationPhotos(id, o.id);
          setPhotos(await repo.listPhotos(id));
        },
      },
    ]);
  };

  const addLocation = async () => {
    setLocating(true);
    setLocationResult(null);
    const r = await captureLocation(platform.location);
    setLocating(false);
    if (r.status === 'ok') {
      save({ location: r.location });
      setReport({ ...report, location: r.location });
      await flush();
    } else {
      setLocationResult(r.status);
    }
  };

  const removeLocation = async () => {
    save({ location: null });
    setReport({ ...report, location: null });
    await flush();
  };

  const complete = async () => {
    await flush();
    const issues = await repo.completionIssues(id);
    if (issues.length) {
      setShowIssues(true);
      notify(t('report.cannotComplete'));
      return;
    }
    Alert.alert(t('report.complete'), t('report.completeConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('report.complete'),
        onPress: async () => {
          try {
            setReport(await repo.completeReport(id));
            dataChanged();
          } catch {
            setShowIssues(true);
            notify(t('report.cannotComplete'));
          }
        },
      },
    ]);
  };

  const duplicate = async () => {
    const copy = await repo.duplicateReport(id, t('report.duplicateSuffix'));
    dataChanged();
    notify(t('report.duplicated'));
    nav.replace({ name: 'report', id: copy.id });
  };

  const remove = () => {
    Alert.alert(t('report.delete'), t('report.deleteConfirm', { title: report.title, photos: photos.length }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          pending.current = {};
          if (timer.current) {
            clearTimeout(timer.current);
          }
          await service.deleteReport(id);
          dataChanged();
          nav.pop();
        },
      },
    ]);
  };

  const share = async (kind: 'pdf' | 'zip') => {
    await flush();
    setExporting(kind);
    try {
      const file = kind === 'pdf' ? await exporter.reportPdf(id, i18n) : await exporter.reportArchive(id, i18n);
      await platform.share(file, t('export.shareTitle'));
    } catch (e) {
      notify(t('export.failed', { message: String((e as Error).message ?? e) }));
    } finally {
      setExporting(null);
    }
  };

  const changeSite = (siteId: string) => {
    setSitePicker(false);
    const next = sites.find(s => s.id === siteId) ?? null;
    setSite(next);
    save({ siteId: next?.id ?? null });
  };

  const photoCounts = Object.fromEntries(
    template.fields.filter(f => f.type === 'photos').map(f => [f.id, photosOf({ kind: 'field', id: f.id }).length]),
  );
  const fieldIssue = (fieldId: string) => {
    const field = template.fields.find(f => f.id === fieldId)!;
    const issue = checkValue(field, values[fieldId], photoCounts[fieldId] ?? 0);
    return issue === 'required' && !showIssues ? null : issue;
  };

  const when = (ts: string) => `${i18n.dateTime(ts)} (UTC${offsetLabel(ts)})`;
  const statusLabel = t(editable ? 'status.draft' : 'status.completed');

  return (
    <Screen
      title={editable ? title || report.title : report.title}
      back
      right={
        editable ? (
          <Text accessibilityLiveRegion="polite" style={[styles.saveState, { color: p.textMuted }]}>
            {saveState === 'saving' ? t('common.saving') : saveState === 'saved' ? t('common.saved') : ''}
          </Text>
        ) : null
      }>
      <View style={styles.statusRow}>
        <StatusBadge tone={editable ? 'neutral' : 'ok'} label={statusLabel} />
        {report.example ? <Muted>{t('common.example')}</Muted> : null}
      </View>
      {!editable ? <Notice tone="neutral">{t('report.locked')}</Notice> : null}

      <Section title={t('report.details')}>
        {editable ? (
          <Field
            testID="report-title"
            label={t('report.title')}
            value={title}
            onChangeText={v => {
              setTitle(v);
              save({ title: v });
            }}
            maxLength={150}
          />
        ) : null}
        <KeyValue label={t('report.site')} value={site ? `${site.name}${site.address ? `, ${site.address}` : ''}` : t('reports.noSite')} />
        {editable ? <Button label={t('report.changeSite')} variant="ghost" onPress={() => setSitePicker(true)} style={styles.inlineButton} /> : null}
        <KeyValue label={t('report.template')} value={t('report.templateVersion', { name: template.name, version: template.version })} />
        <KeyValue label={t('report.created')} value={when(report.createdAt)} />
        {report.completedAt ? <KeyValue label={t('report.completed')} value={when(report.completedAt)} /> : null}
        {editable ? <KeyValue label={t('report.updated')} value={when(report.updatedAt)} /> : null}
        <KeyValue label={t('report.timeZone')} value={report.timeZone} />
        {report.duplicatedFrom ? <Muted>{t('report.duplicatedFrom')}</Muted> : null}
      </Section>

      <Section title={t('report.fields')}>
        {template.fields.map(f =>
          f.type === 'photos' ? (
            <PhotoStrip
              key={f.id}
              label={f.required ? `${f.label} *` : f.label}
              photos={photosOf({ kind: 'field', id: f.id })}
              max={f.maxPhotos}
              editable={editable}
              busy={busyOwner === `field:${f.id}`}
              onAdd={kind => addPhotos({ kind: 'field', id: f.id }, kind)}
              onOpen={setOpenPhoto}
              error={issueText(t, fieldIssue(f.id))}
            />
          ) : (
            <FieldInput
              key={f.id}
              field={f}
              value={values[f.id]}
              onChange={v => setValue(f.id, v)}
              editable={editable}
              issue={fieldIssue(f.id)}
            />
          ),
        )}
      </Section>

      <Section title={t('report.observations')}>
        {observations.length === 0 ? <Muted>{t('report.noObservations')}</Muted> : null}
        {observations.map((o, i) => (
          <View key={o.id} style={[styles.observation, { borderColor: p.divider }]}>
            {editable ? (
              <>
                <Text style={[styles.obsLabel, { color: p.text }]}>{`${t('report.observationStatus')} ${i + 1}`}</Text>
                <Choices<ObservationStatus>
                  label={`${t('report.observationStatus')} ${i + 1}`}
                  value={o.status}
                  onChange={v =>
                    setObservationList(observations.map(x => (x.id === o.id ? { ...x, status: v ?? x.status } : x)))
                  }
                  items={OBSERVATION_STATUSES.map(s => ({
                    value: s,
                    label: t(`observation.${s}`),
                    tone: observationTone(s),
                  }))}
                />
                <Field
                  label={`${t('report.observationText')} ${i + 1}`}
                  value={o.text}
                  multiline
                  maxLength={2000}
                  onChangeText={v => setObservationList(observations.map(x => (x.id === o.id ? { ...x, text: v } : x)))}
                />
              </>
            ) : (
              <>
                <StatusBadge tone={observationTone(o.status)} label={t(`observation.${o.status}`)} />
                <Body style={styles.obsText}>{o.text || '-'}</Body>
              </>
            )}
            <PhotoStrip
              label={`${t('report.observationPhotos')} ${i + 1}`}
              photos={photosOf({ kind: 'observation', id: o.id })}
              max={null}
              editable={editable}
              busy={busyOwner === `observation:${o.id}`}
              onAdd={kind => addPhotos({ kind: 'observation', id: o.id }, kind)}
              onOpen={setOpenPhoto}
            />
            {editable ? (
              <Button label={t('report.deleteObservation')} variant="ghost" onPress={() => deleteObservation(o)} style={styles.inlineButton} />
            ) : null}
          </View>
        ))}
        {editable ? <Button testID="add-observation" label={t('report.addObservation')} onPress={addObservation} /> : null}
      </Section>

      <Section title={t('report.location')}>
        {report.location ? (
          <>
            <Body>
              {report.location.accuracyM !== null
                ? t('report.locationValue', { coordinates: formatCoordinates(report.location), accuracy: report.location.accuracyM })
                : t('report.locationValueNoAccuracy', { coordinates: formatCoordinates(report.location) })}
            </Body>
            <Muted>{t('report.locationCaptured', { time: when(report.location.capturedAt) })}</Muted>
            {editable ? <Button label={t('report.removeLocation')} variant="ghost" onPress={removeLocation} style={styles.inlineButton} /> : null}
          </>
        ) : (
          <>
            <Muted>{t('report.noLocation')}</Muted>
            {editable ? (
              <Button testID="add-location" label={locating ? t('report.locating') : t('report.addLocation')} onPress={addLocation} busy={locating} />
            ) : null}
          </>
        )}
        {locationResult && locationResult !== 'ok' ? (
          <View style={styles.locationMessage}>
            <Notice tone="attention">{t(`report.location.${locationResult}` as TranslationKey)}</Notice>
            {locationResult === 'blocked' || locationResult === 'disabled' ? (
              <Button label={t('report.openSettings')} variant="ghost" onPress={() => platform.openSettings()} />
            ) : null}
          </View>
        ) : null}
      </Section>

      <View style={styles.actions}>
        {editable ? (
          <Button testID="complete-report" label={t('report.complete')} variant="primary" onPress={complete} />
        ) : (
          <Button testID="duplicate-report" label={t('report.duplicate')} variant="primary" onPress={duplicate} />
        )}
        <Button testID="share-pdf" label={exporting === 'pdf' ? t('report.exporting') : t('report.exportPdf')} onPress={() => share('pdf')} busy={exporting === 'pdf'} disabled={!!exporting} />
        <Button testID="share-zip" label={exporting === 'zip' ? t('report.exporting') : t('report.exportData')} onPress={() => share('zip')} busy={exporting === 'zip'} disabled={!!exporting} />
        <Button testID="delete-report" label={t('report.delete')} variant="danger" onPress={remove} />
      </View>
      <Muted style={styles.notice}>{t('report.evidenceNotice')}</Muted>

      <PhotoModal
        photo={openPhoto}
        editable={editable}
        onClose={() => setOpenPhoto(null)}
        onCaption={setCaption}
        onDelete={deletePhoto}
      />
      <OptionPicker
        visible={sitePicker}
        title={t('report.changeSite')}
        selected={site?.id ?? ''}
        options={[{ value: '', label: t('reports.noSite') }, ...sites.map(s => ({ value: s.id, label: s.name, detail: s.address }))]}
        onSelect={changeSite}
        onClose={() => setSitePicker(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  saveState: { fontSize: 14, minWidth: 70, textAlign: 'right' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  inlineButton: { alignSelf: 'flex-start', marginBottom: 8, paddingHorizontal: 0 },
  observation: { borderTopWidth: 1, paddingTop: 12, marginBottom: 12 },
  obsLabel: { fontSize: 15, fontWeight: '600', marginBottom: 4 },
  obsText: { marginTop: 6, marginBottom: 6 },
  locationMessage: { marginTop: 8 },
  actions: { gap: 10, marginTop: 4 },
  notice: { marginTop: 16, textAlign: 'center' },
});
