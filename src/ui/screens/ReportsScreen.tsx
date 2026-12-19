import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../AppContext';
import { Screen, OptionPicker } from '../components/Screen';
import { Button, Choices, Field, Muted, StatusBadge } from '../components/basics';
import type { ReportFilter, ReportSummary } from '../../db/repository';
import type { ReportStatus } from '../../domain/reports';
import { addDays, isIsoDate, localTimestamp } from '../../domain/time';

type DatePreset = 'any' | 'today' | 'week' | 'month' | 'custom';

export function dateRange(preset: DatePreset, today: string, from: string, to: string): Pick<ReportFilter, 'from' | 'to'> {
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case 'week':
      return { from: addDays(today, -6), to: today };
    case 'month':
      return { from: addDays(today, -29), to: today };
    case 'custom':
      return { from: isIsoDate(from) ? from : undefined, to: isIsoDate(to) ? to : undefined };
    default:
      return {};
  }
}

export function ReportsScreen({ initialSiteId }: { initialSiteId?: string }) {
  const { repo, i18n, palette: p, nav, dataVersion } = useApp();
  const t = i18n.t;
  const [text, setText] = useState('');
  const [status, setStatus] = useState<ReportStatus | 'all'>('all');
  const [siteId, setSiteId] = useState<string | null>(initialSiteId ?? null);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [preset, setPreset] = useState<DatePreset>('any');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showFilters, setShowFilters] = useState(!!initialSiteId);
  const [picker, setPicker] = useState<'site' | 'template' | null>(null);
  const [results, setResults] = useState<ReportSummary[] | null>(null);
  const [total, setTotal] = useState(0);
  const [sites, setSites] = useState<{ id: string; name: string }[]>([]);
  const [templates, setTemplates] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    setSiteId(initialSiteId ?? null);
    if (initialSiteId) {
      setShowFilters(true);
    }
  }, [initialSiteId]);

  useEffect(() => {
    repo.listSites().then(s => setSites(s.map(x => ({ id: x.id, name: x.name }))));
    repo
      .listTemplates({ includeArchived: true })
      .then(list => setTemplates(list.map(x => ({ id: x.id, name: x.current.name }))));
    repo.counts().then(c => setTotal(c.reports));
  }, [repo, dataVersion]);

  const today = localTimestamp().slice(0, 10);
  const filter = useMemo<ReportFilter>(
    () => ({
      text,
      status: status === 'all' ? undefined : status,
      siteId: siteId ?? undefined,
      templateId: templateId ?? undefined,
      ...dateRange(preset, today, from, to),
    }),
    [text, status, siteId, templateId, preset, today, from, to],
  );

  useEffect(() => {
    let alive = true;
    const handle = setTimeout(() => {
      repo.searchReports(filter).then(r => alive && setResults(r));
    }, 150);
    return () => {
      alive = false;
      clearTimeout(handle);
    };
  }, [repo, filter, dataVersion]);

  const filtersActive = status !== 'all' || !!siteId || !!templateId || preset !== 'any';
  const clear = () => {
    setStatus('all');
    setSiteId(null);
    setTemplateId(null);
    setPreset('any');
    setFrom('');
    setTo('');
  };
  const siteName = sites.find(s => s.id === siteId)?.name;
  const templateName = templates.find(s => s.id === templateId)?.name;
  const dateError = (v: string) => (v && !isIsoDate(v) ? t('reports.filter.invalidDate') : null);

  return (
    <Screen
      title={t('reports.title')}
      right={
        <Button
          testID="new-report"
          label={t('reports.new')}
          variant="primary"
          onPress={() => nav.push({ name: 'newReport', siteId: siteId ?? undefined })}
        />
      }>
      <Field testID="report-search" label={t('reports.search')} hint={t('reports.searchHint')} value={text} onChangeText={setText} />
      <View style={styles.row}>
        <Button
          label={`${t('reports.filters')}${filtersActive ? ' •' : ''}`}
          variant="ghost"
          onPress={() => setShowFilters(v => !v)}
          accessibilityHint={filtersActive ? t('reports.clearFilters') : undefined}
        />
        {filtersActive ? <Button label={t('reports.clearFilters')} variant="ghost" onPress={clear} /> : null}
      </View>
      {showFilters ? (
        <View style={[styles.filters, { backgroundColor: p.surface, borderColor: p.divider }]}>
          <Text style={[styles.filterLabel, { color: p.text }]}>{t('reports.filter.status')}</Text>
          <Choices
            label={t('reports.filter.status')}
            value={status}
            onChange={v => setStatus(v ?? 'all')}
            items={[
              { value: 'all', label: t('reports.filter.allStatuses') },
              { value: 'draft', label: t('status.draft') },
              { value: 'completed', label: t('status.completed') },
            ]}
          />
          <Text style={[styles.filterLabel, { color: p.text }]}>{t('reports.filter.site')}</Text>
          <Button label={siteName ?? t('reports.filter.allSites')} onPress={() => setPicker('site')} />
          <Text style={[styles.filterLabel, { color: p.text }]}>{t('reports.filter.template')}</Text>
          <Button label={templateName ?? t('reports.filter.allTemplates')} onPress={() => setPicker('template')} />
          <Text style={[styles.filterLabel, { color: p.text }]}>{t('reports.filter.date')}</Text>
          <Choices
            label={t('reports.filter.date')}
            value={preset}
            onChange={v => setPreset(v ?? 'any')}
            items={[
              { value: 'any', label: t('reports.filter.anyDate') },
              { value: 'today', label: t('reports.filter.today') },
              { value: 'week', label: t('reports.filter.week') },
              { value: 'month', label: t('reports.filter.month') },
              { value: 'custom', label: t('reports.filter.custom') },
            ]}
          />
          {preset === 'custom' ? (
            <>
              <Field label={t('reports.filter.from')} value={from} onChangeText={setFrom} error={dateError(from)} keyboardType="numbers-and-punctuation" />
              <Field label={t('reports.filter.to')} value={to} onChangeText={setTo} error={dateError(to)} keyboardType="numbers-and-punctuation" />
            </>
          ) : null}
        </View>
      ) : null}

      {results === null ? null : results.length === 0 ? (
        <Muted style={styles.empty}>{total === 0 ? t('reports.empty') : t('reports.noMatches')}</Muted>
      ) : (
        <>
          <Text accessibilityLiveRegion="polite" style={[styles.count, { color: p.textMuted }]}>
            {i18n.tn('reports.count', results.length)}
          </Text>
          {results.map(r => (
            <ReportCard key={r.id} report={r} />
          ))}
        </>
      )}

      <OptionPicker
        visible={picker === 'site'}
        title={t('reports.filter.site')}
        selected={siteId ?? ''}
        options={[{ value: '', label: t('reports.filter.allSites') }, ...sites.map(s => ({ value: s.id, label: s.name }))]}
        onSelect={v => {
          setSiteId(v || null);
          setPicker(null);
        }}
        onClose={() => setPicker(null)}
      />
      <OptionPicker
        visible={picker === 'template'}
        title={t('reports.filter.template')}
        selected={templateId ?? ''}
        options={[
          { value: '', label: t('reports.filter.allTemplates') },
          ...templates.map(s => ({ value: s.id, label: s.name })),
        ]}
        onSelect={v => {
          setTemplateId(v || null);
          setPicker(null);
        }}
        onClose={() => setPicker(null)}
      />
    </Screen>
  );
}

function ReportCard({ report }: { report: ReportSummary }) {
  const { i18n, palette: p, nav } = useApp();
  const t = i18n.t;
  const completed = report.status === 'completed';
  const subtitle = [report.siteName ?? t('reports.noSite'), report.templateName].join(' · ');
  return (
    <Pressable
      onPress={() => nav.push({ name: 'report', id: report.id })}
      accessibilityRole="button"
      accessibilityLabel={`${t('a11y.openReport', { title: report.title })}. ${t(
        completed ? 'status.completed' : 'status.draft',
      )}. ${subtitle}. ${i18n.dateTime(report.createdAt)}`}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: p.surface, borderColor: p.divider, opacity: pressed ? 0.85 : 1 },
      ]}>
      <View style={styles.cardTop}>
        <Text style={[styles.cardTitle, { color: p.text }]} numberOfLines={2}>
          {report.title}
        </Text>
        <StatusBadge tone={completed ? 'ok' : 'neutral'} label={t(completed ? 'status.completed' : 'status.draft')} />
      </View>
      <Text style={[styles.cardSub, { color: p.textMuted }]} numberOfLines={1}>
        {subtitle}
      </Text>
      <Text style={[styles.cardSub, { color: p.textMuted }]}>
        {i18n.dateTime(report.createdAt)}
        {report.photoCount ? ` · ${i18n.tn('reports.photos', report.photoCount)}` : ''}
        {report.example ? ` · ${t('common.example')}` : ''}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, marginBottom: 8, flexWrap: 'wrap' },
  filters: { borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 14, gap: 6 },
  filterLabel: { fontSize: 15, fontWeight: '600', marginTop: 6 },
  empty: { marginTop: 24, textAlign: 'center', fontSize: 16 },
  count: { fontSize: 14, marginBottom: 8 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 10, minHeight: 72 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  cardTitle: { flex: 1, fontSize: 17, fontWeight: '700' },
  cardSub: { fontSize: 14, marginTop: 4 },
});
