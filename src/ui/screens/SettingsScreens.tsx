import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../AppContext';
import { Screen } from '../components/Screen';
import { Body, Button, Choices, Muted, Section } from '../components/basics';
import type { LanguageSetting } from '../../i18n';
import type { ThemeSetting } from '../theme';
import { loadExampleData } from '../../demo/demoData';
import { ExportError } from '../../export/exporter';
import { NPM_PACKAGES } from '../../legal/thirdPartyLicences';
import { ANDROID_LIBRARIES, IOS_LIBRARIES } from '../../legal/nativeLicences';

export function SettingsScreen() {
  const app = useApp();
  const { repo, service, exporter, platform, i18n, nav, dataVersion, dataChanged, notify } = app;
  const t = i18n.t;
  const [counts, setCounts] = useState<{ sites: number; templates: number; reports: number; photos: number } | null>(null);
  const [hasExamples, setHasExamples] = useState(false);
  const [busy, setBusy] = useState<'examples' | 'export' | 'delete' | null>(null);

  useEffect(() => {
    repo.counts().then(setCounts);
    repo.hasExampleData().then(setHasExamples);
  }, [repo, dataVersion]);

  const loadExamples = async () => {
    setBusy('examples');
    try {
      await loadExampleData(service, i18n.language, new Date(), app.setClock);
      dataChanged();
      notify(t('settings.examplesLoaded'));
    } catch (e) {
      notify(t('common.error', { message: String((e as Error).message ?? e) }));
    } finally {
      setBusy(null);
    }
  };

  const removeExamples = async () => {
    setBusy('examples');
    try {
      await service.deleteExampleData();
      dataChanged();
      notify(t('settings.examplesRemoved'));
    } finally {
      setBusy(null);
    }
  };

  const exportAll = async () => {
    setBusy('export');
    try {
      const file = await exporter.allArchive(i18n);
      await platform.share(file, t('settings.exportAll'));
    } catch (e) {
      notify(e instanceof ExportError && e.code === 'empty' ? t('export.nothing') : t('export.failed', { message: String((e as Error).message ?? e) }));
    } finally {
      setBusy(null);
    }
  };

  const deleteAll = () => {
    Alert.alert(t('settings.deleteAll'), t('settings.deleteAllConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.continue'),
        style: 'destructive',
        onPress: () =>
          Alert.alert(t('settings.deleteAll'), t('settings.deleteAllAgain'), [
            { text: t('common.cancel'), style: 'cancel' },
            {
              text: t('settings.deleteAll'),
              style: 'destructive',
              onPress: async () => {
                setBusy('delete');
                try {
                  await service.deleteEverything();
                  // Settings are gone too: go back to the device language and theme.
                  app.setLanguageSetting('system');
                  app.setThemeSetting('system');
                  await service.startUp(i18n.language);
                  dataChanged();
                  notify(t('settings.deleted'));
                } finally {
                  setBusy(null);
                }
              },
            },
          ]),
      },
    ]);
  };

  return (
    <Screen title={t('settings.title')}>
      <Section title={t('settings.language')}>
        <Choices<LanguageSetting>
          label={t('settings.language')}
          value={app.languageSetting}
          onChange={v => app.setLanguageSetting(v ?? 'system')}
          items={[
            { value: 'system', label: t('settings.language.system') },
            { value: 'fi', label: 'Suomi' },
            { value: 'en', label: 'English' },
          ]}
        />
      </Section>
      <Section title={t('settings.theme')}>
        <Choices<ThemeSetting>
          label={t('settings.theme')}
          value={app.themeSetting}
          onChange={v => app.setThemeSetting(v ?? 'system')}
          items={[
            { value: 'system', label: t('settings.theme.system') },
            { value: 'light', label: t('settings.theme.light') },
            { value: 'dark', label: t('settings.theme.dark') },
          ]}
        />
      </Section>
      <Section title={t('settings.exampleData')}>
        <Muted>{t('settings.exampleHint')}</Muted>
        <View style={styles.buttons}>
          <Button testID="load-examples" label={t('settings.loadExamples')} onPress={loadExamples} busy={busy === 'examples'} disabled={!!busy} />
          {hasExamples ? (
            <Button label={t('settings.removeExamples')} variant="danger" onPress={removeExamples} disabled={!!busy} />
          ) : null}
        </View>
      </Section>
      <Section title={t('settings.data')}>
        {counts ? <Body>{t('settings.dataSummary', counts)}</Body> : null}
        <Muted style={styles.gap}>{t('settings.exportAllHint')}</Muted>
        <View style={styles.buttons}>
          <Button testID="export-all" label={t('settings.exportAll')} onPress={exportAll} busy={busy === 'export'} disabled={!!busy} />
          <Button testID="delete-all" label={t('settings.deleteAll')} variant="danger" onPress={deleteAll} busy={busy === 'delete'} disabled={!!busy} />
        </View>
      </Section>
      <Section title={t('settings.privacy')}>
        <Body>{t('settings.privacyText')}</Body>
        <Muted style={styles.gap}>{t('report.evidenceNotice')}</Muted>
      </Section>
      <Section title={t('settings.about')}>
        <Body>{`${t('app.name')} · ${t('settings.version', { version: app.appVersion })}`}</Body>
        <Muted>{t('settings.sourceCode')}</Muted>
        <Button label={t('settings.licences')} variant="ghost" onPress={() => nav.push({ name: 'licences' })} style={styles.inline} />
      </Section>
    </Screen>
  );
}

export function LicencesScreen() {
  const { i18n, palette: p } = useApp();
  const t = i18n.t;
  const row = (name: string, detail: string) => (
    <View key={name} style={[styles.row, { borderColor: p.divider }]} accessible accessibilityLabel={`${name}, ${detail}`}>
      <Text style={[styles.name, { color: p.text }]}>{name}</Text>
      <Text style={[styles.detail, { color: p.textMuted }]}>{detail}</Text>
    </View>
  );
  return (
    <Screen title={t('settings.licences')} back>
      <Body>{t('settings.licencesIntro')}</Body>
      <Section title="npm">{NPM_PACKAGES.map(x => row(x.name, `${x.version} · ${x.license}`))}</Section>
      <Section title="Android">{ANDROID_LIBRARIES.map(x => row(x.name, x.license))}</Section>
      <Section title="iOS">{IOS_LIBRARIES.map(x => row(x.name, x.license))}</Section>
      <Section title="MIT License">
        <Muted>{MIT_TEXT}</Muted>
      </Section>
    </Screen>
  );
}

const MIT_TEXT = `Copyright (c) 2026 JSP-IT

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

const styles = StyleSheet.create({
  buttons: { gap: 10, marginTop: 10 },
  gap: { marginTop: 8 },
  inline: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  row: { borderTopWidth: 1, paddingVertical: 8 },
  name: { fontSize: 15, fontWeight: '600' },
  detail: { fontSize: 13 },
});
