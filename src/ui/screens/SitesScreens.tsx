import React, { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../AppContext';
import { Screen } from '../components/Screen';
import { Button, Field, Muted } from '../components/basics';
import { emptySite, sortSites, validateSite, type Site, type SiteDraft, type SiteIssue } from '../../domain/sites';
import { RepositoryError } from '../../db/repository';
import type { TranslationKey } from '../../i18n';

export function SitesScreen() {
  const { repo, i18n, palette: p, nav, dataVersion } = useApp();
  const t = i18n.t;
  const [sites, setSites] = useState<(Site & { reportCount: number })[] | null>(null);
  useEffect(() => {
    repo.listSites().then(list => setSites(sortSites(list, i18n.language)));
  }, [repo, dataVersion, i18n.language]);
  return (
    <Screen
      title={t('sites.title')}
      right={<Button testID="new-site" label={t('sites.new')} variant="primary" onPress={() => nav.push({ name: 'site' })} />}>
      {sites && sites.length === 0 ? <Muted style={styles.empty}>{t('sites.empty')}</Muted> : null}
      {(sites ?? []).map(s => (
        <Pressable
          key={s.id}
          onPress={() => nav.push({ name: 'site', id: s.id })}
          accessibilityRole="button"
          accessibilityLabel={`${t('a11y.openSite', { name: s.name })}. ${[s.customer, s.address].filter(Boolean).join(', ')}. ${i18n.tn('sites.reports', s.reportCount)}`}
          style={({ pressed }) => [styles.card, { backgroundColor: p.surface, borderColor: p.divider, opacity: pressed ? 0.85 : 1 }]}>
          <Text style={[styles.title, { color: p.text }]}>{s.name}</Text>
          {s.customer ? <Text style={[styles.sub, { color: p.textMuted }]}>{s.customer}</Text> : null}
          {s.address ? <Text style={[styles.sub, { color: p.textMuted }]}>{s.address}</Text> : null}
          <Text style={[styles.sub, { color: p.textMuted }]}>
            {i18n.tn('sites.reports', s.reportCount)}
            {s.example ? ` · ${t('common.example')}` : ''}
          </Text>
        </Pressable>
      ))}
    </Screen>
  );
}

const FIELDS: { key: keyof SiteDraft; label: TranslationKey; multiline?: boolean; phone?: boolean }[] = [
  { key: 'name', label: 'sites.name' },
  { key: 'customer', label: 'sites.customer' },
  { key: 'address', label: 'sites.address', multiline: true },
  { key: 'contactName', label: 'sites.contactName' },
  { key: 'contactPhone', label: 'sites.contactPhone', phone: true },
  { key: 'notes', label: 'sites.notes', multiline: true },
];

export function SiteScreen({ id }: { id?: string }) {
  const { repo, service, i18n, nav, dataChanged, notify } = useApp();
  const t = i18n.t;
  const [draft, setDraft] = useState<SiteDraft>(emptySite());
  const [site, setSite] = useState<Site | null>(null);
  const [reportCount, setReportCount] = useState(0);
  const [issues, setIssues] = useState<SiteIssue[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) {
      return;
    }
    repo.listSites().then(list => {
      const s = list.find(x => x.id === id);
      if (s) {
        setSite(s);
        setReportCount(s.reportCount);
        setDraft({
          name: s.name,
          customer: s.customer,
          address: s.address,
          contactName: s.contactName,
          contactPhone: s.contactPhone,
          notes: s.notes,
        });
      }
    });
  }, [repo, id]);

  const save = async () => {
    const found = validateSite(draft);
    setIssues(found);
    if (found.length) {
      return;
    }
    setBusy(true);
    try {
      if (id) {
        await repo.updateSite(id, draft);
      } else {
        await repo.createSite(draft);
      }
      dataChanged();
      nav.pop();
    } catch (e) {
      if (e instanceof RepositoryError && e.code === 'invalid') {
        setIssues(e.details as SiteIssue[]);
      } else {
        notify(t('common.error', { message: String((e as Error).message ?? e) }));
      }
      setBusy(false);
    }
  };

  const remove = () => {
    if (!site) {
      return;
    }
    const message = reportCount
      ? t('sites.deleteWithReports', { name: site.name, count: reportCount })
      : t('sites.deleteConfirm', { name: site.name });
    Alert.alert(t('sites.delete'), message, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          await service.deleteSite(site.id);
          dataChanged();
          nav.pop();
        },
      },
    ]);
  };

  const issueFor = (key: keyof SiteDraft) => {
    const issue = issues.find(i => i.field === key);
    return issue ? t(`sites.issue.${issue.code}` as TranslationKey) : null;
  };

  return (
    <Screen title={id ? t('sites.edit') : t('sites.new')} back>
      {FIELDS.map(f => (
        <Field
          key={f.key}
          testID={`site-${f.key}`}
          label={f.key === 'name' ? `${t(f.label)} *` : t(f.label)}
          value={draft[f.key]}
          onChangeText={v => setDraft({ ...draft, [f.key]: v })}
          multiline={f.multiline}
          keyboardType={f.phone ? 'phone-pad' : undefined}
          error={issueFor(f.key)}
        />
      ))}
      <View style={styles.actions}>
        <Button testID="save-site" label={t('common.save')} variant="primary" onPress={save} busy={busy} />
        {site ? (
          <>
            <Button
              label={`${t('sites.showReports')} (${reportCount})`}
              onPress={() => nav.tab({ name: 'reports', filter: { siteId: site.id } })}
            />
            <Button label={t('sites.delete')} variant="danger" onPress={remove} />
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
  actions: { gap: 10, marginTop: 6 },
});
