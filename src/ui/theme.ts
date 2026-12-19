/**
 * Colours of the light and dark themes. Text colours meet WCAG 2.2 AA (4.5:1) on every surface they are used on, and
 * outlines of controls meet 3:1; tests/theme.test.ts checks the pairs. Status is never shown by colour alone: every
 * status has a text and an icon as well.
 */
import type { Tone } from '../domain/templates';

export interface Palette {
  background: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  textMuted: string;
  /** Borders of inputs and other controls (3:1 against the surface). */
  outline: string;
  /** Thin separators that only decorate. */
  divider: string;
  primary: string;
  onPrimary: string;
  primarySoft: string;
  onPrimarySoft: string;
  danger: string;
  onDanger: string;
  ok: string;
  attention: string;
  fault: string;
  neutral: string;
  okSoft: string;
  attentionSoft: string;
  faultSoft: string;
  neutralSoft: string;
  focus: string;
}

export const light: Palette = {
  background: '#F6F7F9',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF1F5',
  text: '#14181F',
  textMuted: '#4A5361',
  outline: '#6B7584',
  divider: '#D5DAE1',
  primary: '#0B5CAD',
  onPrimary: '#FFFFFF',
  primarySoft: '#DCE9F8',
  onPrimarySoft: '#0A4A8C',
  danger: '#B3261E',
  onDanger: '#FFFFFF',
  ok: '#1E6B34',
  attention: '#8A5300',
  fault: '#B3261E',
  neutral: '#4A5361',
  okSoft: '#E3F2E7',
  attentionSoft: '#FCEFD9',
  faultSoft: '#FBE4E2',
  neutralSoft: '#EEF1F5',
  focus: '#0B5CAD',
};

export const dark: Palette = {
  background: '#12161C',
  surface: '#1B2129',
  surfaceAlt: '#252C36',
  text: '#E8ECF1',
  textMuted: '#AEB8C5',
  outline: '#8893A2',
  divider: '#333C48',
  primary: '#8CC0F7',
  onPrimary: '#0A1A2C',
  primarySoft: '#1E3550',
  onPrimarySoft: '#CFE3FA',
  danger: '#F4A39C',
  onDanger: '#2B0B08',
  ok: '#86D69F',
  attention: '#F2BF66',
  fault: '#F4A39C',
  neutral: '#AEB8C5',
  okSoft: '#1D3324',
  attentionSoft: '#3A2D14',
  faultSoft: '#3D1D1B',
  neutralSoft: '#252C36',
  focus: '#8CC0F7',
};

export type ThemeSetting = 'system' | 'light' | 'dark';

export function toneColour(p: Palette, tone: Tone): { fg: string; bg: string } {
  switch (tone) {
    case 'ok':
      return { fg: p.ok, bg: p.okSoft };
    case 'attention':
      return { fg: p.attention, bg: p.attentionSoft };
    case 'fault':
      return { fg: p.fault, bg: p.faultSoft };
    default:
      return { fg: p.neutral, bg: p.neutralSoft };
  }
}

/** A symbol per tone, so that status is never shown by colour alone. */
export const TONE_SYMBOL: Record<Tone, string> = {
  ok: '✓',
  attention: '!',
  fault: '✕',
  neutral: '•',
};

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** WCAG contrast ratio of two #RRGGBB colours. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
