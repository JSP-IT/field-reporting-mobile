/** Customers and work sites. A report may belong to one site. */

export interface Site {
  id: string;
  name: string;
  customer: string;
  address: string;
  contactName: string;
  contactPhone: string;
  notes: string;
  example: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export type SiteDraft = Pick<Site, 'name' | 'customer' | 'address' | 'contactName' | 'contactPhone' | 'notes'>;

export const SITE_LIMITS = {
  name: 120,
  customer: 120,
  address: 300,
  contactName: 120,
  contactPhone: 40,
  notes: 2000,
} as const;

export type SiteIssue = { field: keyof SiteDraft; code: 'required' | 'tooLong' | 'invalidPhone' };

export function emptySite(): SiteDraft {
  return { name: '', customer: '', address: '', contactName: '', contactPhone: '', notes: '' };
}

export function validateSite(s: SiteDraft): SiteIssue[] {
  const issues: SiteIssue[] = [];
  if (!s.name.trim()) {
    issues.push({ field: 'name', code: 'required' });
  }
  for (const key of Object.keys(SITE_LIMITS) as (keyof SiteDraft)[]) {
    if (s[key].trim().length > SITE_LIMITS[key]) {
      issues.push({ field: key, code: 'tooLong' });
    }
  }
  if (s.contactPhone.trim() && !/^[+()0-9 -]{3,40}$/.test(s.contactPhone.trim())) {
    issues.push({ field: 'contactPhone', code: 'invalidPhone' });
  }
  return issues;
}

export function normaliseSite(s: SiteDraft): SiteDraft {
  return {
    name: s.name.trim(),
    customer: s.customer.trim(),
    address: s.address.trim(),
    contactName: s.contactName.trim(),
    contactPhone: s.contactPhone.trim(),
    notes: s.notes.trim(),
  };
}

/** Sorts by name with the language's collation, so that Å, Ä and Ö come after Z in Finnish. */
export function sortSites<T extends { name: string }>(sites: T[], language: string): T[] {
  let collator: Intl.Collator | null = null;
  try {
    collator = new Intl.Collator(language, { sensitivity: 'base' });
  } catch {
    collator = null;
  }
  return [...sites].sort((a, b) => (collator ? collator.compare(a.name, b.name) : a.name.localeCompare(b.name)));
}
