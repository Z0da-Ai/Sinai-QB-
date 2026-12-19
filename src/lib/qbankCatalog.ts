import type {
  OfficialQBankModuleMeta,
  RichQBankQuestion,
  SrsCardState,
} from '../types/domain.ts';

export const OFFICIAL_QBANK_MODULES: OfficialQBankModuleMeta[] = [
  {
    id: 'mod_res',
    code: 'RES',
    nameAr: 'موديول الجهاز التنفسي (RES)',
    nameEn: 'Respiratory Module (RES)',
    shortDescAr:
      'بنك أسئلة شامل للفرقة الثانية طب العريش — أناتومي، باثولوجي، بيوكيمستري، ميكروبيولوجي، هستولوجي، طفيليات، أجنة، فسيولوجيا، فارماكولوجي وأسئلة مقالية MEQ بالشرح العربي.',
    shortDescEn:
      'Complete Arish Medicine Y2 Respiratory bank — Anatomy, Pathology, Biochemistry, Microbiology, Histology, Parasitology, Embryology, Physiology, Pharmacology & MEQ with Arabic rationales.',
    accentColor: '#0b2545',
    isAvailable: true,
    dataUrl: '/data/qbank_res.json',
    standaloneProductId: 'prod_qbank_res',
    defaultPriceEgp: 50,
    totalCount: 861,
    mcqCount: 815,
    meqCount: 46,
    previewSections: [
      'أناتومي',
      'ميكروبيولوجي',
      'بيوكيمستري',
      'باثولوجي',
      'هستولوجي',
      'طفيليات',
      'أسئلة مقالية (MEQ)',
    ],
  },
  {
    id: 'mod_bll',
    code: 'BLL',
    nameAr: 'موديول الدم واللمف (BLL)',
    nameEn: 'Blood & Lymph Module (BLL)',
    shortDescAr:
      'بنك أسئلة شامل للفرقة الثانية طب العريش — جينات، فارماكولوجي، فسيولوجيا، بيوكيمستري، الهيموجلوبين، طفيليات، باثولوجي، ميكروبيولوجي وأسئلة مقالية MEQ بالشرح العربي.',
    shortDescEn:
      'Complete Arish Medicine Y2 Blood & Lymph bank — Genetics, Pharmacology, Physiology, Biochemistry, Hemoglobin, Parasitology, Pathology & MEQ with Arabic rationales.',
    accentColor: '#991b1b',
    isAvailable: true,
    dataUrl: '/data/qbank_bll.json',
    standaloneProductId: 'prod_qbank_bll',
    defaultPriceEgp: 50,
    totalCount: 587,
    mcqCount: 539,
    meqCount: 48,
    previewSections: [
      'جينات',
      'فارماكولوجي',
      'فسيولوجيا',
      'بيوكيمستري',
      'الهيموجلوبين',
      'طفيليات',
      'أسئلة مقالية (MEQ)',
    ],
  },
  {
    id: 'mod_cvs',
    code: 'CVS',
    nameAr: 'موديول القلب والأوعية (CVS)',
    nameEn: 'Cardiovascular Module (CVS)',
    shortDescAr:
      'بنك أسئلة شامل للفرقة الثانية طب العريش — أناتومي، باثولوجي، فسيولوجيا، فارماكولوجي، ميكروبيولوجي، بيوكيمستري وأسئلة مقالية MEQ بالشرح العربي.',
    shortDescEn:
      'Complete Arish Medicine Y2 Cardiovascular bank — Anatomy, Pathology, Physiology, Pharmacology, Microbiology, Biochemistry & MEQ with Arabic rationales.',
    accentColor: '#b45309',
    isAvailable: true,
    dataUrl: '/data/qbank_cvs.json',
    standaloneProductId: 'prod_qbank_cvs',
    defaultPriceEgp: 50,
    totalCount: 157,
    mcqCount: 87,
    meqCount: 70,
    previewSections: [
      'أناتومي',
      'فسيولوجيا',
      'فارماكولوجي',
      'باثولوجي',
      'بيوكيمستري',
      'أسئلة مقالية (MEQ)',
    ],
  },
];

export const OFFICIAL_QBANK_MODULE_IDS = OFFICIAL_QBANK_MODULES.map((m) => m.id);

export function getOfficialModuleMeta(modId: string): OfficialQBankModuleMeta | undefined {
  return OFFICIAL_QBANK_MODULES.find((m) => m.id === modId);
}

// -----------------------------------------------------------------------------
// High-Yield Importance Scoring (Preserved from Arish Med Y2 Quiz Files)
// -----------------------------------------------------------------------------

const IMP_RULES: Record<string, Array<[number, RegExp]>> = {
  mod_bll: [
    [
      3,
      /hemophil|von willebrand|coagulat|clotting|factor\s+(viii|ix|xi)|thromboplastin|\bptt?\b|\binr\b|fibrin|warfarin|heparin/i,
    ],
    [
      3,
      /thalass|sickle|g6pd|glucose.?6|hemolytic|haemolytic|spherocyt|hba|hbf|hbs|mutation|deletion|frameshift|missense|nonsense|splice/i,
    ],
    [
      3,
      /malaria|plasmodium|falciparum|vivax|anopheles|sporozoit|merozoit|hookworm|ancylostom|trichuris|ascaris|strongyloid|echinococc|schistosom|leishman|wuchereria|bancrofti|filaria|worm/i,
    ],
    [3, /tonsil|palatine|lymph node|lymphatic|thoracic duct|spleen|thymus|drain/i],
    [3, /iron defic|ferritin|transferrin|microcytic|hypochromic|heme synthesis|porphyr/i],
    [
      2,
      /anemia|anaemia|hemoglobin|haemoglobin|blood group|transfusion|\brh\b|infect|immun|antibod|antigen|vaccin|fever|hiv|hepatitis|drug|treatment|therapy|dose/i,
    ],
  ],
  mod_res: [
    [
      3,
      /pneumonia|pneumococc|streptococc|staphylococc|klebsiella|mycoplasma|legionella|haemophil|influenza|covid|viral/i,
    ],
    [
      3,
      /\btb\b|tubercul|mycobacter|rifamp|isoniazid|anti-tb|mantoux|\bppd\b|sputum|ziehl|caseous|granuloma|\bbcg\b/i,
    ],
    [3, /emphysema|copd|asthma|bronchitis|chronic obstruct|smok|elastase|alpha.?1|bronchiectasis/i],
    [
      3,
      /larynx|vocal cord|trachea|bronchi\b|bronchial|bronchus|pleura|mediastin|diaphragm|thoracic wall|intercostal|nasal cavity|pharynx|paranasal|frontal sinus|maxillary sinus|hilum|fissure|(upper|lower|middle) lobe|\bribs?\b|sternum|\bnose\b/i,
    ],
    [
      2,
      /histolog|epitheli|ciliated|goblet|type i\b|type ii\b|pneumocyte|surfactant|macrophage|oxygen|\bco2\b|spirom|\bfev|compliance|ventilat|diffusion|tumor|tumour|cancer|carcinoma|necrosis|apoptosis|biopsy|inflammat|fibrosis|drug|inhaler|salbutamol|steroid|theophylline|montelukast|antibiotic|mutation|gene|enzyme|deficiency|embryo|branchial|pouch|cleft|fetal|neonat/i,
    ],
  ],
  mod_cvs: [[3, /./]],
};

const impCache = new Map<string, number>();

export function getQuestionImportance(modId: string, q: RichQBankQuestion): number {
  const key = `${modId}:${q.id}`;
  const cached = impCache.get(key);
  if (cached !== undefined) return cached;
  const text = `${q.q || ''} ${q.sec || ''} ${q.src || ''}`;
  let best = 1;
  for (const [score, regex] of IMP_RULES[modId] || []) {
    if (regex.test(text) && score > best) best = score;
  }
  if (q.type === 'meq' && best < 3) best += 1;
  impCache.set(key, best);
  return best;
}

// -----------------------------------------------------------------------------
// Lazy Module Loader (Fetches JSON Only When Unlocked)
// -----------------------------------------------------------------------------

const moduleQuestionsCache = new Map<string, RichQBankQuestion[]>();

export async function loadOfficialModuleQuestions(modId: string): Promise<RichQBankQuestion[]> {
  const existing = moduleQuestionsCache.get(modId);
  if (existing) return existing;
  const meta = getOfficialModuleMeta(modId);
  if (!meta || !meta.isAvailable || !meta.dataUrl) {
    return [];
  }
  const resp = await fetch(meta.dataUrl);
  if (!resp.ok) {
    throw new Error(`Failed to load question bank (${resp.status})`);
  }
  const parsed = (await resp.json()) as { questions?: RichQBankQuestion[] };
  const list = Array.isArray(parsed.questions) ? parsed.questions : [];
  moduleQuestionsCache.set(modId, list);
  return list;
}

// -----------------------------------------------------------------------------
// Per-User Spaced Repetition (SM-2) & Best Scores in localStorage
// -----------------------------------------------------------------------------

const DAY_MS = 86_400_000;

export function buildSrsKey(modId: string, questionId: number): string {
  return `${modId}:${questionId}`;
}

export function loadUserSrs(uid: string): Record<string, SrsCardState> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`sinai_qb_srs_${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SrsCardState>) : {};
  } catch {
    return {};
  }
}

export function saveUserSrs(uid: string, map: Record<string, SrsCardState>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`sinai_qb_srs_${uid}`, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function gradeUserSrs(
  uid: string,
  modId: string,
  questionId: number,
  good: boolean,
): { card: SrsCardState; all: Record<string, SrsCardState> } {
  const all = loadUserSrs(uid);
  const k = buildSrsKey(modId, questionId);
  const now = Date.now();
  const prev = all[k] ?? { e: 2.5, i: 0, r: 0, l: 0, due: now };
  const next: SrsCardState = { ...prev };

  if (!good) {
    next.l += 1;
    next.r = 0;
    next.e = Math.max(1.3, next.e - 0.2);
    next.i = 0;
    next.due = now + 10 * 60_000; // 10 minutes
  } else {
    next.r += 1;
    if (next.r === 1) next.i = 1;
    else if (next.r === 2) next.i = 3;
    else next.i = Math.round(next.i * next.e);
    next.e = Math.min(2.8, next.e + 0.1);
    next.due = now + next.i * DAY_MS;
  }

  all[k] = next;
  saveUserSrs(uid, all);
  return { card: next, all };
}

export function getModuleSrsStats(
  srsMap: Record<string, SrsCardState>,
  modId: string,
  totalCount: number,
): { due: number; mastered: number; seen: number; newCount: number } {
  const now = Date.now();
  const prefix = `${modId}:`;
  let due = 0;
  let mastered = 0;
  let seen = 0;
  for (const [k, card] of Object.entries(srsMap)) {
    if (!k.startsWith(prefix)) continue;
    seen += 1;
    if (card.due <= now) due += 1;
    if (card.r >= 2 && card.i >= 3) mastered += 1;
  }
  return {
    due,
    mastered,
    seen,
    newCount: Math.max(0, totalCount - seen),
  };
}

export function formatNextReview(card: SrsCardState, locale: 'ar' | 'en'): string {
  if (card.i === 0) {
    return locale === 'ar' ? 'المراجعة القادمة خلال 10 دقائق' : 'Next review in 10 mins';
  }
  if (card.i === 1) {
    return locale === 'ar' ? 'المراجعة القادمة غدًا' : 'Next review tomorrow';
  }
  return locale === 'ar'
    ? `المراجعة القادمة بعد ${card.i} أيام`
    : `Next review in ${card.i} days`;
}

export function loadUserBestScores(uid: string): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`sinai_qb_best_${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function saveUserBestScore(uid: string, modId: string, pct: number): Record<string, number> {
  const scores = loadUserBestScores(uid);
  if (scores[modId] === undefined || pct > scores[modId]) {
    scores[modId] = pct;
    try {
      window.localStorage.setItem(`sinai_qb_best_${uid}`, JSON.stringify(scores));
    } catch {
      // Ignore storage quota errors
    }
  }
  return scores;
}
