/**
 * The app shell: opens the database, runs the migrations and the start-up clean-up, keeps the language, theme and
 * navigation state, and draws the current screen with the tab bar.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  BackHandler,
  Linking,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import Share from 'react-native-share';
import { version as appVersion } from './package.json';
import { openDatabase } from './src/db/opSqlite';
import { migrate } from './src/db/migrations';
import { Repository, type Clock } from './src/db/repository';
import { deviceTimeZone } from './src/domain/time';
import { MediaStore } from './src/media/mediaStore';
import { fileAccess } from './src/media/fileAccess';
import { imageResizer } from './src/media/imageResizer';
import { pickImages } from './src/media/picker';
import { nativeLocation } from './src/location/nativeLocation';
import { ReportService } from './src/services/reportService';
import { Exporter } from './src/export/exporter';
import { resolveLanguage, translator, type LanguageSetting } from './src/i18n';
import { dark, light, type ThemeSetting } from './src/ui/theme';
import { reduceStack, TABS, type Navigator, type Route, type TabName } from './src/ui/navigation';
import { AppProvider, type AppContextValue, type Platform } from './src/ui/AppContext';
import { ReportsScreen } from './src/ui/screens/ReportsScreen';
import { NewReportScreen } from './src/ui/screens/NewReportScreen';
import { ReportScreen } from './src/ui/screens/ReportScreen';
import { SiteScreen, SitesScreen } from './src/ui/screens/SitesScreens';
import { TemplateScreen, TemplatesScreen } from './src/ui/screens/TemplatesScreens';
import { LicencesScreen, SettingsScreen } from './src/ui/screens/SettingsScreens';

interface Services {
  repo: Repository;
  service: ReportService;
  exporter: Exporter;
  clock: { fixed: Date | null };
}

/** The clock of new records. Example data sets it to the invented times of its reports. */
function makeClock(): Clock & { fixed: Date | null } {
  return {
    fixed: null,
    now() {
      return this.fixed ? new Date(this.fixed.getTime()) : new Date();
    },
    timeZone: deviceTimeZone,
  };
}

async function openServices(): Promise<Services> {
  const db = openDatabase();
  await migrate(db);
  const clock = makeClock();
  const repo = new Repository(db, clock);
  const media = new MediaStore(fileAccess, imageResizer);
  return {
    repo,
    service: new ReportService(repo, media),
    exporter: new Exporter(repo, media, fileAccess, appVersion),
    clock,
  };
}

const platform: Platform = {
  pickImages,
  location: nativeLocation,
  async share(file, title) {
    await Share.open({
      url: `file://${file.path}`,
      type: file.mimeType,
      filename: file.name,
      title,
      failOnCancel: false,
    });
  },
  openSettings: () => Linking.openSettings(),
};

const isLanguageSetting = (v: string | null): v is LanguageSetting => v === 'system' || v === 'fi' || v === 'en';
const isThemeSetting = (v: string | null): v is ThemeSetting => v === 'system' || v === 'light' || v === 'dark';

function CurrentScreen({ route }: { route: Route }) {
  switch (route.name) {
    case 'reports':
      return <ReportsScreen initialSiteId={route.filter?.siteId} />;
    case 'sites':
      return <SitesScreen />;
    case 'templates':
      return <TemplatesScreen />;
    case 'settings':
      return <SettingsScreen />;
    case 'newReport':
      return <NewReportScreen siteId={route.siteId} />;
    case 'report':
      return <ReportScreen key={route.id} id={route.id} />;
    case 'site':
      return <SiteScreen key={route.id ?? 'new'} id={route.id} />;
    case 'template':
      return <TemplateScreen key={route.id ?? 'new'} id={route.id} />;
    case 'licences':
      return <LicencesScreen />;
  }
}

function TabBar({ value }: { value: AppContextValue }) {
  const insets = useSafeAreaInsets();
  const { palette: p, nav, i18n } = value;
  const current = nav.stack[0].name;
  const icons: Record<TabName, string> = { reports: '☰', sites: '⌂', templates: '▦', settings: '⚙' };
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={i18n.t('app.tabs')}
      style={[styles.tabBar, { backgroundColor: p.surface, borderTopColor: p.divider, paddingBottom: insets.bottom }]}>
      {TABS.map(name => {
        const active = current === name;
        return (
          <Pressable
            key={name}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={i18n.t(`tabs.${name}`)}
            onPress={() => nav.tab({ name })}
            style={({ pressed }) => [styles.tab, pressed && { backgroundColor: p.surfaceAlt }]}>
            <Text style={[styles.tabIcon, { color: active ? p.primary : p.textMuted }]} importantForAccessibility="no">
              {icons[name]}
            </Text>
            <Text
              style={[styles.tabText, active ? styles.tabTextActive : null, { color: active ? p.primary : p.textMuted }]}>
              {i18n.t(`tabs.${name}`)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Shell() {
  const scheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const [services, setServices] = useState<Services | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [languageSetting, setLanguage] = useState<LanguageSetting>('system');
  const [themeSetting, setTheme] = useState<ThemeSetting>('system');
  const [stack, setStack] = useState<Route[]>([{ name: 'reports' }]);
  const [dataVersion, setDataVersion] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const messageTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const language = resolveLanguage(languageSetting);
  const i18n = useMemo(() => translator(language), [language]);
  const isDark = themeSetting === 'dark' || (themeSetting === 'system' && scheme === 'dark');
  const palette = isDark ? dark : light;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await openServices();
        const savedLanguage = await s.repo.getSetting('language');
        const savedTheme = await s.repo.getSetting('theme');
        const lang = isLanguageSetting(savedLanguage) ? savedLanguage : 'system';
        await s.service.startUp(resolveLanguage(lang));
        if (!cancelled) {
          setLanguage(lang);
          setTheme(isThemeSetting(savedTheme) ? savedTheme : 'system');
          setServices(s);
        }
      } catch (e) {
        if (!cancelled) {
          setStartError(String((e as Error)?.message ?? e));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const nav: Navigator = useMemo(
    () => ({
      stack,
      push: route => setStack(s => reduceStack(s, { type: 'push', route })),
      pop: () => {
        if (stack.length <= 1) {
          return false;
        }
        setStack(s => reduceStack(s, { type: 'pop' }));
        return true;
      },
      replace: route => setStack(s => reduceStack(s, { type: 'replace', route })),
      tab: route => setStack(s => reduceStack(s, { type: 'tab', route })),
    }),
    [stack],
  );

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => nav.pop());
    return () => sub.remove();
  }, [nav]);

  const notify = useCallback((text: string) => {
    setMessage(text);
    AccessibilityInfo.announceForAccessibility(text);
    if (messageTimer.current) {
      clearTimeout(messageTimer.current);
    }
    messageTimer.current = setTimeout(() => setMessage(null), 4500);
  }, []);

  useEffect(
    () => () => {
      if (messageTimer.current) {
        clearTimeout(messageTimer.current);
      }
    },
    [],
  );

  const dataChanged = useCallback(() => setDataVersion(v => v + 1), []);

  const value: AppContextValue | null = useMemo(() => {
    if (!services) {
      return null;
    }
    return {
      repo: services.repo,
      service: services.service,
      exporter: services.exporter,
      platform,
      i18n,
      palette,
      isDark,
      languageSetting,
      setLanguageSetting: v => {
        setLanguage(v);
        services.repo.setSetting('language', v).catch(() => undefined);
      },
      themeSetting,
      setThemeSetting: v => {
        setTheme(v);
        services.repo.setSetting('theme', v).catch(() => undefined);
      },
      nav,
      dataVersion,
      dataChanged,
      notify,
      setClock: date => {
        services.clock.fixed = date;
      },
      appVersion,
    };
  }, [services, i18n, palette, isDark, languageSetting, themeSetting, nav, dataVersion, dataChanged, notify]);

  const statusBar = (
    <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
  );

  if (!value) {
    return (
      <View style={[styles.centre, { backgroundColor: palette.background }]}>
        {statusBar}
        {startError ? (
          <Text accessibilityRole="alert" style={[styles.startText, { color: palette.danger }]}>
            {i18n.t('app.startFailed', { message: startError })}
          </Text>
        ) : (
          <>
            <ActivityIndicator color={palette.primary} />
            <Text style={[styles.startText, { color: palette.textMuted }]}>{i18n.t('app.loading')}</Text>
          </>
        )}
      </View>
    );
  }

  return (
    <AppProvider value={value}>
      {statusBar}
      <View style={[styles.flex, { backgroundColor: palette.background }]}>
        <View style={styles.flex}>
          <CurrentScreen route={stack[stack.length - 1]} />
        </View>
        {message ? (
          <View
            accessibilityLiveRegion="polite"
            style={[
              styles.banner,
              { backgroundColor: palette.text, marginBottom: 8 + (stack.length === 1 ? 0 : insets.bottom) },
            ]}>
            <Text style={[styles.bannerText, { color: palette.background }]}>{message}</Text>
            <Pressable
              onPress={() => setMessage(null)}
              accessibilityRole="button"
              accessibilityLabel={i18n.t('common.close')}
              hitSlop={10}>
              <Text style={[styles.bannerClose, { color: palette.background }]}>{'✕'}</Text>
            </Pressable>
          </View>
        ) : null}
        {stack.length === 1 ? <TabBar value={value} /> : null}
      </View>
    </AppProvider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Shell />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  startText: { fontSize: 16, textAlign: 'center' },
  tabBar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, minHeight: 56 },
  tabIcon: { fontSize: 20 },
  tabText: { fontSize: 13, marginTop: 2, fontWeight: '500' },
  tabTextActive: { fontWeight: '700' },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    gap: 12,
  },
  bannerText: { flex: 1, fontSize: 15 },
  bannerClose: { fontSize: 16, fontWeight: '700' },
});
