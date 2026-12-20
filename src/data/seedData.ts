import type {
  Faculty,
  Cohort,
  ModuleItem,
  Product,
  PlanDay,
  PlanTask,
  QuestionItem,
  QuestionExplanation,
  ExamConfig,
} from '../types/domain.ts';
import {
  ARISH_MED_Y2_S1_DAYS,
  ARISH_MED_Y2_S1_MODULES,
  ARISH_MED_Y2_S1_TASKS,
} from './arishMedY2S1Plan.ts';
import {
  GRADE9_AR_BUNDLE,
  GRADE9_LANG_BUNDLE,
} from './grade9Plans.ts';

export interface SeedPlanMeta {
  id: string;
  facultyId: string;
  cohortId: string;
  titleEn: string;
  titleAr: string;
  changelogNote: string;
}

// -----------------------------------------------------------------------------
// Real Published Faculties, Cohorts & Modules ONLY (Zero Fake/Dummy Entries)
// -----------------------------------------------------------------------------

export const SEED_FACULTIES: Faculty[] = [
  {
    id: 'arish_medicine',
    code: 'ARISH_MED',
    universityName: 'Arish University',
    nameEn: 'Faculty of Medicine',
    nameAr: 'كلية الطب البشري',
    isActive: true,
  },
  {
    id: 'prep_stage_eg',
    code: 'PREP_3',
    universityName: 'Egyptian Ministry of Education (General)',
    nameEn: '3rd Preparatory — General',
    nameAr: 'تالتة إعدادي — عام',
    isActive: true,
  },
  {
    id: 'prep_stage_lang',
    code: 'PREP_3_LANG',
    universityName: 'Egyptian Ministry of Education (Languages)',
    nameEn: '3rd Preparatory — Languages',
    nameAr: 'تالتة إعدادي — لغات',
    isActive: true,
  },
];

export const SEED_COHORTS: Cohort[] = [
  {
    id: 'med_y1_s1',
    facultyId: 'arish_medicine',
    yearNumber: 1,
    labelEn: 'Year 1 · Semester 1',
    labelAr: 'الفرقة الأولى · الترم الأول',
    semesterLabelEn: 'Semester 1 — BBS1, BBS2, PEC, IC, Computer & Project',
    semesterLabelAr: 'الترم الأول — BBS1 و BBS2 و PEC و IC والحاسب والمشروع',
    isActive: true,
  },
  {
    id: 'med_y2_s1',
    facultyId: 'arish_medicine',
    yearNumber: 2,
    labelEn: 'Year 2 · Semester 1',
    labelAr: 'الفرقة الثانية · الترم الأول',
    semesterLabelEn: 'Semester 1 — RES, BLL & CVS',
    semesterLabelAr: 'الترم الأول — RES و BLL و CVS',
    isActive: true,
  },
  {
    id: 'prep3_t1',
    facultyId: 'prep_stage_eg',
    yearNumber: 3,
    labelEn: '3rd Prep General · Term 1',
    labelAr: 'تالتة إعدادي عام · الترم الأول',
    semesterLabelEn: 'Term 1 — 25-Day Study & Catch-Up Plan',
    semesterLabelAr: 'الترم الأول — خطة المذاكرة والإنقاذ (25 يومًا)',
    isActive: true,
  },
  {
    id: 'prep3_lang_t1',
    facultyId: 'prep_stage_lang',
    yearNumber: 3,
    labelEn: '3rd Prep Languages · Term 1',
    labelAr: 'تالتة إعدادي لغات · الترم الأول',
    semesterLabelEn: 'Term 1 — 25-Day Study & Catch-Up Plan (Languages)',
    semesterLabelAr: 'الترم الأول — خطة المذاكرة والإنقاذ لغات (25 يومًا)',
    isActive: true,
  },
];

export const SEED_MODULES: ModuleItem[] = [
  ...ARISH_MED_Y2_S1_MODULES,
  ...GRADE9_AR_BUNDLE.modules,
  ...GRADE9_LANG_BUNDLE.modules,
];

// -----------------------------------------------------------------------------
// Real Packages: Arish Medicine Y2 S1 (Full Finals Bundle 150 EGP, Single Modules
// RES & BLL 50 EGP each, Study Plan 50 EGP) + Grade 9 Study Plans (50 EGP each)
// -----------------------------------------------------------------------------

export const SEED_PRODUCTS: Product[] = [
  {
    id: 'prod_bundle_y2_s1_finals',
    code: 'academic_bundle',
    planId: 'plan_y2_s1',
    moduleIds: ['mod_res', 'mod_bll', 'mod_cvs'],
    nameEn: 'Arish Med Y2 Finals Bundle (All 3 Modules + Plan)',
    nameAr: 'باقة الفاينلز الشاملة — كل الموديولات + الخطة (طب العريش)',
    descriptionEn:
      'All-inclusive Term 1 Finals bundle: 1,904 live questions across RES (975 Q incl. 13 OSPE & 2025/2026 solved exam) + BLL (662 Q incl. 115 MEQ) + CVS (267 Q incl. 80-Q exam & 5 OSPE) plus the Arish Medicine Y2 S1 Study Plan.',
    descriptionAr:
      'الباقة الشاملة لطلاب الفرقة الثانية طب العريش: تشمل بنوك أسئلة الترم الأول الثلاثة (1,904 سؤال متاح فورًا: RES بـ 975 شامل 13 شريحة OSPE وامتحان 2025/2026 + BLL بـ 662 شامل 115 مقالي + CVS بـ 267 شامل امتحان الـ 80 سؤال و5 شرائح OSPE) مع خطة الامتياز ولم المتراكم كاملة.',
    priceEgp: 150,
    compareAtEgp: 200,
    durationDays: 180,
    grantsPlanner: true,
    grantsQBank: true,
    isActive: true,
  },
  {
    id: 'prod_qbank_res',
    code: 'question_bank',
    moduleIds: ['mod_res'],
    nameEn: 'Respiratory Module QBank (RES) — 975 Questions',
    nameAr: 'بنك أسئلة موديول الجهاز التنفسي (RES)',
    descriptionEn:
      '975 Arish Medicine Y2 Respiratory questions (906 MCQ incl. 2025/2026 solved exam & 13 OSPE slides + 69 MEQ) with Arabic explanations, High-Yield filter, Active Recall & Spaced Repetition.',
    descriptionAr:
      '975 سؤالًا لطب العريش الفرقة الثانية (906 MCQ منها امتحان 2025/2026 المحلول و13 شريحة OSPE مصوّرة + 69 مقالي MEQ) بالشرح العربي والتكرار المتباعد.',
    priceEgp: 50,
    durationDays: 180,
    grantsPlanner: false,
    grantsQBank: true,
    isActive: true,
  },
  {
    id: 'prod_qbank_bll',
    code: 'question_bank',
    moduleIds: ['mod_bll'],
    nameEn: 'Blood & Lymph Module QBank (BLL) — 662 Questions',
    nameAr: 'بنك أسئلة موديول الدم واللمف (BLL)',
    descriptionEn:
      '662 Arish Medicine Y2 Blood & Lymph questions (547 MCQ + 115 MEQ incl. Pharma cases, Parasitology, Micro & 2025 model answers) with Arabic explanations & Spaced Repetition.',
    descriptionAr:
      '662 سؤالًا لطب العريش الفرقة الثانية (547 MCQ + 115 مقالي MEQ تشمل حالات فارما وطفيليات وميكرو وإجابات 2025) بالشرح العربي والتكرار المتباعد.',
    priceEgp: 50,
    durationDays: 180,
    grantsPlanner: false,
    grantsQBank: true,
    isActive: true,
  },
  {
    id: 'prod_qbank_cvs',
    code: 'question_bank',
    moduleIds: ['mod_cvs'],
    nameEn: 'Cardiovascular Module QBank (CVS) — 267 Questions',
    nameAr: 'بنك أسئلة موديول القلب والأوعية (CVS)',
    descriptionEn:
      '267 Arish Medicine Y2 Cardiovascular questions (172 MCQ incl. 80-Q solved exam & 5 OSPE image cases + 95 MEQ) with Arabic explanations, Laplace Exam Odds, High-Yield filter, Active Recall, and Spaced Repetition.',
    descriptionAr:
      '267 سؤالًا لطب العريش الفرقة الثانية (172 اختيار من متعدد منها امتحان الـ 80 سؤالًا المحلول MCQ وصح/خطأ و5 شرائح OSPE مصوّرة + 95 مقالي MEQ) بالشرح العربي، وترتيب لابلاس للامتحانات، والاسترجاع النشط، والتكرار المتباعد.',
    priceEgp: 50,
    durationDays: 180,
    grantsPlanner: false,
    grantsQBank: true,
    isActive: true,
  },
  // ── Arish Medicine Year 1 Term 1 (4 Modules + 2 Subjects — 1,571 Q) ────────
  {
    id: 'prod_bundle_y1_s1_all',
    code: 'question_bank',
    moduleIds: [
      'mod_y1_bbs1',
      'mod_y1_bbs2',
      'mod_y1_pec',
      'mod_y1_ic',
      'mod_y1_computer',
      'mod_y1_project',
    ],
    nameEn: 'Arish Med Y1 Term 1 Complete QBank (4 Modules + 2 Subjects)',
    nameAr: 'باقة سنة أولى طب العريش الشاملة (4 موديولات + مادتين)',
    descriptionEn:
      'Complete Year 1 Term 1 bank: 1,571 questions across BBS1 (662 Q), BBS2 (366 Q), PEC (354 Q), IC (159 Q), Computer (15 Q) & Project (15 Q) including 80 OSPE/OSBE slides.',
    descriptionAr:
      'الباقة الشاملة للفرقة الأولى طب العريش (ترم أول): 1,571 سؤالًا عبر 4 موديولات (BBS1 و BBS2 و PEC و IC) ومادتين (Computer و Project) شاملة 80 شريحة OSPE/OSBE مصوّرة.',
    priceEgp: 150,
    compareAtEgp: 240,
    durationDays: 180,
    grantsPlanner: false,
    grantsQBank: true,
    isActive: true,
  },
  {
    id: 'prod_qbank_y1_bbs1',
    code: 'question_bank',
    moduleIds: ['mod_y1_bbs1'],
    nameEn: 'BBS 1 Module QBank (Y1) — 662 Questions',
    nameAr: 'بنك أسئلة موديول BBS 1 (سنة أولى)',
    descriptionEn:
      '662 Arish Medicine Y1 BBS 1 questions (657 MCQ + 5 MEQ) with 26 OSPE/OSBE slides, High-Yield filter, Active Recall & Spaced Repetition.',
    descriptionAr:
      '662 سؤالًا لطب العريش الفرقة الأولى (657 MCQ + 5 مقالي MEQ) مع 26 شريحة OSPE/OSBE مصوّرة والتكرار المتباعد والاسترجاع النشط.',
    priceEgp: 50,
    durationDays: 180,
    grantsPlanner: false,
    grantsQBank: true,
    isActive: true,
  },
  {
    id: 'prod_qbank_y1_bbs2',
    code: 'question_bank',
    moduleIds: ['mod_y1_bbs2'],
    nameEn: 'BBS 2 Module QBank (Y1) — 366 Questions',
    nameAr: 'بنك أسئلة موديول BBS 2 (سنة أولى)',
    descriptionEn:
      '366 Arish Medicine Y1 BBS 2 questions (361 MCQ + 5 MEQ) with 42 OSPE slides (incl. POD), Active Recall & Spaced Repetition.',
    descriptionAr:
      '366 سؤالًا لطب العريش الفرقة الأولى (361 MCQ + 5 مقالي MEQ) مع 42 شريحة OSPE مصوّرة (شاملة POD) والتكرار المتباعد والاسترجاع النشط.',
    priceEgp: 50,
    durationDays: 180,
    grantsPlanner: false,
    grantsQBank: true,
    isActive: true,
  },
  {
    id: 'prod_qbank_y1_pec',
    code: 'question_bank',
    moduleIds: ['mod_y1_pec'],
    nameEn: 'PEC Module QBank (Y1) — 354 Questions',
    nameAr: 'بنك أسئلة موديول PEC (سنة أولى)',
    descriptionEn:
      '354 Arish Medicine Y1 PEC questions (350 MCQ + 4 MEQ) with 12 OSPE/OSBE visual slides, Active Recall & Spaced Repetition.',
    descriptionAr:
      '354 سؤالًا لطب العريش الفرقة الأولى (350 MCQ + 4 مقالي MEQ) مع 12 شريحة OSPE/OSBE مصوّرة والتكرار المتباعد والاسترجاع النشط.',
    priceEgp: 50,
    durationDays: 180,
    grantsPlanner: false,
    grantsQBank: true,
    isActive: true,
  },
  {
    id: 'prod_qbank_y1_ic',
    code: 'question_bank',
    moduleIds: ['mod_y1_ic'],
    nameEn: 'IC Module QBank (Y1) — 159 Questions',
    nameAr: 'بنك أسئلة موديول IC (سنة أولى)',
    descriptionEn:
      '159 Arish Medicine Y1 IC MCQs covering IC, Medical Terminology, PBL past exam questions, Ethics & Elective EBM with Arabic rationales.',
    descriptionAr:
      '159 سؤال MCQ لطب العريش الفرقة الأولى تشمل IC والمصطلحات الطبية و PBL والأخلاقيات و Elective EBM بالشرح العربي.',
    priceEgp: 50,
    durationDays: 180,
    grantsPlanner: false,
    grantsQBank: true,
    isActive: true,
  },
  {
    id: 'prod_qbank_y1_computer',
    code: 'question_bank',
    moduleIds: ['mod_y1_computer'],
    nameEn: 'Computer Subject QBank (Y1) — 15 Questions',
    nameAr: 'بنك أسئلة مادة الحاسب الآلي (Computer)',
    descriptionEn: '15 Arish Medicine Y1 Term 1 Computer subject exam MCQs for rapid pre-exam review.',
    descriptionAr: '15 سؤال MCQ لمادة الحاسب الآلي للفرقة الأولى طب العريش (الترم الأول).',
    priceEgp: 20,
    durationDays: 180,
    grantsPlanner: false,
    grantsQBank: true,
    isActive: true,
  },
  {
    id: 'prod_qbank_y1_project',
    code: 'question_bank',
    moduleIds: ['mod_y1_project'],
    nameEn: 'Project Subject QBank (Y1) — 15 Questions',
    nameAr: 'بنك أسئلة مادة المشروع (Project)',
    descriptionEn: '15 Arish Medicine Y1 Term 1 Project & Epidemiology exam MCQs for rapid review.',
    descriptionAr: '15 سؤال MCQ لمادة المشروع والوبائيات للفرقة الأولى طب العريش (الترم الأول).',
    priceEgp: 20,
    durationDays: 180,
    grantsPlanner: false,
    grantsQBank: true,
    isActive: true,
  },
  {
    id: 'prod_plan_y2_s1',
    code: 'academic_planner',
    planId: 'plan_y2_s1',
    nameEn: 'Arish Medicine · Year 2 Term 1 Study Plan',
    nameAr: 'خطة الامتياز — طب العريش (الفرقة الثانية · ترم أول)',
    descriptionEn:
      'Complete 52-day study plan covering RES, BLL, CVS, and Research 1.2 with 172 daily tasks and persistent progress tracking.',
    descriptionAr:
      'خطة مذاكرة متكاملة لمدة 52 يومًا تغطي موديولات RES و BLL و CVS ومشروع البحث 1.2 بإجمالي 172 مهمة يومية مع حفظ تلقائي لإنجازك.',
    priceEgp: 50,
    durationDays: 180,
    grantsPlanner: true,
    grantsQBank: false,
    isActive: true,
  },
  {
    id: 'prod_plan_prep3_t1',
    code: 'academic_planner',
    planId: 'plan_prep3_t1',
    nameEn: '3rd Prep General · Term 1 Study Plan',
    nameAr: 'خطة المذاكرة والإنقاذ — تالتة إعدادي عام (ترم أول)',
    descriptionEn:
      'Complete 25-day study and catch-up plan for 3rd Preparatory (General) with 140 structured daily tasks across all Term 1 subjects.',
    descriptionAr:
      'خطة مذاكرة وإنقاذ متكاملة لمدة 25 يومًا للصف الثالث الإعدادي (عام) بإجمالي 140 مهمة يومية منظمة لجميع مواد الترم الأول.',
    priceEgp: 50,
    durationDays: 180,
    grantsPlanner: true,
    grantsQBank: false,
    isActive: true,
  },
  {
    id: 'prod_plan_prep3_lang_t1',
    code: 'academic_planner',
    planId: 'plan_prep3_lang_t1',
    nameEn: '3rd Prep Languages · Term 1 Study Plan',
    nameAr: 'خطة المذاكرة والإنقاذ — تالتة إعدادي لغات (ترم أول)',
    descriptionEn:
      'Complete 25-day study and catch-up plan for 3rd Preparatory (Languages) with 140 daily tasks covering Math, Science, English, Arabic, and more.',
    descriptionAr:
      'خطة مذاكرة وإنقاذ متكاملة لمدة 25 يومًا للصف الثالث الإعدادي (لغات) بإجمالي 140 مهمة يومية شاملة Math و Science و English وباقي المواد.',
    priceEgp: 50,
    durationDays: 180,
    grantsPlanner: true,
    grantsQBank: false,
    isActive: true,
  },
];

// Legacy generic products deactivated in Firestore (products rules forbid hard delete)
export const LEGACY_DEACTIVATED_PRODUCTS: Product[] = [
  {
    id: 'prod_planner',
    code: 'academic_planner',
    nameEn: 'Legacy Planner Package',
    nameAr: 'باقة خطط سابقة (موقوفة)',
    descriptionEn: 'Retired generic package replaced by dedicated per-plan packages.',
    descriptionAr: 'باقة عامة قديمة تم استبدالها بباقة مستقلة لكل خطة.',
    priceEgp: 50,
    durationDays: 180,
    grantsPlanner: true,
    grantsQBank: false,
    isActive: false,
  },
  {
    id: 'prod_qbank',
    code: 'question_bank',
    nameEn: 'Question Bank (Retired Placeholder)',
    nameAr: 'بنك الأسئلة (غير مفعّل حاليًا)',
    descriptionEn: 'Not currently offered until real question banks are published.',
    descriptionAr: 'غير متاح حاليًا لحين إضافة بنوك الأسئلة الفعلية.',
    priceEgp: 0,
    durationDays: 180,
    grantsPlanner: false,
    grantsQBank: true,
    isActive: false,
  },
  {
    id: 'prod_qbank_y2_s1_all',
    code: 'question_bank',
    moduleIds: ['mod_res', 'mod_bll', 'mod_cvs'],
    nameEn: 'Retired 3-Module QBank Package',
    nameAr: 'باقة الـ 3 موديولات السابقة (موقوفة)',
    descriptionEn: 'Retired package replaced by individual 50 EGP modules and the 150 EGP Full Finals Bundle.',
    descriptionAr: 'تم استبدالها بباقة الموديول المنفرد (50 ج.م) والباقة الشاملة (150 ج.م).',
    priceEgp: 120,
    durationDays: 180,
    grantsPlanner: false,
    grantsQBank: true,
    isActive: false,
  },
  {
    id: 'prod_bundle',
    code: 'academic_bundle',
    nameEn: 'Bundle (Retired Placeholder)',
    nameAr: 'الباقة الشاملة (غير مفعّلة حاليًا)',
    descriptionEn: 'Retired placeholder package.',
    descriptionAr: 'باقة سابقة غير مفعّلة حاليًا.',
    priceEgp: 0,
    durationDays: 180,
    grantsPlanner: true,
    grantsQBank: true,
    isActive: false,
  },
];

export const SEED_PLAN_DAYS: PlanDay[] = ARISH_MED_Y2_S1_DAYS;
export const SEED_PLAN_TASKS: PlanTask[] = ARISH_MED_Y2_S1_TASKS;

// Real Grade 9 Plans (exported under existing names so all imports remain clean)
export const EXTRA_STUDY_PLANS: SeedPlanMeta[] = [
  {
    id: GRADE9_AR_BUNDLE.meta.id,
    facultyId: GRADE9_AR_BUNDLE.meta.facultyId,
    cohortId: GRADE9_AR_BUNDLE.meta.cohortId,
    titleEn: GRADE9_AR_BUNDLE.meta.titleEn,
    titleAr: GRADE9_AR_BUNDLE.meta.titleAr,
    changelogNote: GRADE9_AR_BUNDLE.meta.changelogNote,
  },
  {
    id: GRADE9_LANG_BUNDLE.meta.id,
    facultyId: GRADE9_LANG_BUNDLE.meta.facultyId,
    cohortId: GRADE9_LANG_BUNDLE.meta.cohortId,
    titleEn: GRADE9_LANG_BUNDLE.meta.titleEn,
    titleAr: GRADE9_LANG_BUNDLE.meta.titleAr,
    changelogNote: GRADE9_LANG_BUNDLE.meta.changelogNote,
  },
];

export const EXTRA_PLAN_DAYS: PlanDay[] = [
  ...GRADE9_AR_BUNDLE.days,
  ...GRADE9_LANG_BUNDLE.days,
];

export const EXTRA_PLAN_TASKS: PlanTask[] = [
  ...GRADE9_AR_BUNDLE.tasks,
  ...GRADE9_LANG_BUNDLE.tasks,
];

// No fake/dummy questions or exams
export const SEED_QUESTIONS: Array<{ q: QuestionItem; exp: QuestionExplanation }> = [];
export const SEED_EXAMS: ExamConfig[] = [];

// -----------------------------------------------------------------------------
// Explicit IDs of Legacy Fake/Dummy Seed Documents to Purge from Live Firestore
// -----------------------------------------------------------------------------

export const FAKE_LEGACY_PLAN_IDS: string[] = [
  'plan_prep3_t2',
  'plan_prep3_lang_t2',
  'plan_sec3_final',
  'plan_sec3_lang_final',
];

export const FAKE_LEGACY_FACULTY_IDS: string[] = [
  'sec_stage_eg',
  'sec_stage_lang',
  'arish_dentistry',
  'arish_pharmacy',
  'arish_engineering',
  'arish_science',
  'arish_computer_ai',
  'arish_education',
  'arish_agriculture',
  'arish_arts',
  'arish_commerce',
  'nsu_medicine',
  'nsu_dentistry',
  'nsu_pharmacy',
  'nsu_engineering',
  'nsu_cs',
  'nsu_nursing',
  'nsu_physical_therapy',
  'nsu_business',
];

export const FAKE_LEGACY_COHORT_IDS: string[] = [
  'med_y3_s1',
  'prep3_t2',
  'prep3_lang_t2',
  'sec3_final',
  'sec3_lang_final',
];

export const FAKE_LEGACY_MODULE_IDS: string[] = [
  'mod_renal',
  'mod_pharm',
  'p3t2_arb',
  'p3t2_mth',
  'p3t2_eng',
  'p3t2_sci',
  'p3t2_soc',
  'sec_arb',
  'sec_phy',
  'sec_chm',
  'sec_bio',
  'sec_eng',
  'p3lt2_mth',
  'p3lt2_sci',
  'p3lt2_eng',
  'p3lt2_arb',
  'p3lt2_soc',
  'secl_phy',
  'secl_chm',
  'secl_bio',
  'secl_eng',
  'secl_arb',
];

export const FAKE_LEGACY_QUESTION_IDS: string[] = [
  'q_cvs_01',
  'q_cvs_02',
  'q_cvs_03',
  'q_resp_01',
  'q_resp_02',
  'q_renal_01',
  'q_renal_02',
  'q_pharm_01',
  'q_pharm_02',
  'q_pharm_03',
];

export const FAKE_LEGACY_EXAM_IDS: string[] = [
  'exam_cvs_timed',
  'exam_resp_mock',
  'exam_y2_mixed',
];
