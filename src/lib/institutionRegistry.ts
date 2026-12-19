import type { Faculty, Locale } from '../types/domain.ts';

export interface InstitutionGroup {
  key: string;
  labelEn: string;
  labelAr: string;
  faculties: Faculty[];
}

export function normalizeInstitutionKey(universityName: string): string {
  const lower = universityName.toLowerCase();
  if (lower.includes('king salman') || lower.includes('ksiu')) return 'king_salman_university';
  if (lower.includes('galala')) return 'galala_university';
  if (lower.includes('north sinai')) return 'north_sinai_university';
  if (lower.includes('sinai university') || lower.includes('sinai univ')) return 'sinai_university';
  if (lower.includes('arish')) return 'arish_university';
  if (lower.includes('languages')) return 'school_languages';
  if (lower.includes('ministry of education') || lower.includes('general')) {
    return 'school_general';
  }
  return `custom_${universityName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
}

export function getInstitutionLabel(key: string, fallback: string, locale: Locale): string {
  const labels: Record<string, { en: string; ar: string }> = {
    arish_university: { en: 'Arish University', ar: 'جامعة العريش' },
    north_sinai_university: { en: 'North Sinai University', ar: 'جامعة شمال سيناء' },
    sinai_university: { en: 'Sinai University (Arish & Kantara)', ar: 'جامعة سيناء (العريش والقنطرة)' },
    king_salman_university: {
      en: 'King Salman International University',
      ar: 'جامعة الملك سلمان الدولية',
    },
    galala_university: { en: 'Galala University', ar: 'جامعة الجلالة' },
    school_general: {
      en: '3rd Preparatory — General',
      ar: 'تالتة إعدادي — عام',
    },
    school_languages: {
      en: '3rd Preparatory — Languages',
      ar: 'تالتة إعدادي — لغات',
    },
  };
  const found = labels[key];
  if (found) return locale === 'ar' ? found.ar : found.en;
  return fallback;
}

export function groupFacultiesByInstitution(
  faculties: Faculty[],
  locale: Locale,
): InstitutionGroup[] {
  const order: Record<string, number> = {
    arish_university: 1,
    north_sinai_university: 2,
    sinai_university: 3,
    king_salman_university: 4,
    galala_university: 5,
    school_general: 6,
    school_languages: 7,
  };
  const map = new Map<string, InstitutionGroup>();
  for (const fac of faculties) {
    const key = normalizeInstitutionKey(fac.universityName);
    if (!map.has(key)) {
      map.set(key, {
        key,
        labelEn: getInstitutionLabel(key, fac.universityName, 'en'),
        labelAr: getInstitutionLabel(key, fac.universityName, 'ar'),
        faculties: [],
      });
    }
    map.get(key)!.faculties.push(fac);
  }
  return Array.from(map.values())
    .map((group) => ({
      ...group,
      faculties: [...group.faculties].sort((a, b) =>
        (locale === 'ar' ? a.nameAr : a.nameEn).localeCompare(
          locale === 'ar' ? b.nameAr : b.nameEn,
        ),
      ),
    }))
    .sort((a, b) => (order[a.key] ?? 99) - (order[b.key] ?? 99));
}

export const PRESET_UNIVERSITIES = [
  { key: 'arish_university', value: 'Arish University', labelEn: 'Arish University', labelAr: 'جامعة العريش' },
  { key: 'north_sinai_university', value: 'North Sinai University', labelEn: 'North Sinai University', labelAr: 'جامعة شمال سيناء' },
  { key: 'sinai_university', value: 'Sinai University (Arish & Kantara)', labelEn: 'Sinai University (Arish & Kantara)', labelAr: 'جامعة سيناء (العريش والقنطرة)' },
  { key: 'king_salman_university', value: 'King Salman International University', labelEn: 'King Salman International University', labelAr: 'جامعة الملك سلمان الدولية' },
  { key: 'galala_university', value: 'Galala University', labelEn: 'Galala University', labelAr: 'جامعة الجلالة' },
  { key: 'school_general', value: 'Egyptian Ministry of Education (General)', labelEn: 'Schools — General (عام)', labelAr: 'المرحلة الإعدادية والثانوية · عام' },
  { key: 'school_languages', value: 'Egyptian Ministry of Education (Languages)', labelEn: 'Schools — Languages (لغات)', labelAr: 'المرحلة الإعدادية والثانوية · لغات' },
];
