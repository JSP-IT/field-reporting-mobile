import React, { createContext, useContext } from 'react';
import type { Repository } from '../db/repository';
import type { ReportService } from '../services/reportService';
import type { Exporter } from '../export/exporter';
import type { Translator, LanguageSetting } from '../i18n';
import type { Palette, ThemeSetting } from './theme';
import type { Navigator } from './navigation';
import type { LocationPlatform } from '../location/location';
import type { PickResult, PhotoSourceKind } from '../media/picker';
import type { ExportFile } from '../export/exporter';

export interface Platform {
  pickImages(kind: PhotoSourceKind, limit: number): Promise<PickResult>;
  location: LocationPlatform;
  share(file: ExportFile, title: string): Promise<void>;
  openSettings(): Promise<void>;
}

export interface AppContextValue {
  repo: Repository;
  service: ReportService;
  exporter: Exporter;
  platform: Platform;
  i18n: Translator;
  palette: Palette;
  isDark: boolean;
  languageSetting: LanguageSetting;
  setLanguageSetting(value: LanguageSetting): void;
  themeSetting: ThemeSetting;
  setThemeSetting(value: ThemeSetting): void;
  nav: Navigator;
  /** Grows whenever data changes, so that lists reload. */
  dataVersion: number;
  dataChanged(): void;
  notify(message: string): void;
  /** Sets the clock of new records (example data) or, with null, goes back to the real clock. */
  setClock(date: Date | null): void;
  appVersion: string;
}

const Context = createContext<AppContextValue | null>(null);

export function AppProvider({ value, children }: { value: AppContextValue; children: React.ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useApp(): AppContextValue {
  const v = useContext(Context);
  if (!v) {
    throw new Error('useApp outside AppProvider');
  }
  return v;
}
