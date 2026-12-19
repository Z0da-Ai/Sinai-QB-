import type { ModuleItem, PlanDay, PlanTask, TaskType } from '../types/domain.ts';

export type ArishModCode = 'RES' | 'BLL' | 'CVS';
export type ArishPart = 'T' | 'P';

export interface ArishExamMilestone {
  id: string;
  date: string;
  code: string;
  moduleId: string;
  modCode: ArishModCode | 'RESEARCH';
  part: ArishPart | 'R';
  titleEn: string;
  titleAr: string;
  badgeEn: string;
  badgeAr: string;
}

export interface ArishTaskMeta {
  stableTaskKey: string;
  modCode: ArishModCode;
  subject: string;
  kind:
    | 'first_study'
    | 'research'
    | 'progressive_review'
    | 'focused_review'
    | 'dedicated_revision'
    | 'final_review_night'
    | 'exam';
  part: ArishPart;
  flags: string;
  tagEn: string;
  tagAr: string;
  pageNote?: string;
  isIdentify: boolean;
  isExam: boolean;
}

export const ARISH_MED_Y2_S1_PLAN_META = {
  id: 'plan_y2_s1',
  facultyId: 'arish_medicine',
  cohortId: 'med_y2_s1',
  titleEn: 'Excellence Plan — Arish Medicine Year 2 (Term 1)',
  titleAr: 'خطة الامتياز — تانية طب العريش (الترم الأول)',
  changelogNote:
    'Official 52-day Arish Medicine Year 2 Term 1 schedule covering RES, BLL, CVS, Research Project 1.2, progressive & focused reviews, and OSPE milestones.',
  startDate: '2026-12-22',
  endDate: '2027-02-11',
  totalDays: 52,
};

export const ARISH_MED_Y2_S1_MODULES: ModuleItem[] = [
  {
    id: 'mod_resp',
    facultyId: 'arish_medicine',
    cohortId: 'med_y2_s1',
    code: 'RES',
    nameEn: 'Respiratory System',
    nameAr: 'الجهاز التنفسي',
    accentColor: '#4f46e5',
    examDate: '2027-01-10',
    sortOrder: 1,
  },
  {
    id: 'mod_bll',
    facultyId: 'arish_medicine',
    cohortId: 'med_y2_s1',
    code: 'BLL',
    nameEn: 'Blood & Lymph',
    nameAr: 'الدم والليمفاوي',
    accentColor: '#0284c7',
    examDate: '2027-01-17',
    sortOrder: 2,
  },
  {
    id: 'mod_cvs',
    facultyId: 'arish_medicine',
    cohortId: 'med_y2_s1',
    code: 'CVS',
    nameEn: 'Cardiovascular System',
    nameAr: 'القلب والأوعية الدموية',
    accentColor: '#059669',
    examDate: '2027-02-09',
    sortOrder: 3,
  },
];

const MOD_CODE_TO_ID: Record<ArishModCode, string> = {
  RES: 'mod_resp',
  BLL: 'mod_bll',
  CVS: 'mod_cvs',
};

export const ARISH_MED_Y2_S1_EXAMS: ArishExamMilestone[] = [
  {
    id: 'ex_res_t',
    date: '2027-01-10',
    code: 'RES',
    moduleId: 'mod_resp',
    modCode: 'RES',
    part: 'T',
    titleEn: 'RES Written Exam',
    titleAr: 'امتحان RES النظري',
    badgeEn: 'MCQ + MEQ',
    badgeAr: 'نظري · MCQ + MEQ',
  },
  {
    id: 'ex_research',
    date: '2027-01-10',
    code: 'Research',
    moduleId: 'mod_resp',
    modCode: 'RESEARCH',
    part: 'R',
    titleEn: 'Research Project 1.2',
    titleAr: 'امتحان Research 1.2',
    badgeEn: 'MCQ',
    badgeAr: 'MCQ',
  },
  {
    id: 'ex_res_p',
    date: '2027-01-14',
    code: 'RES OSPE',
    moduleId: 'mod_resp',
    modCode: 'RES',
    part: 'P',
    titleEn: 'RES OSPE Practical',
    titleAr: 'عملي RES OSPE',
    badgeEn: 'OSPE',
    badgeAr: 'عملي · OSPE',
  },
  {
    id: 'ex_bll_t',
    date: '2027-01-17',
    code: 'BLL',
    moduleId: 'mod_bll',
    modCode: 'BLL',
    part: 'T',
    titleEn: 'BLL Written Exam',
    titleAr: 'امتحان BLL النظري',
    badgeEn: 'MCQ + MEQ',
    badgeAr: 'نظري · MCQ + MEQ',
  },
  {
    id: 'ex_bll_p',
    date: '2027-01-21',
    code: 'BLL OSPE',
    moduleId: 'mod_bll',
    modCode: 'BLL',
    part: 'P',
    titleEn: 'BLL OSPE Practical',
    titleAr: 'عملي BLL OSPE',
    badgeEn: 'OSPE',
    badgeAr: 'عملي · OSPE',
  },
  {
    id: 'ex_cvs_t',
    date: '2027-02-09',
    code: 'CVS',
    moduleId: 'mod_cvs',
    modCode: 'CVS',
    part: 'T',
    titleEn: 'CVS Written Exam',
    titleAr: 'امتحان CVS النظري',
    badgeEn: 'MCQ + MEQ',
    badgeAr: 'نظري · MCQ + MEQ',
  },
  {
    id: 'ex_cvs_p',
    date: '2027-02-11',
    code: 'CVS OSPE',
    moduleId: 'mod_cvs',
    modCode: 'CVS',
    part: 'P',
    titleEn: 'CVS OSPE Practical',
    titleAr: 'عملي CVS OSPE',
    badgeEn: 'OSPE',
    badgeAr: 'عملي · OSPE',
  },
];

const RAW_DATA: Record<ArishModCode, string> = {
  RES: `@Anatomy
Lec 1: Anatomy Lecture 1 (Book p57–100)|60|t
Lec 2: Anatomy Lecture 2|60|t
Lec 3: Anatomy Lecture 3|60|t
Lec 4: Anatomy Lecture 4|60|t
Lab 1: Anatomy Lab 1 [A/B/C/D]|40|p
Lab 2: Anatomy Lab 2 [A/B/C/D]|40|p
Lab 3: Anatomy Lab 3 [A/B/C/D]|40|p
@Physiology
Lec 1: Physiology (Respiration physiology.pdf, 33p)|55|t
Lec 2: Physiology|55|t
Lec 3: Physiology|55|t
Lec 4: Physiology|55|t
Lec 5: Physiology|55|t
Lec 6: Physiology|55|t
Lab 1: Physiology Lab [A&B / C&D]|45|p
@Pathology
Lec 1: Pathology|75|t
Lec 2: Pathology|75|t
Lec 3: Pathology|75|t
Lec 4: Pathology|75|t
Lab 1: Pathology Identify [A&B / C&D]|55|pi
Lab 2: Pathology Identify [A&B / C&D]|55|pi
Lab 3: Pathology Identify [A&B / C&D]|55|pi
Lab 4: Pathology Identify [A&B / C&D]|55|pi
@Pharmacology
Lec 1: Pharmacology (Book p80–93)|65|t
Lec 2: Pharmacology|65|t
Lab 1: Pharmacology Lab [A&B / C&D]|50|p
@Microbiology
Lec 1: Microbiology (microbiology 2nd.pdf p60–73, 78–79)|65|t
Lec 2: Microbiology|65|t
Lec 3: Microbiology|65|t
Lab 1: Microbiology Lab [A&B / C&D]|45|p
@Parasitology
Lec 1: Parasitology|60|t
Lec 2: Parasitology|60|t
Lec 3: Parasitology|60|t
Lab 1: Parasitology Lab Identify [A&B / C&D]|50|pi
@Biochemistry
Lec 1: Biochemistry|60|t
Lec 2: Biochemistry|60|t
Lab 1: Biochemistry Lab|40|p
@Histology
Lec 1: Histology Lecture (Histology 2nd__year_hand_book_2026_final.pdf p24–42, 70–76)|75|t
Lab 1: Histology Lab Identify [A&B / C&D]|60|pi
@Genetics
Lec 1: Genetics Lecture|45|t
Lab 1: Genetics Lab|35|p
@Public Health
Unit 1: PHC 1|40|t
Unit 2: Public Health Lecture|40|t
Unit 3: PHC 2|40|t
@Skill Lab & TBL
Skill Lab|45|p
TBL 1|40|t
TBL 2|40|t`,
  BLL: `@Physiology
1- Blood I.pdf (24p)|75|t
2- Blood II.pdf (22p)|70|t
3- Blood III.pdf (22p)|70|t
Blood & Lymph physiology.pdf (20p)|95|t
coagulation cascade QuistionS.pdf (1p)|30|q
@Pathology
1- Hemoglobin.pdf (11p) / Hemoglibinopaties 1.pdf (22p)|75|t
2- Hemolytic Anemia.pdf (39p) + Hemolytic Anemia.pdf (39p)|90|t
Haemolytic Anaemias MCQ.pdf (7p)|35|q
2- Lymphoma.pdf (32p)|80|t
2- Lymphoma Lab.pdf (15p)|45|pi
1- Leukemia Lab.pdf (21p)|55|pi
3- Haemodynamic Disorders.pdf (50p)|100|t
Pathology_Leukemia_Lymphoma CD.pdf (7p)|35|t
@Pharmacology
1- Anti Anemia Drugs.pdf (73p)|140|t
1- Treatment of anemia Lab.pdf (52p)|105|p
2- Anticoagulant and Coagulant Drugs.pdf (70p)|140|t
2- Hemostasis & antithrombotic therapy lab.pdf (60p)|115|p
مذاكرة قسم Blood في كتاب الفارما|30|t
@Microbiology
1- Blood bacterial infections.pdf (20p)|65|t
2- BIGSTOCK.pdf (35p)|90|t
3- RNA Viruses.pdf (33p)|85|t
Major Blood-borne Viruses Lab.pdf (12p)|45|p
مذاكرة قسم Blood في كتاب الميكرو (microbiology 2nd.pdf)|35|t
@Parasitology
2- Diphylobothrium Latum&Trichuris TrichuraTaeni.pdf (28p)|85|t
3- Trichuris Trichura.pdf (9p)|35|t
4- Wuchereria bancrofti.pdf (16p)|60|t
5- Visceral Leishmaniasis.pdf (19p)|65|t
BBL Parasitology MCQ.pdf (18p)|75|q
مذاكرة Identify شرائح Parasitology|70|pi
@Biochemistry
Biochemistery 2nd year 1st term-1.pdf p2–21|60|t
2- Iron.pdf (5p)|25|t
3- Vitamin K.pdf (4p)|20|t
Section 1 Liver function tests, Bilirubin.pdf (22p)|55|p
Liver function tests, Bilirubin Lab.pdf (22p)|45|p
Bilirubin and Jaundice MCQ.pdf (6p, 20 Q) + Bilirubin Lab Form.pdf (2p, 10 Q)|50|q
@Histology
1- Histology of blood.pdf (20p)|65|t
2- Histology of blood.pdf (29p)|85|t
Blood Histology lab.pdf (16p)|55|pi
مذاكرة الهاندبوك لـ Blood|35|t
@Genetics
1- Genetics basis of hemophilia.pdf (32p) / Genetics basis of hemophilia-1.pdf (32p)|120|t
Hemophilia Task.pdf (1p)|25|q
Hemophilia MCQ.pdf (5p) + Hemophilia MCQ Answer key.pdf (6p)|50|q
DNA_Mutation_Practical.pdf (7p)|35|p
مذاكرة وراثة الدم والأمراض الوراثية|155|t
@Anatomy
Blood & Lymph Lab.pdf (35p) مذاكرة عملي اختيارية|60|px`,
  CVS: `@Anatomy
1- Heart.pdf (Anatomy Book p2–56)|95|t
2- Blood supply of the heart.pdf|95|t
3- Major arteries of the body.pdf|85|t
4- Major veins of the body.pdf|85|t
5- Blood vessels of upper limb.pdf|75|t
6- Blood Supply of the lower limb.pdf|75|t
CVS Lab.pdf (34p)|60|p
CVS OSPE.pdf (27p)|60|pi
@Physiology
1- CVS Physiology I.pdf|95|t
2- CVS Physiology II.pdf|95|t
3- CVS Physiology III.pdf|95|t
4- Blood Pressure Regulation (SP).pdf|85|t
مذاكرة الفصول المتبقية من CVS physiology.pdf (127p)|160|t
1- ECG Lab I.pdf (25p)|75|p
2- ECG Lab II.pdf (38p)|95|p
2- ECG Task.pdf (2p)|25|q
3- Phonocardiogram.pdf (54p)|95|p
@Pathology
1- Ischemic heart disease (SP).pdf / (1).pdf (43p)|110|t
1- Ischemic heart disease Lab.pdf|65|pi
2- Rheumatic Fever.pdf|90|t
2- Rheumatic Fever Lab.pdf|65|pi
cvs_pathology CD.pdf (9p)|45|t
Heart Failure Pathology (مذاكرة من المرجع)|75|t
@Pharmacology
Pharmacology Book p34–79: Anti-hypertensives, Anti-anginals, Anti-arrhythmics|120|t
4- Heart Failure Drugs.pdf (29p, 8 cases + 5 MEQs + 4 MCQs)|70|tq
1- Treatment of ischemic heart diseases lab.pdf (50p + 6 cases)|70|p
2- Treatment of hypertension and heart failure.pdf (57p + 4 cases)|75|p
CVS Pharmacology form.pdf (2p, 10 MCQs)|25|q
@Biochemistry
2- Lipid Transport.pdf (Book p22–50)|35|t
3- De novo synthesis of fatty acids.pdf|35|t
4- Lipolysis.pdf|30|t
S1 Cholesterol & Hyperlipidemia (1).pdf / 1- Cholesterol & Hyperlipidemia lab.pdf (18p) + Cholesterol & Hyperlipidemia Lab MCQ.pdf (6p, 20 Q)|65|pq
S2 Cardiac Markers.pdf (28p) / 2- Cardiac Markers Lab.pdf (15p) + Cardiac Markers Lab MCQ.pdf (6p, 20 Q) + Cardiac Markers Lab Form.pdf (3p, 10 Q)|75|pq
@Microbiology
CVS Microbiology محاضرات ومعمل: Infective Endocarditis, Rheumatic fever, Myocarditis/Pericarditis (microbiology 2nd.pdf p41–59, 76–77)|210|tp
@Histology
Histology of CVS (Heart wall, Blood vessels) + Identify Labs (Hand book p18–23, 62–69)|180|tpi
@Public Health
1- Coronary heart disease epidemiology.pdf (32p)|60|t
2- Hypertension epidemiology.pdf (25p)|60|t`,
};

const CVS_START = '2027-01-22';

const EVE_MAP: Record<string, [ArishModCode, ArishPart]> = {
  '2027-01-09': ['RES', 'T'],
  '2027-01-13': ['RES', 'P'],
  '2027-01-16': ['BLL', 'T'],
  '2027-01-20': ['BLL', 'P'],
  '2027-02-08': ['CVS', 'T'],
  '2027-02-10': ['CVS', 'P'],
};

const FOCUS_MAP: Record<string, [ArishModCode, ArishPart]> = {
  '2027-01-11': ['RES', 'P'],
  '2027-01-12': ['RES', 'P'],
  '2027-01-15': ['BLL', 'T'],
  '2027-01-18': ['BLL', 'P'],
  '2027-01-19': ['BLL', 'P'],
};

const DED_MAP: Record<string, [ArishPart, number, number]> = {
  '2027-02-05': ['T', 0, 0.6],
  '2027-02-06': ['P', 0, 1],
  '2027-02-07': ['T', 0.6, 1],
};

interface RawUnit {
  seqIndex: number;
  m: ArishModCode;
  s: string;
  n: string;
  d: number;
  t: string;
}

function capText(value: string, max: number): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

function clampMinutes(mins: number): number {
  return Math.max(5, Math.min(600, Math.round(mins)));
}

function slugifyAscii(str: string, maxLen = 14): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen) || 'item';
}

function cleanUnitName(raw: string): { title: string; pageNote?: string } {
  const extras: string[] = [];
  const title = raw
    .replace(/\.pdf/gi, '')
    .replace(/\s*\((\d+p[^)]*)\)/g, (_, x: string) => {
      extras.push(x.replace(/^(\d+)p/, '$1 صفحة'));
      return '';
    })
    .replace(/^\d+-\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return {
    title,
    pageNote: extras.length > 0 ? extras.join(' · ') : undefined,
  };
}

function hasPart(flags: string, part: ArishPart): boolean {
  return part === 'T' ? /[tq]/.test(flags) : /[pi]/.test(flags);
}

function mapTaskTypeFromFlags(flags: string): TaskType {
  if (flags.includes('p') || flags.includes('i')) return 'practical';
  if (flags.includes('q') && !flags.includes('t')) return 'review';
  return 'lecture';
}

function resolveUnitTag(flags: string): { en: string; ar: string } {
  if (flags.includes('i') && flags.includes('p')) {
    return { en: 'Practical · Identify', ar: 'عملي · Identify' };
  }
  if (flags.includes('i')) return { en: 'Identify', ar: 'Identify' };
  if (flags.includes('p') && flags.includes('q')) {
    return { en: 'Practical · MCQ', ar: 'عملي · MCQ' };
  }
  if (flags.includes('p')) return { en: 'Practical', ar: 'عملي' };
  if (flags.includes('q') && flags.includes('t')) {
    return { en: 'Written · MCQ', ar: 'نظري · MCQ' };
  }
  if (flags.includes('q')) return { en: 'MCQ Drill', ar: 'تدريب MCQ' };
  return { en: 'Written', ar: 'نظري' };
}

function buildArishMedY2S1Schedule(): {
  days: PlanDay[];
  tasks: PlanTask[];
  taskMeta: Record<string, ArishTaskMeta>;
} {
  // 1. Parse all study units in exact source order
  const allUnits: RawUnit[] = [];
  let seqCounter = 0;
  for (const modCode of ['RES', 'BLL', 'CVS'] as ArishModCode[]) {
    let currentSubject = '';
    for (const rawLine of RAW_DATA[modCode].split('\n')) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith('@')) {
        currentSubject = line.slice(1).trim();
        continue;
      }
      const [name, durStr, flags] = line.split('|');
      seqCounter += 1;
      allUnits.push({
        seqIndex: seqCounter,
        m: modCode,
        s: currentSubject,
        n: name,
        d: Number(durStr) || 45,
        t: flags || 't',
      });
    }
  }

  const coreUnits = allUnits.filter((u) => !u.t.includes('x'));
  const queue = [...coreUnits];
  const seen: RawUnit[] = [];
  const ptr: Record<string, number> = {};
  let researchSessions = 0;

  // 2. Build all 52 UTC calendar days from 2026-12-22 to 2027-02-11
  const startUtc = Date.UTC(2026, 11, 22);
  const endUtc = Date.UTC(2027, 1, 11);

  const daysOut: PlanDay[] = [];
  const tasksOut: PlanTask[] = [];
  const taskMetaOut: Record<string, ArishTaskMeta> = {};

  let dayNumber = 0;
  for (let ts = startUtc; ts <= endUtc; ts += 86_400_000) {
    dayNumber += 1;
    const dObj = new Date(ts);
    const k = dObj.toISOString().slice(0, 10);
    const weekday = dObj.getUTCDay(); // 0 Sun .. 5 Fri, 6 Sat
    const dayExams = ARISH_MED_Y2_S1_EXAMS.filter((e) => e.date === k);
    const dayPad = String(dayNumber).padStart(2, '0');
    const planDayId = `y2s1_d${dayPad}`;
    const dateCompact = k.replace(/-/g, '');

    const cap =
      dayExams.length > 0
        ? 0
        : k <= '2027-01-08'
          ? weekday >= 5
            ? 420
            : 300
          : weekday >= 5
            ? 360
            : 210;

    interface ScheduledEntry {
      stableTaskKey: string;
      modCode: ArishModCode;
      subject: string;
      titleEn: string;
      titleAr: string;
      taskType: TaskType;
      estimatedMinutes: number;
      meta: ArishTaskMeta;
    }

    const entries: ScheduledEntry[] = [];

    const pushReview = (
      modCode: ArishModCode,
      part: ArishPart,
      minutes: number,
      kind: 'progressive_review' | 'focused_review' | 'final_review_night',
      pool: RawUnit[],
    ) => {
      if (minutes < 15 || pool.length === 0) return;
      const key = `${modCode}${part}`;
      const isNight = kind === 'final_review_night';
      const count = isNight
        ? pool.length
        : Math.min(pool.length, Math.max(1, Math.round(minutes / (kind === 'progressive_review' ? 20 : 35))));
      const startAt = ptr[key] || 0;
      const picked = Array.from({ length: count }, (_, idx) => pool[(startAt + idx) % pool.length]);
      ptr[key] = startAt + count;

      const subjects = [...new Set(picked.map((u) => u.s))];
      const names = isNight
        ? subjects.join(' · ')
        : picked.map((u) => cleanUnitName(u.n).title).join(' + ');

      const prefixAr =
        kind === 'final_review_night'
          ? `ليلة امتحان ${modCode} (${part === 'T' ? 'نظري' : 'عملي OSPE'})`
          : kind === 'focused_review'
            ? `مراجعة مركّزة · ${modCode}`
            : `مراجعة تدريجية · ${modCode}`;
      const prefixEn =
        kind === 'final_review_night'
          ? `Final Review Night · ${modCode} (${part === 'T' ? 'Theory' : 'OSPE'})`
          : kind === 'focused_review'
            ? `Focused Review · ${modCode}`
            : `Progressive Review · ${modCode}`;

      const stableTaskKey = `y2s1_rev_${dateCompact}_${modCode.toLowerCase()}_${part.toLowerCase()}`;
      entries.push({
        stableTaskKey,
        modCode,
        subject: prefixEn,
        titleEn: capText(`${prefixEn}: ${names}`, 195),
        titleAr: capText(`${prefixAr}: ${names}`, 195),
        taskType: 'review',
        estimatedMinutes: clampMinutes(minutes),
        meta: {
          stableTaskKey,
          modCode,
          subject: prefixAr,
          kind,
          part,
          flags: part === 'T' ? 't' : 'p',
          tagEn: part === 'T' ? 'Theory Review' : 'Practical / OSPE Review',
          tagAr: part === 'T' ? 'مراجعة نظري' : 'مراجعة عملي OSPE',
          isIdentify: false,
          isExam: false,
        },
      });
    };

    if (dayExams.length > 0) {
      for (const ex of dayExams) {
        const modCode: ArishModCode = ex.modCode === 'RESEARCH' ? 'RES' : ex.modCode;
        const isOspe = ex.part === 'P';
        const isResearch = ex.modCode === 'RESEARCH';
        const stableTaskKey = `y2s1_exam_${dateCompact}_${slugifyAscii(ex.id, 18)}`;
        const mins = isResearch ? 60 : isOspe ? 90 : 120;
        entries.push({
          stableTaskKey,
          modCode,
          subject: ex.code,
          titleEn: capText(`${ex.titleEn} (${ex.badgeEn})`, 195),
          titleAr: capText(`${ex.titleAr} (${ex.badgeEn})`, 195),
          taskType: 'exam',
          estimatedMinutes: mins,
          meta: {
            stableTaskKey,
            modCode,
            subject: ex.code,
            kind: 'exam',
            part: isOspe ? 'P' : 'T',
            flags: isOspe ? 'p' : 't',
            tagEn: isResearch ? 'MCQ Exam' : isOspe ? 'OSPE Exam' : 'Theory Exam',
            tagAr: isResearch ? 'امتحان MCQ' : isOspe ? 'امتحان عملي OSPE' : 'امتحان نظري',
            isIdentify: false,
            isExam: true,
          },
        });
      }
    } else {
      const ev = EVE_MAP[k];
      const fc = FOCUS_MAP[k];
      const ded = DED_MAP[k];

      const study: RawUnit[] = [];
      let used = 0;

      if (!ev && !fc && !ded) {
        const canTake = (u: RawUnit) =>
          k >= CVS_START ? u.m === 'CVS' && k <= '2027-02-04' : k <= '2027-01-08' && u.m !== 'CVS';
        while (queue.length > 0 && canTake(queue[0]) && used + queue[0].d <= cap) {
          const unit = queue.shift()!;
          used += unit.d;
          study.push(unit);
        }
      }

      let left = cap - used;

      if (!ev && !fc && !ded && k >= '2026-12-30' && k <= '2027-01-08' && researchSessions < 5 && left >= 30) {
        const mins = Math.min(45, left);
        researchSessions += 1;
        left -= mins;
        const stableTaskKey = `y2s1_rp_${dateCompact}_s${researchSessions}`;
        entries.push({
          stableTaskKey,
          modCode: 'RES',
          subject: 'Research Project 1.2',
          titleEn: capText(`Research Project 1.2 (MCQ Exam Jan 10) — Session ${researchSessions}`, 195),
          titleAr: capText(`مذاكرة Research Project 1.2 (امتحان MCQ يوم 10 يناير) — جلسة ${researchSessions}`, 195),
          taskType: 'lecture',
          estimatedMinutes: clampMinutes(mins),
          meta: {
            stableTaskKey,
            modCode: 'RES',
            subject: 'Research Project 1.2',
            kind: 'research',
            part: 'T',
            flags: 'tq',
            tagEn: 'Research · MCQ',
            tagAr: 'Research · نظري',
            isIdentify: false,
            isExam: false,
          },
        });
      }

      const pastByModPart = (m: ArishModCode, p: ArishPart) =>
        seen.filter((u) => u.m === m && hasPart(u.t, p));

      if (ev) {
        pushReview(
          ev[0],
          ev[1],
          left,
          'final_review_night',
          coreUnits.filter((u) => u.m === ev[0] && hasPart(u.t, ev[1])),
        );
      } else if (ded) {
        const [part, startFrac, endFrac] = ded;
        const pool = coreUnits.filter((u) => u.m === 'CVS' && hasPart(u.t, part));
        const slice = pool.slice(Math.round(startFrac * pool.length), Math.round(endFrac * pool.length));
        const summary = slice.map((u) => `${u.s}: ${cleanUnitName(u.n).title}`).join(' + ');
        const stableTaskKey = `y2s1_ded_${dateCompact}_cvs_${part.toLowerCase()}`;
        entries.push({
          stableTaskKey,
          modCode: 'CVS',
          subject: 'Dedicated Revision · CVS',
          titleEn: capText(`Dedicated Revision · CVS (${part === 'T' ? 'Theory' : 'OSPE'}): ${summary}`, 195),
          titleAr: capText(`مراجعة شاملة · CVS (${part === 'T' ? 'نظري' : 'عملي OSPE'}): ${summary}`, 195),
          taskType: 'review',
          estimatedMinutes: clampMinutes(left),
          meta: {
            stableTaskKey,
            modCode: 'CVS',
            subject: 'Dedicated Revision · CVS',
            kind: 'dedicated_revision',
            part,
            flags: part === 'T' ? 't' : 'p',
            tagEn: part === 'T' ? 'Dedicated Theory' : 'Dedicated OSPE',
            tagAr: part === 'T' ? 'مراجعة شاملة · نظري' : 'مراجعة شاملة · عملي',
            isIdentify: false,
            isExam: false,
          },
        });
      } else if (fc) {
        pushReview(
          fc[0],
          fc[1],
          left,
          'focused_review',
          coreUnits.filter((u) => u.m === fc[0] && hasPart(u.t, fc[1])),
        );
      } else {
        const revMod: ArishModCode | '' =
          k >= CVS_START ? 'CVS' : k <= '2027-01-08' ? 'RES' : '';
        if (revMod) {
          let part: ArishPart = weekday % 2 ? 'T' : 'P';
          if (pastByModPart(revMod, part).length === 0) {
            part = part === 'T' ? 'P' : 'T';
          }
          pushReview(revMod, part, left, 'progressive_review', pastByModPart(revMod, part));
        }
      }

      for (const u of study) {
        const cleaned = cleanUnitName(u.n);
        const tag = resolveUnitTag(u.t);
        const isIdentify =
          /Histology|Pathology|Parasitology/i.test(u.s) && /[pi]/.test(u.t);
        const stableTaskKey = `y2s1_${u.m.toLowerCase()}_${slugifyAscii(u.s, 10)}_${String(u.seqIndex).padStart(3, '0')}`;
        const titleWithSub = `${u.s} — ${cleaned.title}${cleaned.pageNote ? ` (${cleaned.pageNote})` : ''}`;
        entries.push({
          stableTaskKey,
          modCode: u.m,
          subject: u.s,
          titleEn: capText(titleWithSub, 195),
          titleAr: capText(titleWithSub, 195),
          taskType: mapTaskTypeFromFlags(u.t),
          estimatedMinutes: clampMinutes(u.d),
          meta: {
            stableTaskKey,
            modCode: u.m,
            subject: u.s,
            kind: 'first_study',
            part: hasPart(u.t, 'P') && !hasPart(u.t, 'T') ? 'P' : 'T',
            flags: u.t,
            tagEn: tag.en,
            tagAr: tag.ar,
            pageNote: cleaned.pageNote,
            isIdentify,
            isExam: false,
          },
        });
      }

      seen.push(...study);
    }

    if (entries.length === 0) continue;

    // Determine primary module of day (matching HTML: last task's module)
    const primaryModCode = entries[entries.length - 1].modCode;
    const primaryModuleId = MOD_CODE_TO_ID[primaryModCode];

    const ev = EVE_MAP[k];
    const fc = FOCUS_MAP[k];
    const ded = DED_MAP[k];

    const subjectsList = [...new Set(entries.map((e) => e.subject))].slice(0, 3).join(' · ');

    let labelEn = `Day ${dayNumber} · ${primaryModCode} — ${subjectsList}`;
    let labelAr = `اليوم ${dayNumber} · ${primaryModCode} — ${subjectsList}`;

    if (dayExams.length > 0) {
      const exEn = dayExams.map((e) => e.titleEn).join(' + ');
      const exAr = dayExams.map((e) => e.titleAr).join(' + ');
      labelEn = `Day ${dayNumber} · Official Exam — ${exEn}`;
      labelAr = `اليوم ${dayNumber} · يوم امتحان — ${exAr}`;
    } else if (ev) {
      labelEn = `Day ${dayNumber} · Final Review Night (${ev[0]} ${ev[1] === 'T' ? 'Theory' : 'OSPE'})`;
      labelAr = `اليوم ${dayNumber} · ليلة امتحان ${ev[0]} (${ev[1] === 'T' ? 'نظري' : 'عملي OSPE'})`;
    } else if (ded) {
      labelEn = `Day ${dayNumber} · Dedicated Revision — CVS ${ded[0] === 'T' ? 'Theory' : 'OSPE'}`;
      labelAr = `اليوم ${dayNumber} · مراجعة شاملة — CVS (${ded[0] === 'T' ? 'نظري' : 'عملي OSPE'})`;
    } else if (fc) {
      labelEn = `Day ${dayNumber} · Focused Review — ${fc[0]} ${fc[1] === 'T' ? 'Theory' : 'OSPE'}`;
      labelAr = `اليوم ${dayNumber} · مراجعة مركّزة — ${fc[0]} (${fc[1] === 'T' ? 'نظري' : 'عملي OSPE'})`;
    }

    const dayDoc: PlanDay = {
      id: planDayId,
      planId: ARISH_MED_Y2_S1_PLAN_META.id,
      studyDate: k,
      labelEn: capText(labelEn, 115),
      labelAr: capText(labelAr, 115),
      isExamDay: dayExams.length > 0,
      ...(dayExams.length > 0
        ? {
            examTitleEn: capText(dayExams.map((e) => e.titleEn).join(' & '), 135),
            examTitleAr: capText(dayExams.map((e) => e.titleAr).join(' و '), 135),
          }
        : {}),
      moduleId: primaryModuleId,
    };
    daysOut.push(dayDoc);

    entries.forEach((entry, idx) => {
      const taskId = `${planDayId}_t${String(idx + 1).padStart(2, '0')}`;
      tasksOut.push({
        id: taskId,
        planId: ARISH_MED_Y2_S1_PLAN_META.id,
        planDayId,
        moduleId: MOD_CODE_TO_ID[entry.modCode],
        stableTaskKey: entry.stableTaskKey,
        studyDate: k,
        titleEn: entry.titleEn,
        titleAr: entry.titleAr,
        taskType: entry.taskType,
        estimatedMinutes: entry.estimatedMinutes,
        versionIntroduced: 1,
        isArchived: false,
      });
      taskMetaOut[entry.stableTaskKey] = entry.meta;
    });
  }

  return { days: daysOut, tasks: tasksOut, taskMeta: taskMetaOut };
}

const BUILT = buildArishMedY2S1Schedule();

export const ARISH_MED_Y2_S1_DAYS: PlanDay[] = BUILT.days;
export const ARISH_MED_Y2_S1_TASKS: PlanTask[] = BUILT.tasks;
export const ARISH_MED_Y2_S1_TASK_META: Record<string, ArishTaskMeta> = BUILT.taskMeta;
