import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useApp } from '../AppContext';
import { Screen } from '../components/Screen';
import { Button, Choices, Field, Muted, Section } from '../components/basics';
import type { Template } from '../../domain/templates';
import type { Site } from '../../domain/sites';
import { sortSites } from '../../domain/sites';

export function NewReportScreen({ siteId: initialSite }: { siteId?: string }) {
  const { repo, i18n, nav, dataChanged, notify } = useApp();
  const t = i18n.t;
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [sites, setSites] = useState<Site[]>([]);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [siteId, setSiteId] = useState<string>(initialSite ?? '');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    repo.listTemplates().then(list => {
      setTemplates(list);
      if (list.length === 1) {
        setTemplateId(list[0].id);
      }
    });
    repo.listSites().then(list => setSites(sortSites(list, i18n.language)));
  }, [repo, i18n.language]);

  const create = async () => {
    const template = templates?.find(x => x.id === templateId);
    if (!template) {
      return;
    }
    setBusy(true);
    try {
      const site = sites.find(s => s.id === siteId);
      const report = await repo.createReport({
        templateId: template.id,
        siteId: site?.id ?? null,
        title: title.trim() || (site ? `${template.current.name}, ${site.name}` : template.current.name),
      });
      dataChanged();
      nav.replace({ name: 'report', id: report.id });
    } catch (e) {
      notify(t('common.error', { message: String((e as Error).message ?? e) }));
      setBusy(false);
    }
  };

  return (
    <Screen title={t('newReport.title')} back>
      <Section title={t('newReport.template')}>
        {templates && templates.length === 0 ? <Muted>{t('newReport.noTemplates')}</Muted> : null}
        <View accessibilityRole="radiogroup">
          <Choices
            label={t('newReport.template')}
            value={templateId}
            onChange={setTemplateId}
            items={(templates ?? []).map(x => ({ value: x.id, label: x.current.name }))}
          />
        </View>
      </Section>
      <Section title={t('newReport.site')}>
        <Choices
          label={t('newReport.site')}
          value={siteId}
          onChange={v => setSiteId(v ?? '')}
          items={[{ value: '', label: t('newReport.noSite') }, ...sites.map(s => ({ value: s.id, label: s.name }))]}
        />
      </Section>
      <Field label={t('newReport.reportTitle')} hint={t('newReport.titleHint')} value={title} onChangeText={setTitle} maxLength={150} />
      <Button
        testID="create-report"
        label={t('newReport.create')}
        variant="primary"
        onPress={create}
        busy={busy}
        disabled={!templateId}
        style={styles.create}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({ create: { marginTop: 8 } });
