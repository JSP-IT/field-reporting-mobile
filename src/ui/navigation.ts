/** A small stack navigator: four tabs at the root, screens pushed on top. Android's back button pops. */
import type { ReportFilter } from '../db/repository';

export type TabName = 'reports' | 'sites' | 'templates' | 'settings';

export type Route =
  | { name: 'reports'; filter?: Pick<ReportFilter, 'siteId'> }
  | { name: 'sites' }
  | { name: 'templates' }
  | { name: 'settings' }
  | { name: 'newReport'; siteId?: string }
  | { name: 'report'; id: string }
  | { name: 'site'; id?: string }
  | { name: 'template'; id?: string }
  | { name: 'licences' };

export const TABS: TabName[] = ['reports', 'sites', 'templates', 'settings'];

export interface Navigator {
  stack: Route[];
  push(route: Route): void;
  pop(): boolean;
  /** Replaces the screen on top (for example a new report replaces the "new report" form). */
  replace(route: Route): void;
  /** Switches to a tab and clears the screens above it. */
  tab(route: Extract<Route, { name: TabName }>): void;
}

export function reduceStack(stack: Route[], action: { type: 'push' | 'replace' | 'tab'; route: Route } | { type: 'pop' }): Route[] {
  switch (action.type) {
    case 'push':
      return [...stack, action.route];
    case 'pop':
      return stack.length > 1 ? stack.slice(0, -1) : stack;
    case 'replace':
      return [...stack.slice(0, -1), action.route];
    case 'tab':
      return [action.route];
  }
}
