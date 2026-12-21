import type {
  OfficialQBankModuleMeta,
  RichQBankQuestion,
  SrsCardState,
} from '../types/domain.ts';

export const OFFICIAL_QBANK_MODULES: OfficialQBankModuleMeta[] = [
  // ── Year 2 Term 1 (3 Modules — 1,635 Q) ────────────────────────────────────
  {
    id: 'mod_res',
    code: 'RES',
    year: 2,
    kind: 'module',
    nameAr: 'موديول الجهاز التنفسي (RES)',
    nameEn: 'Respiratory Module (RES)',
    shortDescAr:
      'بنك أسئلة شامل للفرقة الثانية طب العريش — أناتومي، باثولوجي، بيوكيمستري، ميكروبيولوجي، هستولوجي، طفيليات، أجنة، فسيولوجيا، فارماكولوجي، امتحان 2025/2026 المحلول (Template A)، مقالي MEQ، و13 شريحة OSPE مصوّرة بالشرح العربي.',
    shortDescEn:
      'Complete Arish Medicine Y2 Respiratory bank — Anatomy, Pathology, Biochem, Micro, Histology, Parasitology, Embryology, Physiology, Pharma, 2025/2026 Solved Exam (Template A), MEQ & 13 OSPE slides.',
    accentColor: '#0b2545',
    isAvailable: true,
    dataUrl: '/data/qbank_res.json',
    standaloneProductId: 'prod_qbank_res',
    defaultPriceEgp: 50,
    totalCount: 975,
    mcqCount: 906,
    meqCount: 69,
    ospeCount: 13,
    previewSections: [
      'أناتومي',
      'امتحان 2025/2026',
      'ميكروبيولوجي',
      'بيوكيمستري',
      'باثولوجي',
      'هستولوجي',
      'OSPE مصوّر (13)',
      'أسئلة مقالية (MEQ)',
    ],
  },
  {
    id: 'mod_bll',
    code: 'BLL',
    year: 2,
    kind: 'module',
    nameAr: 'موديول الدم واللمف (BLL)',
    nameEn: 'Blood & Lymph Module (BLL)',
    shortDescAr:
      'بنك أسئلة شامل للفرقة الثانية طب العريش — جينات، فارماكولوجي، فسيولوجيا، بيوكيمستري، الهيموجلوبين، طفيليات، ميكروبيولوجي، حالات فارما، و115 سؤال مقالي MEQ بالشرح العربي.',
    shortDescEn:
      'Complete Arish Medicine Y2 Blood & Lymph bank — Genetics, Pharma cases, Physiology, Biochem, Hemoglobin, Parasitology, Micro & 115 MEQ model answers.',
    accentColor: '#991b1b',
    isAvailable: true,
    dataUrl: '/data/qbank_bll.json',
    standaloneProductId: 'prod_qbank_bll',
    defaultPriceEgp: 50,
    totalCount: 662,
    mcqCount: 547,
    meqCount: 115,
    previewSections: [
      'جينات',
      'فارماكولوجي وحالات',
      'فسيولوجيا',
      'بيوكيمستري عملي',
      'الهيموجلوبين',
      'طفيليات وميكرو',
      'أسئلة مقالية (MEQ)',
    ],
  },
  {
    id: 'mod_cvs',
    code: 'CVS',
    year: 2,
    kind: 'module',
    nameAr: 'موديول القلب والأوعية (CVS)',
    nameEn: 'Cardiovascular Module (CVS)',
    shortDescAr:
      'بنك أسئلة شامل للفرقة الثانية طب العريش — أناتومي، باثولوجي، فسيولوجيا، فارماكولوجي، ميكروبيولوجي، بيوكيمستري، امتحان CVS شامل (80 سؤال MCQ وصح/خطأ محلولين)، مقالي MEQ، و5 شرائح OSPE مصوّرة بالشرح العربي.',
    shortDescEn:
      'Complete Arish Medicine Y2 Cardiovascular bank — Anatomy, Pathology, Physiology, Pharmacology, Micro, Biochem, 80-Q Solved Exam (MCQ & T/F), MEQ & 5 OSPE slides with Arabic rationales.',
    accentColor: '#b45309',
    isAvailable: true,
    dataUrl: '/data/qbank_cvs.json',
    standaloneProductId: 'prod_qbank_cvs',
    defaultPriceEgp: 50,
    totalCount: 267,
    mcqCount: 172,
    meqCount: 95,
    ospeCount: 5,
    previewSections: [
      'امتحان CVS (80 سؤال)',
      'أناتومي',
      'فسيولوجيا',
      'فارماكولوجي',
      'باثولوجي',
      'أسئلة مقالية (MEQ)',
      'OSPE مصوّر',
    ],
  },

  // ── Year 1 Term 1 (4 Modules + 2 Subjects — 1,571 Q) ───────────────────────
  {
    id: 'mod_y1_bbs1',
    code: 'BBS1',
    year: 1,
    kind: 'module',
    nameAr: 'موديول BBS 1 (الأساسيات 1)',
    nameEn: 'BBS 1 Module (PBS1)',
    shortDescAr:
      'بنك أسئلة شامل للفرقة الأولى طب العريش — أسئلة PBS1، شرائح OSPE و OSBE مصوّرة (26 شريحة)، وأسئلة مقالي MEQ (دور ثاني) مع الشرح والتصنيف.',
    shortDescEn:
      'Complete Arish Medicine Y1 BBS 1 bank — PBS1 MCQs, OSPE & OSBE visual slides (26 images), and resit MEQ questions.',
    accentColor: '#0f4c5c',
    isAvailable: true,
    dataUrl: '/data/qbank_y1_bbs1.json',
    standaloneProductId: 'prod_qbank_y1_bbs1',
    defaultPriceEgp: 50,
    totalCount: 662,
    mcqCount: 657,
    meqCount: 5,
    ospeCount: 36,
    previewSections: ['PBS1', 'OSPE — PBS1', 'OSBE — PBS1', 'MEQ — PBS1 resit'],
  },
  {
    id: 'mod_y1_bbs2',
    code: 'BBS2',
    year: 1,
    kind: 'module',
    nameAr: 'موديول BBS 2 (الأساسيات 2)',
    nameEn: 'BBS 2 Module (PBS2)',
    shortDescAr:
      'بنك أسئلة شامل للفرقة الأولى طب العريش — أسئلة PBS2، شرائح OSPE مصوّرة (42 شريحة شاملة POD)، وأسئلة مقالي MEQ (دور ثاني).',
    shortDescEn:
      'Complete Arish Medicine Y1 BBS 2 bank — PBS2 MCQs, 42 visual OSPE slides (incl. POD), and resit MEQ questions.',
    accentColor: '#1d4ed8',
    isAvailable: true,
    dataUrl: '/data/qbank_y1_bbs2.json',
    standaloneProductId: 'prod_qbank_y1_bbs2',
    defaultPriceEgp: 50,
    totalCount: 366,
    mcqCount: 361,
    meqCount: 5,
    ospeCount: 55,
    previewSections: ['PBS2', 'OSPE — PBS2', 'OSPE — PBS2 (POD)', 'MEQ — PBS2 resit'],
  },
  {
    id: 'mod_y1_pec',
    code: 'PEC',
    year: 1,
    kind: 'module',
    nameAr: 'موديول PEC',
    nameEn: 'PEC Module',
    shortDescAr:
      'بنك أسئلة شامل للفرقة الأولى طب العريش — أسئلة PEC، شرائح OSPE و OSBE مصوّرة (12 شريحة)، وأسئلة مقالي MEQ (دور ثاني).',
    shortDescEn:
      'Complete Arish Medicine Y1 PEC bank — PEC MCQs, OSPE & OSBE visual slides (12 images), and resit MEQ questions.',
    accentColor: '#7c2d12',
    isAvailable: true,
    dataUrl: '/data/qbank_y1_pec.json',
    standaloneProductId: 'prod_qbank_y1_pec',
    defaultPriceEgp: 50,
    totalCount: 354,
    mcqCount: 350,
    meqCount: 4,
    ospeCount: 15,
    previewSections: ['PEC', 'OSPE — PEC', 'OSBE — PEC', 'MEQ — PEC resit'],
  },
  {
    id: 'mod_y1_ic',
    code: 'IC',
    year: 1,
    kind: 'module',
    nameAr: 'موديول IC (التكامل والمصطلحات)',
    nameEn: 'IC Module',
    shortDescAr:
      'بنك أسئلة شامل للفرقة الأولى طب العريش — IC، مراجعة المصطلحات الطبية (Medical Terminology)، أسئلة PBL، الأخلاقيات (Ethics)، و Elective EBM بالشرح العربي.',
    shortDescEn:
      'Complete Arish Medicine Y1 IC bank — IC, Medical Terminology, PBL past exam questions, Ethics & Elective EBM.',
    accentColor: '#4338ca',
    isAvailable: true,
    dataUrl: '/data/qbank_y1_ic.json',
    standaloneProductId: 'prod_qbank_y1_ic',
    defaultPriceEgp: 50,
    totalCount: 159,
    mcqCount: 159,
    meqCount: 0,
    previewSections: [
      'IC',
      'Medical Terminology',
      'PBL (Last Year Exam)',
      'Elective EBM',
      'Ethics',
    ],
  },
  {
    id: 'mod_y1_computer',
    code: 'COMP',
    year: 1,
    kind: 'subject',
    nameAr: 'مادة الحاسب الآلي (Computer)',
    nameEn: 'Computer Subject',
    shortDescAr: 'أسئلة مادة الحاسب الآلي للفرقة الأولى طب العريش (الترم الأول) للمراجعة السريعة قبل الامتحان.',
    shortDescEn: 'Arish Medicine Y1 Term 1 Computer subject MCQs for quick pre-exam revision.',
    accentColor: '#334155',
    isAvailable: true,
    dataUrl: '/data/qbank_y1_computer.json',
    standaloneProductId: 'prod_qbank_y1_computer',
    defaultPriceEgp: 20,
    totalCount: 15,
    mcqCount: 15,
    meqCount: 0,
    previewSections: ['Computer'],
  },
  {
    id: 'mod_y1_project',
    code: 'PROJ',
    year: 1,
    kind: 'subject',
    nameAr: 'مادة المشروع / البحث (Project)',
    nameEn: 'Project Subject',
    shortDescAr: 'أسئلة مادة المشروع البحثي والوبائيات للفرقة الأولى طب العريش (الترم الأول).',
    shortDescEn: 'Arish Medicine Y1 Term 1 Project & Epidemiology exam MCQs.',
    accentColor: '#047857',
    isAvailable: true,
    dataUrl: '/data/qbank_y1_project.json',
    standaloneProductId: 'prod_qbank_y1_project',
    defaultPriceEgp: 20,
    totalCount: 15,
    mcqCount: 15,
    meqCount: 0,
    previewSections: ['Project'],
  },
];

export const Y2_QBANK_MODULE_IDS = OFFICIAL_QBANK_MODULES.filter((m) => m.year === 2).map(
  (m) => m.id,
);
export const Y1_QBANK_MODULE_IDS = OFFICIAL_QBANK_MODULES.filter((m) => m.year === 1).map(
  (m) => m.id,
);
export const OFFICIAL_QBANK_MODULE_IDS = OFFICIAL_QBANK_MODULES.map((m) => m.id);

export function getOfficialModuleMeta(modId: string): OfficialQBankModuleMeta | undefined {
  return OFFICIAL_QBANK_MODULES.find((m) => m.id === modId);
}

// -----------------------------------------------------------------------------
// High-Yield Importance Scoring (Preserved from Arish Med Quiz Files)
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
    // Tier 3 (High — 4/4 papers = 83% Laplace + core MEQ/OSPE staples)
    [
      3,
      /\btb\b|tubercul|mycobacter|acid[- ]fast|lowenstein|ziehl|mantoux|\bppd\b|rifamp|isoniazid|ethambutol|pyrazinamide|hrze|white death|\bbcg\b|anti-tb|caseous|granulom|pneumonia|pneumococc|streptococc|staphylococc|klebsiella|mycoplasma|legionella|haemophil|pertussis|whooping|influenza|orthomyxo|antigenic shift|covid|corona|rsv|bronchiolit|adenovir|macconkey|currant[- ]jelly|hemolysis|asthma|copd|emphysema|chronic bronch|reid index|bronchiectas|centriacinar|panacinar|salbutamol|formoterol|zafirlukast|zileuton|methylxanthine|theophylline|montelukast|flow-volume|strongyloid|rhabditiform|filariform|ascaris|ascariasis|geohelminth|hydatid|echinococc|dust mite|arachnid|clara|club cell|pneumocyte|goblet|pseudostratified|respiratory epithelium|blood[- ]air barrier|right main bronchus|peanut|aspirat|recurrent laryngeal|vocal cord paralysis|hoarseness/i,
    ],
    // Tier 2 (Medium — 2–3/4 papers = 50–67% Laplace)
    [
      2,
      /inspir|expir|intrapleural|alveolar pressure|compliance|elasticity|surface tension|surfactant|hysteresis|conducting zone|respiratory zone|passive diffusion|\bpo2\b|\bpco2\b|hco3|oxygen|hypoxi|chemorecept|medulla|hering|breuer|spirom|vital capacity|residual volume|tidal volume|dead space|breath hold|\babg\b|acidosis|alkalosis|\bph\b|bicarbonate|metabolic|hyperventilat|pleura|hilum|lingula|fissure|mediastin|diaphragm|thoracic wall|intercostal|sternocostal|subcostal|\bribs?\b|sternum|thoracic duct|azygos|phrenic|hamartoma|mesothelioma|asbestos|squamous cell|carcinoma|oat cell|hypercalcem|pthrp|paraneoplastic|pneumonitis|sinusitis|laryn|rima glott|cricoarytenoid|trachea|carina|bronchus|bronchi\b/i,
    ],
  ],
  mod_cvs: [
    // Tier 3 (High — 4-5/5 papers = 71-86% Laplace + OSPE/MEQ core)
    [
      3,
      /coronary|ventricle|atrium|esophagus|ligamentum arteriosum|aorta|pericard|sternocostal|diaphragmatic|sulcus|groove|chordae|papillary|septum|cardiac vein|sa node|ejection fraction|isovolumetric|action potential|sodium permeability|prepotential|dicrotic notch|conduction velocity|angiotensin|renin|cardiac reserve|autoregulation|rheumatic|endocarditis|viridans|coxsackie|myocarditis|group a strep|asot|mitral stenosis|atherosclerosis|arteriolosclerosis|onion skin|myocardial infarction|ischemic heart|\bangina\b|aneurysm|arrhythmias/i,
    ],
    // Tier 2 (Medium — 2-3/5 papers = 43-57% Laplace)
    [
      2,
      /diuretic|acetazolamide|furosemide|bumetanide|ethacrynic|hydrochlorothiazide|spironolactone|mannitol|acei|ace inhibitor|lisinopril|enalapril|minoxidil|hydralazine|nitroprusside|amlodipine|verapamil|diltiazem|isosorbide|nitroglycerin|ranolazine|ivabradine|digoxin|milrinone|warfarin|enoxaparin|heparin|statin|rosuvastatin|fibrate|alteplase|clopidogrel|sildenafil|lipoprotein|chylomicron|\bhdl\b|\bldl\b|cholesterol|tangier|apo b|citrate|acetyl[- ]?coa|palmitate|desaturase|fatty acid|nadph|g6pd|purkinje|elastic arter|sinusoid|tetralogy|fallot|eisenmenger|heart failure|cardiomyopathy|sglt2|axillary|brachial|palmar arch|cephalic|basilic|femoral|popliteal|trochanteric|tibial pulse|saphenous|dash diet|j-curve|uspstf|obesity/i,
    ],
  ],
  mod_y1_bbs1: [
    [3, /ospe|osbe|resit|enzyme|glycolysis|atp|mitochondr|membrane|transport|amino acid|lipid|carbohydrat/i],
    [2, /cell|tissue|ph|buffer|molar|vitamin|protein|dna|rna/i],
  ],
  mod_y1_bbs2: [
    [3, /ospe|pod|resit|identify|structure|brain|cerebell|pons|nerve|muscle|bone|joint/i],
    [2, /amino acid|protein|urea|metabolism|nucleotide|dna|enzyme/i],
  ],
  mod_y1_pec: [
    [3, /ospe|osbe|resit|identify|embryo|somite|yolk sac|villi|placenta|histolog|epitheli/i],
    [2, /ribosom|nissl|cell|mitosis|meiosis|gamete|cleavage|gastrula/i],
  ],
  mod_y1_ic: [
    [3, /prefix|suffix|root|terminolog|ethic|consent|confidential|ebm|pbl/i],
    [2, /study|bias|evidence|communication|patient/i],
  ],
  mod_y1_computer: [[2, /./]],
  mod_y1_project: [[3, /epidemiolog|incidence|prevalence|study|design|bias/i]],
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
// Laplace's Rule of Succession — Verified Exam Odds for RES (N = 4 exam sets)
// Sources: RES 2025/2026 Template (A), Respiration MEQ 9/2/2026,
//          Respiratory Final OSPE, MEQ Resp (paired model answers deduplicated)
// -----------------------------------------------------------------------------

export type LaplaceTier = 'high' | 'med' | 'low';

export interface LaplaceTopicMeta {
  key: string;
  labelAr: string;
  labelEn: string;
  k: number;
  n: number;
  oddsPct: number;
  tier: LaplaceTier;
  trend: 'up' | 'down';
}

export const RES_LAPLACE_TOPICS: LaplaceTopicMeta[] = [
  { key: 'tb', labelAr: 'الدرن الرئوي (TB)', labelEn: 'Tuberculosis (TB)', k: 4, n: 4, oddsPct: 83, tier: 'high', trend: 'up' },
  { key: 'micro', labelAr: 'العدوى الرئوية والميكرو والفيروسات', labelEn: 'Pneumonia / Micro / Viruses', k: 4, n: 4, oddsPct: 83, tier: 'high', trend: 'up' },
  { key: 'obstructive', labelAr: 'الربو و COPD وتوسّع الشعب وأدويتها', labelEn: 'Asthma / COPD / Bronchiectasis', k: 4, n: 4, oddsPct: 83, tier: 'high', trend: 'up' },
  { key: 'parasitology', labelAr: 'الطفيليات (Hydatid / Ascaris / Strongyloides)', labelEn: 'Parasitology', k: 4, n: 4, oddsPct: 83, tier: 'high', trend: 'up' },
  { key: 'histology', labelAr: 'الهستولوجي (Clara / Epithelium)', labelEn: 'Histology & Embryology', k: 4, n: 4, oddsPct: 83, tier: 'high', trend: 'up' },
  { key: 'physiology', labelAr: 'فسيولوجيا التنفس (CO₂ / Control / Spirometry)', labelEn: 'Respiratory Physiology', k: 3, n: 4, oddsPct: 67, tier: 'med', trend: 'up' },
  { key: 'anat_larynx', labelAr: 'تشريح الحنجرة والقصبة والشعب (Aspiration / RLN)', labelEn: 'Larynx, Trachea & Bronchi', k: 2, n: 4, oddsPct: 50, tier: 'med', trend: 'up' },
  { key: 'anat_thorax', labelAr: 'تشريح الرئة والبلورا وجدار الصدر والمنصف', labelEn: 'Lung, Pleura & Mediastinum', k: 2, n: 4, oddsPct: 50, tier: 'med', trend: 'down' },
  { key: 'abg', labelAr: 'غازات الدم وتوازن الأحماض والقواعد (ABG)', labelEn: 'ABG & Acid-Base', k: 2, n: 4, oddsPct: 50, tier: 'med', trend: 'up' },
  { key: 'path_tumors', labelAr: 'الأورام والـ COVID والالتهابات الأخرى', labelEn: 'Tumors / COVID / Other Pathology', k: 2, n: 4, oddsPct: 50, tier: 'med', trend: 'up' },
  { key: 'anat_upper', labelAr: 'تشريح الأنف والجيوب والبلعوم', labelEn: 'Nose, Sinuses & Pharynx', k: 1, n: 4, oddsPct: 33, tier: 'low', trend: 'down' },
  { key: 'phospholipids', labelAr: 'البيوكيمستري: الفوسفوليبيدات', labelEn: 'Phospholipids', k: 1, n: 4, oddsPct: 33, tier: 'low', trend: 'down' },
  { key: 'mutations', labelAr: 'الوراثة والطفرات (Mutations)', labelEn: 'Genetics & Mutations', k: 1, n: 4, oddsPct: 33, tier: 'low', trend: 'down' },
];

export const CVS_LAPLACE_TOPICS: LaplaceTopicMeta[] = [
  { key: 'coronary_heart_anat', labelAr: 'تشريح القلب والشرايين التاجية والتامور', labelEn: 'Heart, Coronary & Pericardium Anatomy', k: 5, n: 5, oddsPct: 86, tier: 'high', trend: 'up' },
  { key: 'cardiac_physio', labelAr: 'فسيولوجيا القلب والدورة القلبية وضغط الدم (RAS / AP)', labelEn: 'Cardiac Cycle, AP & BP Physiology', k: 5, n: 5, oddsPct: 86, tier: 'high', trend: 'up' },
  { key: 'rhd_infections_micro', labelAr: 'الحمى الروماتيزمية والتهاب الشغاف والعضلة (RHD / IE)', labelEn: 'RHD, Infective Endocarditis & Myocarditis', k: 4, n: 5, oddsPct: 71, tier: 'high', trend: 'up' },
  { key: 'ischemia_vascular_path', labelAr: 'تصلب الشرايين والذبحة والاحتشاء وارتفاع الضغط', labelEn: 'IHD, MI, Atherosclerosis & HTN Pathology', k: 4, n: 5, oddsPct: 71, tier: 'high', trend: 'up' },
  { key: 'cvs_pharma', labelAr: 'فارماكولوجي القلب (مدرات البول، الضغط، الذبحة، فشل القلب)', labelEn: 'CVS Pharmacology', k: 3, n: 5, oddsPct: 57, tier: 'med', trend: 'up' },
  { key: 'biochem_lipids', labelAr: 'البيوكيمستري: الدهون والكوليسترول والـ Lipoproteins', labelEn: 'Lipid Metabolism & Lipoproteins', k: 3, n: 5, oddsPct: 57, tier: 'med', trend: 'up' },
  { key: 'histology_cvs', labelAr: 'هستولوجي القلب والشرايين والشعيرات', labelEn: 'CVS Histology', k: 3, n: 5, oddsPct: 57, tier: 'med', trend: 'up' },
  { key: 'congenital_hf', labelAr: 'العيوب الخلقية وفشل القلب (TOF / HF)', labelEn: 'Congenital Heart Disease & Heart Failure', k: 3, n: 5, oddsPct: 57, tier: 'med', trend: 'up' },
  { key: 'community_family_stats', labelAr: 'طب الأسرة والمجتمع والوقاية والإحصاء', labelEn: 'Family Medicine, Prevention & Stats', k: 3, n: 5, oddsPct: 57, tier: 'med', trend: 'up' },
  { key: 'limb_vessels_anat', labelAr: 'تشريح أوعية الأطراف العلوية والسفلية والنبض', labelEn: 'Upper & Lower Limb Vessels', k: 2, n: 5, oddsPct: 43, tier: 'med', trend: 'up' },
  { key: 'thorax_mediastinum_anat', labelAr: 'تشريح جدار الصدر والحجاب الحاجز والمنصف (MEQ)', labelEn: 'Thoracic Wall & Mediastinum (MEQ)', k: 1, n: 5, oddsPct: 29, tier: 'low', trend: 'down' },
];

const RES_TOPIC_MAP = new Map<string, LaplaceTopicMeta>(
  RES_LAPLACE_TOPICS.map((t) => [t.key, t]),
);
const CVS_TOPIC_MAP = new Map<string, LaplaceTopicMeta>(
  CVS_LAPLACE_TOPICS.map((t) => [t.key, t]),
);

export function getModuleLaplaceInfo(modId: string): {
  papersCount: number;
  topics: LaplaceTopicMeta[];
  highOddsLabel: string;
  medOddsLabel: string;
  lowOddsLabel: string;
} | null {
  if (modId === 'mod_res') {
    return {
      papersCount: 4,
      topics: RES_LAPLACE_TOPICS,
      highOddsLabel: '83%',
      medOddsLabel: '50–67%',
      lowOddsLabel: '33%',
    };
  }
  if (modId === 'mod_cvs') {
    return {
      papersCount: 5,
      topics: CVS_LAPLACE_TOPICS,
      highOddsLabel: '71–86%',
      medOddsLabel: '43–57%',
      lowOddsLabel: '29%',
    };
  }
  return null;
}

const laplaceCache = new Map<string, LaplaceTopicMeta>();

export function getQuestionLaplaceTopic(
  modId: string,
  q: RichQBankQuestion,
): LaplaceTopicMeta | null {
  if (modId !== 'mod_res' && modId !== 'mod_cvs') return null;
  const cacheKey = `${modId}:${q.id}`;
  const cached = laplaceCache.get(cacheKey);
  if (cached) return cached;

  const s = `${q.sec || ''}`;
  const sLower = s.toLowerCase();
  const t = `${q.q || ''} ${(q.o || []).map((o) => o.t).join(' ')}`.toLowerCase();

  let key: string | null = null;
  if (modId === 'mod_res') {
    if (/\btb\b|tubercul|mycobacter|acid[- ]fast|lowenstein|ziehl|mantoux|\bppd\b|rifamp|isoniazid|ethambutol|pyrazinamide|hrze|white death|\bbcg\b|anti-tb|caseous/.test(t)) {
      key = 'tb';
    } else if (/\babg\b|acidosis|alkalosis|\bph\b|bicarbonate|metabolic|respiratory compensation|hyperventilat|anion gap/.test(t)) {
      key = 'abg';
    } else if (/lecithin|cephalin|phospholipid|cardiolipin|plasmalogen|\bpaf\b|phosphatidyl|sphingomyelin|thromboplastin|syphilis|snake venom|lipase|dipalmitoyl/.test(t)) {
      key = 'phospholipids';
    } else if (/mutation|germ cell|somatic|transversion|transition|missense|nonsense|silent mutation|frameshift|trinucleotide|\bcag\b|mutagen|gain[- ]of[- ]function|repeat expansion/.test(t)) {
      key = 'mutations';
    } else if (/strongyloid|rhabditiform|filariform|ascaris|ascariasis|geohelminth|hydatid|echinococc|dust mite|arachnid|ancylostom|trichuris|germinal layer|laminated layer|brood capsule/.test(t)) {
      key = 'parasitology';
    } else if (/asthma|copd|emphysema|chronic bronch|reid index|bronchiectas|centriacinar|panacinar|salbutamol|formoterol|zafirlukast|zileuton|methylxanthine|theophylline|ipratropium|montelukast|mucus plugging|flow-volume/.test(t)) {
      key = 'obstructive';
    } else if (/pneumonia|streptococc|staphylococc|klebsiella|mycoplasma|legionella|haemophil|pertussis|whooping|influenza|orthomyxo|antigenic shift|corona|rsv|bronchiolit|adenovir|macconkey|hemolysis|currant/.test(t)) {
      key = 'micro';
    } else if (/clara|club cell|pneumocyte|goblet|pseudostratified|respiratory epithelium|blood[- ]air barrier|branchial|embryo|pouch|cleft|tracheoesophageal|pseudoglandular|canalicular|saccular|alveolar stage/.test(t) || /هستولوجي|أجنة/.test(s)) {
      key = 'histology';
    } else if (/hamartoma|mesothelioma|asbestos|squamous cell|carcinoma|oat cell|hypercalcem|pthrp|paraneoplastic|pneumonitis|sinusitis|polypoid|covid-19 pathology|proliferative phase/.test(t) || /باثولوجي/.test(s)) {
      key = 'path_tumors';
    } else if (/inspir|expir|intrapleural|alveolar pressure|compliance|elasticity|surface tension|surfactant|hysteresis|conducting zone|respiratory zone|passive diffusion|\bpo2\b|\bpco2\b|hco3|hypoxi|chemorecept|medulla|hering|breuer|spirom|vital capacity|residual volume|tidal volume|dead space|breath hold|oxygen/.test(t) || /فسيولوجيا/.test(s)) {
      key = 'physiology';
    } else if (/nasal|nose|sinus|sphenoid|maxillary|ethmoid|frontal|meatus|hiatus semilunaris|epistaxis|little.?s area|kiesselbach|pharyn|piriform|tonsil|concha|septum|choana/.test(t) || /الأنف والجيوب/.test(s)) {
      key = 'anat_upper';
    } else if (/laryn|vocal cord|rima glott|epiglott|cricoarytenoid|thyroid cartilage|cricoid|trachea|carina|bronchus|bronchi\b|recurrent laryng|aspirat|peanut/.test(t) || /الحنجرة والقصبة/.test(s)) {
      key = 'anat_larynx';
    } else if (/pleura|hilum|lingula|fissure|oblique|transverse|horizontal|mediastin|diaphragm|thoracic wall|intercostal|sternocostal|subcostal|\bribs?\b|sternum|thoracic duct|azygos|phrenic|apex of lung|root of lung/.test(t) || /الرئة والغشاء|جدار الصدر|المنصف/.test(s)) {
      key = 'anat_thorax';
    } else if (/ميكروبيولوجي/.test(s)) {
      key = 'micro';
    } else if (/طفيليات/.test(s)) {
      key = 'parasitology';
    } else if (/بيوكيمستري/.test(s)) {
      key = 'phospholipids';
    } else if (/أناتومي/.test(s)) {
      key = 'anat_thorax';
    } else if (/فارماكولوجي/.test(s)) {
      key = 'obstructive';
    }
    const meta = key ? RES_TOPIC_MAP.get(key) ?? null : null;
    if (meta) laplaceCache.set(cacheKey, meta);
    return meta;
  }

  // mod_cvs classification
  if (/thoracic wall|mediastinum/.test(sLower)) {
    key = 'thorax_mediastinum_anat';
  } else if (/axillary|brachial|palmar arch|cephalic|basilic|median cubital|femoral|popliteal|trochanteric|tibial pulse|saphenous|adductor|scaphoid|surgical neck|humeral/.test(t)) {
    key = 'limb_vessels_anat';
  } else if (/rheumatic|endocarditis|viridans|coxsackie|myocarditis|group a strep|asot|mitral stenosis|jones/.test(t) || sLower === 'micro') {
    key = 'rhd_infections_micro';
  } else if (/lipoprotein|chylomicron|\bhdl\b|\bldl\b|\bvldl\b|cholesterol|tangier|apo b|bile acid|citrate|acetyl[- ]?coa|palmitate|desaturase|fatty acid|\btag\b|triacylglycerol|nadph|g6pd|h-fabp|triglyceride/.test(t) || sLower === 'bio') {
    key = 'biochem_lipids';
  } else if (/tetralogy|fallot|eisenmenger|congenital|boot[- ]shaped|cor pulmonale|heart failure|cardiomyopathy|right-sided heart|sglt2/.test(t)) {
    key = 'congenital_hf';
  } else if (/lifestyle|dash diet|j-curve|nutrition|heavy meals|uspstf|obesity|bmi|smoking|modifiable risk|vancouver|sampling|type i error|awareness|haemoglobin level|risk factors of hypertension/.test(t) || sLower === 'project' || sLower === 'family medicine' || sLower === 'genitics') {
    key = 'community_family_stats';
  } else if (/diuretic|acetazolamide|furosemide|bumetanide|ethacrynic|hydrochlorothiazide|spironolactone|mannitol|acei|ace inhibitor|lisinopril|enalapril|minoxidil|hydralazine|nitroprusside|amlodipine|verapamil|diltiazem|isosorbide|nitroglycerin|glyceryl trinitrate|ranolazine|ivabradine|digoxin|milrinone|warfarin|enoxaparin|heparin|statin|rosuvastatin|fibrate|alteplase|streptokinase|clopidogrel|ticlopidine|antiarrhythmic|sildenafil|beta-blocker|bisoprolol|dipyridamole|npc1l1|hypertensive/.test(t) || sLower === 'pharma') {
    key = 'cvs_pharma';
  } else if (/purkinje fiber|elastic arter|lamellae|capillar|sinusoid|subendocardial layer|cardiac muscle is/.test(t) || sLower === 'histology') {
    key = 'histology_cvs';
  } else if (/atherosclerosis|arteriolosclerosis|onion skin|subendocardial infarction|granulation tissue|myocardial infarction|ischemic heart|\bangina\b|aneurysm|arrhythmias/.test(t) || sLower === 'pathology') {
    key = 'ischemia_vascular_path';
  } else if (/ejection fraction|isovolumetric|action potential|sodium permeability|prepotential|dicrotic notch|calcium enters|conduction velocity|angiotensin|renin|coronary blood flow|cardiac reserve|cushing|spastic contraction|qrs|sympathetic|greatest diameter|plateau|autoregulation|subendocardial region|regulation of arterial blood|conductive system|ventricular filling|heart sounds|ecg|sound which is|interval\?/.test(t) || sLower === 'physiology') {
    key = 'cardiac_physio';
  } else if (/coronary|ventricle|atrium|esophagus|ligamentum arteriosum|aorta|carotid|pericard|sternocostal|diaphragmatic|sulcus|groove|chordae|papillary|septum|apex|base of the heart|cardiac vein|sa node|bradycardia|heart|chamber|border|surface|mediastin|tributary|pericardiocentesis|pulmonary trunk|valve/.test(t) || sLower === 'anatomy' || sLower === 'cardiovascular' || sLower === 'meq — cvs anatomy cases' || sLower === 'ospe — cvs') {
    key = 'coronary_heart_anat';
  }

  const meta = key ? CVS_TOPIC_MAP.get(key) ?? null : null;
  if (meta) laplaceCache.set(cacheKey, meta);
  return meta;
}

export function formatLaplaceBar(oddsPct: number): string {
  const filled = Math.max(1, Math.min(10, Math.round(oddsPct / 10)));
  return `${'▰'.repeat(filled)}${'▱'.repeat(10 - filled)}`;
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

export function loadUserBookmarks(uid: string): Record<string, true> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`sinai_qb_bookmarks_${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, true>) : {};
  } catch {
    return {};
  }
}

export function toggleUserBookmark(
  uid: string,
  modId: string,
  questionId: number,
): Record<string, true> {
  const current = loadUserBookmarks(uid);
  const k = buildSrsKey(modId, questionId);
  const next = { ...current };
  if (next[k]) {
    delete next[k];
  } else {
    next[k] = true;
  }
  try {
    window.localStorage.setItem(`sinai_qb_bookmarks_${uid}`, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

