import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bookmark,
  Brain,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Flame,
  Grid3X3,
  Layers,
  Lock,
  Play,
  RotateCcw,
  Search,
  SkipForward,
  Sparkles,
  Star,
  Timer,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import type {
  ExamConfig,
  Locale,
  ModuleItem,
  OfficialQBankModuleMeta,
  Product,
  QuestionExplanation,
  QuestionItem,
  RichQBankQuestion,
  SrsCardState,
  StudentAttempt,
} from '../types/domain.ts';
import { getCopy } from '../lib/i18n.ts';
import { formatEgp } from '../lib/securityLogic.ts';
import {
  OFFICIAL_QBANK_MODULES,
  buildSrsKey,
  formatLaplaceBar,
  formatNextReview,
  getModuleLaplaceInfo,
  getModuleSrsStats,
  getQuestionImportance,
  getQuestionLaplaceTopic,
  gradeUserSrs,
  loadOfficialModuleQuestions,
  loadUserBestScores,
  loadUserBookmarks,
  loadUserSrs,
  saveUserBestScore,
  toggleUserBookmark,
  type LaplaceTier,
} from '../lib/qbankCatalog.ts';
import { WatermarkOverlay } from './WatermarkOverlay.tsx';

interface QuestionBankWorkspaceProps {
  locale: Locale;
  unlockedModuleIds: string[];
  canRecordCloudAttempt: boolean;
  loading: boolean;
  userDisplayName: string;
  userUid: string;
  userEmail: string;
  sessionShortId: string;
  products: Product[];
  modules: ModuleItem[];
  questions: QuestionItem[];
  exams: ExamConfig[];
  attempts: StudentAttempt[];
  onLoadExplanations?: (questionIds: string[]) => Promise<Record<string, QuestionExplanation>>;
  onStartAttempt: (params: {
    examId: string;
    examTitleEn: string;
    examTitleAr: string;
    moduleId: string;
    mode: ExamConfig['examMode'] | 'review_incorrect';
    totalCount: number;
  }) => Promise<string>;
  onSubmitAttempt: (params: {
    attemptId: string;
    answers: Record<string, string>;
    correctCount: number;
    totalCount: number;
    incorrectQuestionIds: string[];
  }) => Promise<void>;
  onSubscribeProduct: (productId: string) => void;
  onGoToCatalog: () => void;
  initialYearFilter?: 1 | 2 | null;
  onClearInitialYearFilter?: () => void;
}

type QBankView = 'home' | 'setup' | 'quiz' | 'result' | 'review';
type ImportanceFilter = 'all' | 'imp_first' | 'imp_only';
type SetupPoolMode = 'all' | 'unseen' | 'due' | 'bookmarked';

interface SessionQuestion {
  modId: string;
  q: RichQBankQuestion;
}

interface SessionAnswer {
  modId: string;
  q: RichQBankQuestion;
  chosen?: string;
  correct: boolean;
  nextReviewText: string;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const QuestionBankWorkspace: React.FC<QuestionBankWorkspaceProps> = ({
  locale,
  unlockedModuleIds,
  canRecordCloudAttempt,
  loading,
  userDisplayName,
  userUid,
  userEmail,
  sessionShortId,
  products,
  attempts,
  onStartAttempt,
  onSubmitAttempt,
  onSubscribeProduct,
  initialYearFilter,
  onClearInitialYearFilter,
}) => {
  const t = getCopy(locale);
  const isAr = locale === 'ar';
  const DirArrow = isAr ? ArrowLeft : ArrowRight;

  // Navigation & loaded module data
  const [view, setView] = useState<QBankView>('home');
  const [yearFilter, setYearFilterState] = useState<'all' | 2 | 1>(() => {
    if (initialYearFilter === 1 || initialYearFilter === 2) return initialYearFilter;
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('sinai_qb_selected_year');
      if (saved === '1') return 1;
      if (saved === '2') return 2;
      if (saved === 'all') return 'all';
    }
    const hasY1 = unlockedModuleIds.some((id) => id.startsWith('mod_y1_'));
    const hasY2 = unlockedModuleIds.some((id) =>
      ['mod_res', 'mod_bll', 'mod_cvs'].includes(id),
    );
    if (hasY1 && !hasY2) return 1;
    return 2;
  });

  const setYearFilter = useCallback((next: 'all' | 2 | 1) => {
    setYearFilterState(next);
    try {
      window.localStorage.setItem('sinai_qb_selected_year', String(next));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  useEffect(() => {
    if (initialYearFilter === 1 || initialYearFilter === 2) {
      setYearFilter(initialYearFilter);
      setView('home');
      onClearInitialYearFilter?.();
    }
  }, [initialYearFilter, setYearFilter, onClearInitialYearFilter]);

  const [activeMod, setActiveMod] = useState<OfficialQBankModuleMeta | null>(null);
  const [loadedQuestions, setLoadedQuestions] = useState<RichQBankQuestion[]>([]);
  const [loadingModule, setLoadingModule] = useState(false);
  const [loadError, setLoadError] = useState('');

  // SRS, Best Scores & Bookmarks (per userUid)
  const [srsMap, setSrsMap] = useState<Record<string, SrsCardState>>({});
  const [bestScores, setBestScores] = useState<Record<string, number>>({});
  const [bookmarksMap, setBookmarksMap] = useState<Record<string, true>>({});

  useEffect(() => {
    setSrsMap(loadUserSrs(userUid));
    setBestScores(loadUserBestScores(userUid));
    setBookmarksMap(loadUserBookmarks(userUid));
  }, [userUid]);

  const handleToggleBookmark = useCallback(
    (modId: string, questionId: number) => {
      const updated = toggleUserBookmark(userUid, modId, questionId);
      setBookmarksMap(updated);
    },
    [userUid],
  );

  // Reset to home if user switches preview mode to locked and loses access to active module
  useEffect(() => {
    if (activeMod && !unlockedModuleIds.includes(activeMod.id) && view !== 'home') {
      setView('home');
      setActiveMod(null);
      setLoadedQuestions([]);
    }
  }, [unlockedModuleIds, activeMod, view]);

  // Setup state
  const [selectedSections, setSelectedSections] = useState<Set<string>>(new Set());
  const [questionLimit, setQuestionLimit] = useState<number>(20);
  const [shuffleOn, setShuffleOn] = useState<boolean>(true);
  const [mcqOnly, setMcqOnly] = useState<boolean>(false);
  const [ospeOnly, setOspeOnly] = useState<boolean>(false);
  const [setupPoolMode, setSetupPoolMode] = useState<SetupPoolMode>('all');
  const [impFilter, setImpFilter] = useState<ImportanceFilter>('all');
  const [activeRecallOn, setActiveRecallOn] = useState<boolean>(false);
  const [timedModeOn, setTimedModeOn] = useState<boolean>(false);

  // Active quiz session state
  const [sessionTitleAr, setSessionTitleAr] = useState('');
  const [sessionTitleEn, setSessionTitleEn] = useState('');
  const [sessionItems, setSessionItems] = useState<SessionQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answersMap, setAnswersMap] = useState<Record<number, SessionAnswer>>({});
  const [recallRevealed, setRecallRevealed] = useState(false);
  const [recallDraft, setRecallDraft] = useState('');
  const [meqRevealed, setMeqRevealed] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [isDailyReviewSession, setIsDailyReviewSession] = useState(false);
  const [activeCloudAttemptId, setActiveCloudAttemptId] = useState<string | null>(null);
  const [showQuestionMap, setShowQuestionMap] = useState(false);

  // Review mode state
  const [reviewSearch, setReviewSearch] = useState('');
  const [reviewSection, setReviewSection] = useState('ALL');
  const [reviewTypeFilter, setReviewTypeFilter] = useState<'all' | 'mcq' | 'meq'>('all');
  const [reviewHighYieldOnly, setReviewHighYieldOnly] = useState(false);
  const [reviewBookmarksOnly, setReviewBookmarksOnly] = useState(false);
  const [hideAnswersInStudy, setHideAnswersInStudy] = useState(false);
  const [revealedStudyIds, setRevealedStudyIds] = useState<Set<number>>(new Set());
  const [reviewLaplaceTier, setReviewLaplaceTier] = useState<'all' | LaplaceTier>('all');
  const [showLaplacePanel, setShowLaplacePanel] = useState(true);
  const [reviewVisibleCount, setReviewVisibleCount] = useState(40);
  const [zoomedImage, setZoomedImage] = useState<{ src: string; alt: string } | null>(null);

  useEffect(() => {
    if (!zoomedImage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomedImage(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomedImage]);

  // Dynamic prices from products catalog
  const priceForProduct = useCallback(
    (prodId: string | undefined, fallback: number) => {
      if (!prodId) return fallback;
      const found = products.find((p) => p.id === prodId);
      return found ? found.priceEgp : fallback;
    },
    [products],
  );

  const finalsBundlePrice = priceForProduct('prod_bundle_y2_s1_finals', 150);
  const y1BundlePrice = priceForProduct('prod_bundle_y1_s1_all', 150);

  const y2Modules = useMemo(() => OFFICIAL_QBANK_MODULES.filter((m) => m.year === 2), []);
  const y1MainModules = useMemo(
    () => OFFICIAL_QBANK_MODULES.filter((m) => m.year === 1 && m.kind !== 'subject'),
    [],
  );
  const y1Subjects = useMemo(
    () => OFFICIAL_QBANK_MODULES.filter((m) => m.year === 1 && m.kind === 'subject'),
    [],
  );

  const y2TotalCount = useMemo(
    () => y2Modules.reduce((sum, m) => sum + m.totalCount, 0),
    [y2Modules],
  );
  const y1TotalCount = useMemo(
    () =>
      OFFICIAL_QBANK_MODULES.filter((m) => m.year === 1).reduce((sum, m) => sum + m.totalCount, 0),
    [],
  );

  const unlockedAvailableModules = useMemo(
    () =>
      OFFICIAL_QBANK_MODULES.filter(
        (m) => m.isAvailable && unlockedModuleIds.includes(m.id),
      ),
    [unlockedModuleIds],
  );

  const allY2Unlocked = useMemo(
    () => y2Modules.every((m) => unlockedModuleIds.includes(m.id)),
    [y2Modules, unlockedModuleIds],
  );
  const allY1Unlocked = useMemo(
    () =>
      OFFICIAL_QBANK_MODULES.filter((m) => m.year === 1).every((m) =>
        unlockedModuleIds.includes(m.id),
      ),
    [unlockedModuleIds],
  );

  const liveTotalQuestions = useMemo(
    () => OFFICIAL_QBANK_MODULES.reduce((sum, m) => sum + (m.isAvailable ? m.totalCount : 0), 0),
    [],
  );
  const liveTotalFormatted = liveTotalQuestions.toLocaleString('en-US');

  // Aggregate SRS stats across unlocked available modules
  const globalSrsStats = useMemo(() => {
    let due = 0;
    let mastered = 0;
    let total = 0;
    let seen = 0;
    for (const m of unlockedAvailableModules) {
      const st = getModuleSrsStats(srsMap, m.id, m.totalCount);
      due += st.due;
      mastered += st.mastered;
      seen += st.seen;
      total += m.totalCount;
    }
    return { due, mastered, seen, newCount: Math.max(0, total - seen), total };
  }, [unlockedAvailableModules, srsMap]);

  // Sections computed for active module in Setup / Review
  const moduleSections = useMemo(() => {
    const counts = new Map<string, number>();
    for (const q of loadedQuestions) {
      const sec = q.sec || 'عام';
      counts.set(sec, (counts.get(sec) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, [loadedQuestions]);

  const modulePoolCounts = useMemo(() => {
    if (!activeMod) return { all: 0, unseen: 0, due: 0, bookmarked: 0, hasOspe: false };
    const now = Date.now();
    let unseen = 0;
    let due = 0;
    let bookmarked = 0;
    let hasOspe = false;
    for (const q of loadedQuestions) {
      const k = buildSrsKey(activeMod.id, q.id);
      const card = srsMap[k];
      if (!card) unseen += 1;
      else if (card.due <= now || card.l > 0) due += 1;
      if (bookmarksMap[k]) bookmarked += 1;
      if (q.ospe || q.img) hasOspe = true;
    }
    return { all: loadedQuestions.length, unseen, due, bookmarked, hasOspe };
  }, [activeMod, loadedQuestions, srsMap, bookmarksMap]);

  // Filtered setup pool
  const setupFilteredPool = useMemo(() => {
    if (!activeMod) return [];
    const now = Date.now();
    let list = loadedQuestions.filter((q) => {
      const sec = q.sec || 'عام';
      if (selectedSections.size > 0 && !selectedSections.has(sec)) return false;
      if (mcqOnly && q.type !== 'mcq') return false;
      if (ospeOnly && !q.ospe && !q.img) return false;
      if (impFilter === 'imp_only' && getQuestionImportance(activeMod.id, q) < 3) return false;
      if (setupPoolMode !== 'all') {
        const k = buildSrsKey(activeMod.id, q.id);
        const card = srsMap[k];
        if (setupPoolMode === 'unseen' && card) return false;
        if (setupPoolMode === 'due' && (!card || (card.due > now && card.l === 0))) return false;
        if (setupPoolMode === 'bookmarked' && !bookmarksMap[k]) return false;
      }
      return true;
    });
    if (impFilter === 'imp_first') {
      list = [...list].sort(
        (a, b) => getQuestionImportance(activeMod.id, b) - getQuestionImportance(activeMod.id, a),
      );
    }
    return list;
  }, [
    activeMod,
    loadedQuestions,
    selectedSections,
    mcqOnly,
    ospeOnly,
    impFilter,
    setupPoolMode,
    srsMap,
    bookmarksMap,
  ]);

  const openModule = async (mod: OfficialQBankModuleMeta, targetView: 'setup' | 'review') => {
    if (!mod.isAvailable || !unlockedModuleIds.includes(mod.id)) return;
    setLoadError('');
    setLoadingModule(true);
    try {
      const qs = await loadOfficialModuleQuestions(mod.id);
      setActiveMod(mod);
      setLoadedQuestions(qs);
      const allSecs = new Set(qs.map((q) => q.sec || 'عام'));
      setSelectedSections(allSecs);
      setQuestionLimit(20);
      setImpFilter(getModuleLaplaceInfo(mod.id) ? 'imp_first' : 'all');
      setMcqOnly(false);
      setOspeOnly(false);
      setSetupPoolMode('all');
      setReviewSection('ALL');
      setReviewSearch('');
      setReviewTypeFilter('all');
      setReviewHighYieldOnly(false);
      setReviewBookmarksOnly(false);
      setHideAnswersInStudy(false);
      setRevealedStudyIds(new Set());
      setReviewLaplaceTier('all');
      setReviewVisibleCount(40);
      setView(targetView);
    } catch (err) {
      console.error(err);
      setLoadError(
        isAr
          ? 'تعذر تحميل بنك الأسئلة حاليًا. حاول مرة أخرى.'
          : 'Failed to load question bank. Please try again.',
      );
    } finally {
      setLoadingModule(false);
    }
  };

  const launchQuizSession = async (params: {
    items: SessionQuestion[];
    titleAr: string;
    titleEn: string;
    moduleId: string;
    timed: boolean;
    dailyReview: boolean;
    mode: ExamConfig['examMode'] | 'review_incorrect';
  }) => {
    if (params.items.length === 0) return;
    setSessionItems(params.items);
    setSessionTitleAr(params.titleAr);
    setSessionTitleEn(params.titleEn);
    setCurrentIdx(0);
    setAnswersMap({});
    setRecallRevealed(false);
    setRecallDraft('');
    setMeqRevealed(false);
    setIsDailyReviewSession(params.dailyReview);
    setSecondsLeft(params.timed ? params.items.length * 60 : null);
    setActiveCloudAttemptId(null);
    setShowQuestionMap(false);
    setView('quiz');

    if (canRecordCloudAttempt && userUid !== 'guest') {
      try {
        const attId = await onStartAttempt({
          examId: `qb_${params.moduleId}_${params.mode}`,
          examTitleEn: params.titleEn.slice(0, 130),
          examTitleAr: params.titleAr.slice(0, 130),
          moduleId: params.moduleId.slice(0, 60),
          mode: params.mode,
          totalCount: params.items.length,
        });
        setActiveCloudAttemptId(attId);
      } catch {
        // Non-fatal: student can still complete quiz seamlessly
      }
    }
  };

  const startConfiguredQuiz = () => {
    if (!activeMod) return;
    let pool = [...setupFilteredPool];
    if (shuffleOn) {
      if (impFilter === 'imp_first') {
        const high = shuffleArray(pool.filter((q) => getQuestionImportance(activeMod.id, q) === 3));
        const med = shuffleArray(pool.filter((q) => getQuestionImportance(activeMod.id, q) === 2));
        const low = shuffleArray(pool.filter((q) => getQuestionImportance(activeMod.id, q) <= 1));
        pool = [...high, ...med, ...low];
      } else {
        pool = shuffleArray(pool);
      }
    }
    if (questionLimit > 0 && pool.length > questionLimit) {
      pool = pool.slice(0, questionLimit);
    }
    const items: SessionQuestion[] = pool.map((q) => ({ modId: activeMod.id, q }));
    void launchQuizSession({
      items,
      titleAr: activeMod.nameAr,
      titleEn: activeMod.nameEn,
      moduleId: activeMod.id,
      timed: timedModeOn,
      dailyReview: false,
      mode: timedModeOn ? 'timed' : 'practice',
    });
  };

  const startDailyReview = async (specificMod?: OfficialQBankModuleMeta) => {
    const targets = specificMod ? [specificMod] : unlockedAvailableModules;
    if (targets.length === 0) return;
    setLoadingModule(true);
    setLoadError('');
    try {
      const now = Date.now();
      const dueItems: SessionQuestion[] = [];
      const newHighYieldItems: SessionQuestion[] = [];

      for (const mod of targets) {
        const qs = await loadOfficialModuleQuestions(mod.id);
        for (const q of qs) {
          const k = buildSrsKey(mod.id, q.id);
          const card = srsMap[k];
          if (card && card.due <= now) {
            dueItems.push({ modId: mod.id, q });
          } else if (!card && getQuestionImportance(mod.id, q) >= 3) {
            newHighYieldItems.push({ modId: mod.id, q });
          }
        }
      }

      const chosen =
        dueItems.length > 0
          ? shuffleArray(dueItems).slice(0, 30)
          : shuffleArray(newHighYieldItems).slice(0, 20);

      if (chosen.length === 0) {
        setLoadError(
          isAr
            ? 'أحسنت! لا توجد أسئلة مستحقة للمراجعة حاليًا.'
            : 'Great job! No questions are due for review right now.',
        );
        return;
      }

      if (specificMod) {
        setActiveMod(specificMod);
      }
      await launchQuizSession({
        items: chosen,
        titleAr: specificMod
          ? `مراجعة اليوم — ${specificMod.nameAr}`
          : 'مراجعة اليوم الذكية (التكرار المتباعد)',
        titleEn: specificMod
          ? `Daily Review — ${specificMod.nameEn}`
          : 'Smart Daily Review (Spaced Repetition)',
        moduleId: specificMod ? specificMod.id : 'mod_res',
        timed: false,
        dailyReview: true,
        mode: 'review_incorrect',
      });
    } catch (err) {
      console.error(err);
      setLoadError(
        isAr ? 'تعذر تجهيز جلسة المراجعة.' : 'Could not prepare daily review session.',
      );
    } finally {
      setLoadingModule(false);
    }
  };

  const finishSession = useCallback(
    async (finalAnswers: Record<number, SessionAnswer>) => {
      const answeredList = Object.values(finalAnswers);
      const total = sessionItems.length;
      const correctCount = answeredList.filter((a) => a.correct).length;
      const pct = total > 0 ? Math.round((correctCount / total) * 100) : 0;

      if (activeMod && !isDailyReviewSession) {
        const updatedScores = saveUserBestScore(userUid, activeMod.id, pct);
        setBestScores(updatedScores);
      }

      setView('result');

      if (activeCloudAttemptId && canRecordCloudAttempt) {
        const answerStrings: Record<string, string> = {};
        const wrongIds: string[] = [];
        sessionItems.forEach((item, idx) => {
          const ans = finalAnswers[idx];
          const key = `${item.modId}_${item.q.id}`;
          if (ans?.chosen) answerStrings[key] = ans.chosen;
          if (!ans || !ans.correct) wrongIds.push(key);
        });
        try {
          await onSubmitAttempt({
            attemptId: activeCloudAttemptId,
            answers: answerStrings,
            correctCount,
            totalCount: total,
            incorrectQuestionIds: wrongIds.slice(0, 190),
          });
        } catch {
          // Non-fatal
        }
      }
    },
    [
      sessionItems,
      activeMod,
      isDailyReviewSession,
      userUid,
      activeCloudAttemptId,
      canRecordCloudAttempt,
      onSubmitAttempt,
    ],
  );

  // Countdown timer for Timed Mode
  useEffect(() => {
    if (view !== 'quiz' || secondsLeft === null) return;
    if (secondsLeft <= 0) {
      void finishSession(answersMap);
      return;
    }
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [view, secondsLeft, answersMap, finishSession]);

  const currentItem = sessionItems[currentIdx];
  const currentAnswer = answersMap[currentIdx];

  const handleAnswerMcq = useCallback(
    (letter: string) => {
      if (!currentItem || currentAnswer) return;
      const isCorrect = letter.toUpperCase() === (currentItem.q.a || '').toUpperCase();
      const { card, all } = gradeUserSrs(userUid, currentItem.modId, currentItem.q.id, isCorrect);
      setSrsMap(all);
      const nextAns: SessionAnswer = {
        modId: currentItem.modId,
        q: currentItem.q,
        chosen: letter,
        correct: isCorrect,
        nextReviewText: formatNextReview(card, locale),
      };
      setAnswersMap((prev) => ({ ...prev, [currentIdx]: nextAns }));
    },
    [currentItem, currentAnswer, userUid, locale, currentIdx],
  );

  const handleGradeMeq = useCallback(
    (good: boolean) => {
      if (!currentItem || currentAnswer) return;
      const { card, all } = gradeUserSrs(userUid, currentItem.modId, currentItem.q.id, good);
      setSrsMap(all);
      const nextAns: SessionAnswer = {
        modId: currentItem.modId,
        q: currentItem.q,
        chosen: good ? 'self_ok' : 'self_review',
        correct: good,
        nextReviewText: formatNextReview(card, locale),
      };
      setAnswersMap((prev) => ({ ...prev, [currentIdx]: nextAns }));
    },
    [currentItem, currentAnswer, userUid, locale, currentIdx],
  );

  const jumpToQuestion = useCallback(
    (targetIdx: number) => {
      if (targetIdx < 0 || targetIdx >= sessionItems.length) return;
      setCurrentIdx(targetIdx);
      setRecallRevealed(false);
      setRecallDraft('');
      setMeqRevealed(false);
    },
    [sessionItems.length],
  );

  const goToNextQuestion = useCallback(() => {
    if (currentIdx + 1 < sessionItems.length) {
      jumpToQuestion(currentIdx + 1);
    } else {
      void finishSession(answersMap);
    }
  }, [currentIdx, sessionItems.length, jumpToQuestion, finishSession, answersMap]);

  // Keyboard shortcuts during Quiz (1-9 or A-D for options, Enter or N for Next)
  useEffect(() => {
    if (view !== 'quiz' || !currentItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return;
      if ((e.key === 'Enter' || e.key.toLowerCase() === 'n') && currentAnswer) {
        e.preventDefault();
        goToNextQuestion();
        return;
      }
      if (
        currentItem.q.type === 'mcq' &&
        !currentAnswer &&
        (!activeRecallOn || recallRevealed) &&
        currentItem.q.o
      ) {
        const num = parseInt(e.key, 10);
        if (!Number.isNaN(num) && num >= 1 && num <= currentItem.q.o.length) {
          e.preventDefault();
          handleAnswerMcq(currentItem.q.o[num - 1].l);
          return;
        }
        const upper = e.key.toUpperCase();
        const matchOpt = currentItem.q.o.find((opt) => opt.l.toUpperCase() === upper);
        if (matchOpt) {
          e.preventDefault();
          handleAnswerMcq(matchOpt.l);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, currentItem, currentAnswer, activeRecallOn, recallRevealed, handleAnswerMcq, goToNextQuestion]);

  // Live Laplace topic counts for active module (RES & CVS)
  const activeLaplaceInfo = useMemo(
    () => (activeMod ? getModuleLaplaceInfo(activeMod.id) : null),
    [activeMod],
  );

  const laplaceTopicCounts = useMemo(() => {
    if (!activeMod || !activeLaplaceInfo) return [];
    const bucket = new Map<string, RichQBankQuestion[]>();
    for (const q of loadedQuestions) {
      const topic = getQuestionLaplaceTopic(activeMod.id, q);
      if (!topic) continue;
      const list = bucket.get(topic.key) ?? [];
      list.push(q);
      bucket.set(topic.key, list);
    }
    return activeLaplaceInfo.topics
      .map((meta) => ({
        meta,
        questions: bucket.get(meta.key) ?? [],
      }))
      .filter((item) => item.questions.length > 0);
  }, [activeMod, activeLaplaceInfo, loadedQuestions]);

  const startLaplaceTopicQuiz = (topicKey: string, labelAr: string, labelEn: string) => {
    if (!activeMod) return;
    const entry = laplaceTopicCounts.find((t) => t.meta.key === topicKey);
    if (!entry || entry.questions.length === 0) return;
    let pool = shuffleOn ? shuffleArray(entry.questions) : [...entry.questions];
    if (mcqOnly) pool = pool.filter((q) => q.type === 'mcq');
    if (pool.length === 0) return;
    if (questionLimit > 0 && pool.length > questionLimit) pool = pool.slice(0, questionLimit);
    void launchQuizSession({
      items: pool.map((q) => ({ modId: activeMod.id, q })),
      titleAr: `${activeMod.code} · ${labelAr}`,
      titleEn: `${activeMod.code} · ${labelEn}`,
      moduleId: activeMod.id,
      timed: timedModeOn,
      dailyReview: false,
      mode: timedModeOn ? 'timed' : 'practice',
    });
  };

  // Review mode filtered list
  const reviewFiltered = useMemo(() => {
    if (!activeMod) return [];
    const needle = reviewSearch.trim().toLowerCase();
    return loadedQuestions.filter((q) => {
      if (reviewSection !== 'ALL' && (q.sec || 'عام') !== reviewSection) return false;
      if (reviewTypeFilter !== 'all' && q.type !== reviewTypeFilter) return false;
      if (reviewHighYieldOnly && getQuestionImportance(activeMod.id, q) < 3) return false;
      if (reviewBookmarksOnly && !bookmarksMap[buildSrsKey(activeMod.id, q.id)]) return false;
      if (activeLaplaceInfo && reviewLaplaceTier !== 'all') {
        const lt = getQuestionLaplaceTopic(activeMod.id, q);
        if (!lt || lt.tier !== reviewLaplaceTier) return false;
      }
      if (needle) {
        const haystack = [
          q.q,
          q.e || '',
          q.ans || '',
          q.sec || '',
          ...(q.o || []).map((o) => o.t),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
  }, [
    activeMod,
    activeLaplaceInfo,
    loadedQuestions,
    reviewSection,
    reviewTypeFilter,
    reviewHighYieldOnly,
    reviewBookmarksOnly,
    bookmarksMap,
    reviewLaplaceTier,
    reviewSearch,
  ]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (loading || loadingModule) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 text-sm text-slate-500">
        <div className="h-7 w-7 rounded-full border-2 border-[#0b2545]/20 border-t-[#c2841a] animate-spin" />
        <span>
          {isAr ? 'جاري تحميل بنك الأسئلة...' : 'Loading Question Bank...'}
        </span>
      </div>
    );
  }

  // ===========================================================================
  // VIEW 1: HOME (MODULE DIRECTORY + SRS DAILY REVIEW + VALUE BUNDLES)
  // ===========================================================================
  if (view === 'home') {
    const formatCardStats = (mod: OfficialQBankModuleMeta) => {
      const parts: string[] = [`${mod.mcqCount.toLocaleString('en-US')} MCQ`];
      if (mod.meqCount > 0) parts.push(`${mod.meqCount.toLocaleString('en-US')} MEQ`);
      if (mod.ospeCount && mod.ospeCount > 0) {
        parts.push(isAr ? `${mod.ospeCount} شريحة OSPE/OSBE` : `${mod.ospeCount} OSPE/OSBE`);
      }
      return parts.join(' · ');
    };

    return (
      <div className="space-y-8 pb-20">
        {/* Clean Header + Single Segmented Year Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div className="space-y-1.5">
            <p className="text-xs font-bold tracking-wide text-[#c2841a] dark:text-[#e2ac49] font-mono tabular-nums">
              {isAr
                ? `كلية الطب البشري · جامعة العريش · ${liveTotalFormatted} سؤال متاح الآن`
                : `Arish University Medicine · ${liveTotalFormatted} Live Questions`}
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0b2545] dark:text-white">
              {t.qbankTitle}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
              {t.qbankSubtitle}
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-1 self-start shrink-0">
            {(
              [
                [2, isAr ? `سنة ثانية (${y2TotalCount.toLocaleString('en-US')})` : `Year 2 (${y2TotalCount.toLocaleString('en-US')})`],
                [1, isAr ? `سنة أولى (${y1TotalCount.toLocaleString('en-US')})` : `Year 1 (${y1TotalCount.toLocaleString('en-US')})`],
                ['all', isAr ? 'الكل' : 'All'],
              ] as Array<['all' | 2 | 1, string]>
            ).map(([val, label]) => (
              <button
                key={String(val)}
                type="button"
                onClick={() => setYearFilter(val)}
                className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 font-mono tabular-nums ${
                  yearFilter === val
                    ? 'bg-[#0b2545] dark:bg-[#c88a1e] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-[#0b2545] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loadError && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
            {loadError}
          </div>
        )}

        {/* Daily Spaced Repetition Strip (Clean, calm summary when at least 1 module is unlocked) */}
        {unlockedAvailableModules.length > 0 && (
          <div className="rounded-2xl border border-[#0b2545]/15 dark:border-[#c88a1e]/30 bg-gradient-to-br from-[#0b2545] to-[#12335e] text-white p-5 sm:p-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-1 max-w-xl">
                <div className="inline-flex items-center gap-2 text-xs font-bold text-[#f0c775]">
                  <Brain className="h-4 w-4" />
                  <span>{isAr ? 'مراجعة اليوم (SRS)' : "Today's Review (SRS)"}</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {isAr
                    ? 'النظام يجمع لك الأسئلة المستحقة للمراجعة أو التي أخطأت فيها تلقائيًا في جلسة واحدة.'
                    : 'Automatically gathers questions due for review or previously missed into one quick drill.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-5">
                <div className="flex items-center gap-5 text-center font-mono tabular-nums">
                  <div>
                    <div className="text-xl font-extrabold text-[#f0c775]">
                      {globalSrsStats.due}
                    </div>
                    <div className="text-[11px] text-slate-300 font-sans">
                      {isAr ? 'مستحقة' : 'Due'}
                    </div>
                  </div>
                  <div className="h-8 w-px bg-white/15" />
                  <div>
                    <div className="text-xl font-extrabold text-emerald-300">
                      {globalSrsStats.mastered}
                    </div>
                    <div className="text-[11px] text-slate-300 font-sans">
                      {isAr ? 'متقنة' : 'Mastered'}
                    </div>
                  </div>
                  <div className="h-8 w-px bg-white/15" />
                  <div>
                    <div className="text-xl font-extrabold text-white">
                      {globalSrsStats.newCount}
                    </div>
                    <div className="text-[11px] text-slate-300 font-sans">
                      {isAr ? 'جديدة' : 'New'}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void startDailyReview()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#c88a1e] hover:bg-[#b07716] px-5 py-2.5 text-sm font-bold text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Flame className="h-4 w-4" />
                  <span>
                    {globalSrsStats.due > 0
                      ? isAr
                        ? `راجع الآن (${Math.min(globalSrsStats.due, 30)})`
                        : `Review Now (${Math.min(globalSrsStats.due, 30)})`
                      : isAr
                        ? 'مراجعة سريعة'
                        : 'Quick Drill'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Module & Subject Cards */}
        {(() => {
          const renderModCard = (mod: OfficialQBankModuleMeta) => {
            const isUnlocked = unlockedModuleIds.includes(mod.id);
            const srsStats = getModuleSrsStats(srsMap, mod.id, mod.totalCount);
            const masteredPct =
              mod.totalCount > 0 ? Math.round((srsStats.mastered / mod.totalCount) * 100) : 0;
            const best = bestScores[mod.id];
            const modPrice = priceForProduct(mod.standaloneProductId, mod.defaultPriceEgp);

            return (
              <div
                key={mod.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#fffdf9] dark:bg-[#0d1729] p-6 transition-colors"
              >
                <div className="space-y-3.5">
                  {/* Top Row: Code + Status */}
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-extrabold tracking-wider text-[#0b2545] dark:text-slate-200">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: mod.accentColor }}
                      />
                      {mod.code}
                    </span>

                    {!mod.isAvailable ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                        <Clock className="h-3.5 w-3.5" />
                        {isAr ? 'قريبًا' : 'Soon'}
                      </span>
                    ) : isUnlocked ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {isAr ? 'مفتوح' : 'Unlocked'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        <Lock className="h-3.5 w-3.5 text-slate-400" />
                        {formatEgp(modPrice, locale)}
                      </span>
                    )}
                  </div>

                  {/* Title & Concise Breakdown */}
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="text-lg font-extrabold text-[#0b2545] dark:text-white leading-snug">
                        {isAr ? mod.nameAr : mod.nameEn}
                      </h3>
                      {mod.isAvailable && (
                        <span className="font-mono text-sm font-extrabold text-[#0b2545] dark:text-[#e2ac49] tabular-nums shrink-0">
                          {mod.totalCount.toLocaleString('en-US')} {isAr ? 'سؤال' : 'Q'}
                        </span>
                      )}
                    </div>
                    {mod.isAvailable && (
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatCardStats(mod)}
                      </p>
                    )}
                  </div>

                  {/* Sections preview OR SRS Mastery with Circular Mastery Ring */}
                  {mod.isAvailable && isUnlocked ? (() => {
                    const ringRadius = 17;
                    const ringCirc = 2 * Math.PI * ringRadius;
                    const dashOffset = ringCirc - (Math.min(100, masteredPct) / 100) * ringCirc;
                    return (
                      <div className="pt-2 flex items-center gap-3.5">
                        <div className="relative h-11 w-11 shrink-0 flex items-center justify-center">
                          <svg className="h-11 w-11 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
                            <circle
                              cx="22"
                              cy="22"
                              r={ringRadius}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3.5"
                              className="text-slate-100 dark:text-slate-800"
                            />
                            <circle
                              cx="22"
                              cy="22"
                              r={ringRadius}
                              fill="none"
                              stroke="#10b981"
                              strokeWidth="3.5"
                              strokeLinecap="round"
                              strokeDasharray={ringCirc}
                              strokeDashoffset={dashOffset}
                            />
                          </svg>
                          <span className="absolute font-mono text-[10px] font-extrabold text-[#0b2545] dark:text-white tabular-nums">
                            {masteredPct}%
                          </span>
                        </div>

                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-500 dark:text-slate-400">
                              {isAr ? 'إتقان الموديول' : 'SRS Mastery'}
                            </span>
                            <span className="font-mono font-bold text-[#0b2545] dark:text-white tabular-nums">
                              {srsStats.mastered}/{mod.totalCount}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            <span>
                              {isAr ? `مستحق: ${srsStats.due}` : `Due: ${srsStats.due}`}
                            </span>
                            {best !== undefined && (
                              <span className="font-semibold text-[#c2841a] dark:text-[#e2ac49]">
                                {isAr ? `أعلى نتيجة: ${best}%` : `Best: ${best}%`}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })() : (
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed pt-1 line-clamp-2">
                      {mod.previewSections.join(' · ')}
                    </p>
                  )}
                </div>

                {/* Action Footer */}
                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
                  {isUnlocked ? (
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => void openModule(mod, 'setup')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0b2545] dark:bg-[#c88a1e] hover:bg-[#081c36] dark:hover:bg-[#b07716] px-3 py-2.5 text-xs font-bold text-white transition-colors whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>{isAr ? 'ابدأ الاختبار' : 'Start Quiz'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void openModule(mod, 'review')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-2.5 text-xs font-bold text-[#0b2545] dark:text-slate-100 transition-colors whitespace-nowrap"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>{isAr ? 'المراجعة والبحث' : 'Study Mode'}</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (mod.standaloneProductId) {
                          onSubscribeProduct(mod.standaloneProductId);
                        }
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#0b2545] dark:border-[#c88a1e] text-[#0b2545] dark:text-[#f0c775] hover:bg-[#0b2545] hover:text-white dark:hover:bg-[#c88a1e] dark:hover:text-white px-4 py-2.5 text-xs font-bold transition-colors whitespace-nowrap"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>
                        {isAr
                          ? `اشترك (${formatEgp(modPrice, locale)})`
                          : `Unlock (${formatEgp(modPrice, locale)})`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          };

          const renderCompactSubjectRow = (mod: OfficialQBankModuleMeta) => {
            const isUnlocked = unlockedModuleIds.includes(mod.id);
            const modPrice = priceForProduct(mod.standaloneProductId, mod.defaultPriceEgp);
            return (
              <div
                key={mod.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4 px-5 bg-white dark:bg-slate-900"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-extrabold tracking-wider text-[#0b2545] dark:text-slate-200">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: mod.accentColor }}
                      />
                      {mod.code}
                    </span>
                    <h4 className="text-sm font-bold text-[#0b2545] dark:text-white truncate">
                      {isAr ? mod.nameAr : mod.nameEn}
                    </h4>
                  </div>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {formatCardStats(mod)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isUnlocked ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void openModule(mod, 'setup')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0b2545] dark:bg-[#c88a1e] hover:bg-[#081c36] dark:hover:bg-[#b07716] px-3.5 py-2 text-xs font-bold text-white transition-colors whitespace-nowrap"
                      >
                        <Play className="h-3 w-3" />
                        <span>{isAr ? 'ابدأ' : 'Quiz'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void openModule(mod, 'review')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-2 text-xs font-bold text-[#0b2545] dark:text-slate-100 transition-colors whitespace-nowrap"
                      >
                        <BookOpen className="h-3 w-3" />
                        <span>{isAr ? 'مراجعة' : 'Study'}</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (mod.standaloneProductId) onSubscribeProduct(mod.standaloneProductId);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#0b2545] dark:border-[#c88a1e] text-[#0b2545] dark:text-[#f0c775] hover:bg-[#0b2545] hover:text-white dark:hover:bg-[#c88a1e] dark:hover:text-white px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap font-mono tabular-nums"
                    >
                      <Lock className="h-3 w-3" />
                      <span>{formatEgp(modPrice, locale)}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          };

          return (
            <div className="space-y-12">
              {/* Year 2 Term 1 Section (3 Modules) */}
              {(yearFilter === 'all' || yearFilter === 2) && (
                <section className="space-y-5">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#c2841a] dark:text-[#e2ac49]">
                        {isAr ? 'الفرقة الثانية · الترم الأول' : 'Year 2 · Term 1'}
                      </p>
                      <h2 className="text-xl font-extrabold text-[#0b2545] dark:text-white">
                        {isAr ? '3 موديولات أساسية (RES · BLL · CVS)' : '3 Core Modules (RES · BLL · CVS)'}
                      </h2>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      {y2TotalCount.toLocaleString('en-US')} {isAr ? 'سؤال' : 'Questions'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
                    {y2Modules.map(renderModCard)}
                  </div>

                  {yearFilter === 2 && !allY2Unlocked && (
                    <div className="rounded-2xl border border-[#0b2545] bg-[#0b2545] text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                      <div className="space-y-1 max-w-2xl">
                        <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#f0c775]">
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>
                            {isAr ? 'باقة الفاينلز الشاملة · وفّر 50 ج.م' : 'Year 2 Complete Bundle · Save 50 EGP'}
                          </span>
                        </p>
                        <h3 className="text-lg font-extrabold text-white">
                          {isAr
                            ? 'الـ 3 موديولات + خطة الامتياز كاملة في باقة واحدة'
                            : 'All 3 Modules + Excellence Plan in one bundle'}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSubscribeProduct('prod_bundle_y2_s1_finals')}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#c88a1e] hover:bg-[#b07716] px-5 py-3 text-sm font-bold text-white transition-colors whitespace-nowrap shrink-0"
                      >
                        <span className="font-mono tabular-nums">
                          {isAr
                            ? `اشترك (${formatEgp(finalsBundlePrice, locale)})`
                            : `Get Bundle (${formatEgp(finalsBundlePrice, locale)})`}
                        </span>
                        <DirArrow className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </section>
              )}

              {/* Year 1 Term 1 Section (4 Core Modules + 2 Minor Subjects) */}
              {(yearFilter === 'all' || yearFilter === 1) && (
                <section className="space-y-5">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#0f4c5c] dark:text-[#5eead4]">
                        {isAr ? 'الفرقة الأولى · الترم الأول' : 'Year 1 · Term 1'}
                      </p>
                      <h2 className="text-xl font-extrabold text-[#0b2545] dark:text-white">
                        {isAr
                          ? '4 موديولات (BBS1 · BBS2 · PEC · IC) + مادتين فرعيتين'
                          : '4 Modules (BBS1 · BBS2 · PEC · IC) + 2 Minor Subjects'}
                      </h2>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      {y1TotalCount.toLocaleString('en-US')} {isAr ? 'سؤال' : 'Questions'}
                    </span>
                  </div>

                  {/* Clean 2x2 grid for Arabic legibility */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
                    {y1MainModules.map(renderModCard)}
                  </div>

                  {/* Compact horizontal rows for the 2 minor 15-Q subjects */}
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                    <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-950/60 text-xs font-bold text-slate-500 dark:text-slate-400">
                      {isAr ? 'المواد الفرعية (2)' : 'Minor Subjects (2)'}
                    </div>
                    {y1Subjects.map(renderCompactSubjectRow)}
                  </div>

                  {yearFilter === 1 && !allY1Unlocked && (
                    <div className="rounded-2xl border border-[#0f4c5c] bg-[#0f4c5c] text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                      <div className="space-y-1 max-w-2xl">
                        <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#f0c775]">
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>
                            {isAr ? 'باقة سنة أولى الشاملة · وفّر 90 ج.م' : 'Year 1 Complete Bundle · Save 90 EGP'}
                          </span>
                        </p>
                        <h3 className="text-lg font-extrabold text-white">
                          {isAr
                            ? 'كل الـ 4 موديولات + المادتين الفرعيتين (1,571 سؤال · 80 شريحة مصوّرة)'
                            : 'All 4 Modules + 2 Subjects (1,571 Q · 80 Visual Slides)'}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSubscribeProduct('prod_bundle_y1_s1_all')}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#c88a1e] hover:bg-[#b07716] px-5 py-3 text-sm font-bold text-white transition-colors whitespace-nowrap shrink-0"
                      >
                        <span className="font-mono tabular-nums">
                          {isAr
                            ? `اشترك (${formatEgp(y1BundlePrice, locale)})`
                            : `Get Bundle (${formatEgp(y1BundlePrice, locale)})`}
                        </span>
                        <DirArrow className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </section>
              )}

              {/* Compact 2-column Bundle Comparison ONLY when viewing All */}
              {yearFilter === 'all' && (!allY1Unlocked || !allY2Unlocked) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  {!allY2Unlocked && (
                    <div className="rounded-2xl border border-[#0b2545] bg-[#0b2545] text-white p-5 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-[#f0c775]">
                          {isAr ? 'باقة سنة ثانية الشاملة · وفّر 50 ج.م' : 'Year 2 Bundle · Save 50 EGP'}
                        </p>
                        <p className="text-sm font-extrabold truncate mt-0.5">
                          {isAr ? 'RES + BLL + CVS + خطة الامتياز' : 'RES + BLL + CVS + Study Plan'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSubscribeProduct('prod_bundle_y2_s1_finals')}
                        className="rounded-lg bg-[#c88a1e] hover:bg-[#b07716] px-4 py-2 text-xs font-bold font-mono tabular-nums text-white whitespace-nowrap shrink-0"
                      >
                        {formatEgp(finalsBundlePrice, locale)}
                      </button>
                    </div>
                  )}
                  {!allY1Unlocked && (
                    <div className="rounded-2xl border border-[#0f4c5c] bg-[#0f4c5c] text-white p-5 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-[#f0c775]">
                          {isAr ? 'باقة سنة أولى الشاملة · وفّر 90 ج.م' : 'Year 1 Bundle · Save 90 EGP'}
                        </p>
                        <p className="text-sm font-extrabold truncate mt-0.5">
                          {isAr ? '4 موديولات + مادتين (1,571 سؤال)' : '4 Modules + 2 Subjects (1,571 Q)'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSubscribeProduct('prod_bundle_y1_s1_all')}
                        className="rounded-lg bg-[#c88a1e] hover:bg-[#b07716] px-4 py-2 text-xs font-bold font-mono tabular-nums text-white whitespace-nowrap shrink-0"
                      >
                        {formatEgp(y1BundlePrice, locale)}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* Recent Cloud Attempts Summary (if any) */}
        {attempts.length > 0 && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#0b2545] dark:text-white">
              {isAr ? 'آخر محاولاتك المسجلة' : 'Your Recent Attempts'}
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {attempts.slice(0, 5).map((att) => {
                const pct =
                  att.totalCount > 0 ? Math.round((att.correctCount / att.totalCount) * 100) : 0;
                return (
                  <div
                    key={att.id}
                    className="py-2.5 flex items-center justify-between gap-4 text-xs"
                  >
                    <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {isAr ? att.examTitleAr || att.examTitleEn : att.examTitleEn || att.examTitleAr}
                    </div>
                    <div className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                      <span className="text-slate-500">
                        {att.correctCount}/{att.totalCount}
                      </span>
                      <span
                        className={`font-bold ${
                          pct >= 75
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : pct >= 50
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {pct}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ===========================================================================
  // VIEW 2: QUIZ SETUP
  // ===========================================================================
  if (view === 'setup' && activeMod) {
    const allSelected = selectedSections.size === moduleSections.length;
    const effectiveCount =
      questionLimit === 0
        ? setupFilteredPool.length
        : Math.min(questionLimit, setupFilteredPool.length);

    return (
      <div className="max-w-4xl mx-auto space-y-6 pb-20">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setView('home')}
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-[#0b2545] dark:hover:text-white"
          >
            {isAr ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
            <span>{isAr ? 'العودة لكل الموديولات' : 'Back to Modules'}</span>
          </button>
          <span
            className="font-mono text-xs font-extrabold px-2.5 py-1 rounded-md text-white"
            style={{ backgroundColor: activeMod.accentColor }}
          >
            {activeMod.code} · {loadedQuestions.length} {isAr ? 'سؤال' : 'Q'}
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-7">
          <div>
            <h1 className="text-2xl font-extrabold text-[#0b2545] dark:text-white">
              {isAr ? activeMod.nameAr : activeMod.nameEn}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {isAr
                ? 'خصص الأقسام، عدد الأسئلة، وطريقة التدريب (الاسترجاع النشط، الأسئلة الأهم، أو الامتحان الموقوت).'
                : 'Customize sections, question count, and study modes (Active Recall, High-Yield priority, or Timed Exam).'}
            </p>
          </div>

          {/* Laplace Exam Odds Priority Table (RES & CVS — verified across past papers) */}
          {activeLaplaceInfo && laplaceTopicCounts.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 overflow-hidden">
              <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => setShowLaplacePanel((v) => !v)}
                    className="text-xs font-extrabold text-[#0b2545] dark:text-white hover:underline underline-offset-4"
                  >
                    {isAr
                      ? `ترتيب المواضيع بالامتحانات (Laplace's rule of succession — ${activeLaplaceInfo.papersCount} أوراق)`
                      : `Exam Appearance Odds (Laplace's rule of succession — ${activeLaplaceInfo.papersCount} papers)`}
                  </button>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {isAr
                      ? 'الاحتمالات من أوراق سابقة فقط — ادرس المنهج كاملًا وابدأ بالأعلى أولًا. اضغط أي موضوع للتدريب المباشر.'
                      : 'Odds come from past papers only — study everything, top first. Click any topic for a focused drill.'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const highQs = loadedQuestions.filter(
                        (q) => getQuestionLaplaceTopic(activeMod.id, q)?.tier === 'high',
                      );
                      const pool = (mcqOnly ? highQs.filter((q) => q.type === 'mcq') : highQs);
                      const shuffled = shuffleOn ? shuffleArray(pool) : pool;
                      const chosen =
                        questionLimit > 0 && shuffled.length > questionLimit
                          ? shuffled.slice(0, questionLimit)
                          : shuffled;
                      void launchQuizSession({
                        items: chosen.map((q) => ({ modId: activeMod.id, q })),
                        titleAr: `${activeMod.code} · الأعلى احتمالًا (${activeLaplaceInfo.highOddsLabel})`,
                        titleEn: `${activeMod.code} · Top Odds Topics (${activeLaplaceInfo.highOddsLabel})`,
                        moduleId: activeMod.id,
                        timed: timedModeOn,
                        dailyReview: false,
                        mode: timedModeOn ? 'timed' : 'practice',
                      });
                    }}
                    className="rounded-lg bg-[#0b2545] dark:bg-[#c88a1e] hover:bg-[#081c36] dark:hover:bg-[#b07716] px-3 py-1.5 text-[11px] font-bold text-white transition-colors whitespace-nowrap"
                  >
                    {isAr
                      ? `تدرّب على الأعلى (${activeLaplaceInfo.highOddsLabel})`
                      : `Drill Top Tier (${activeLaplaceInfo.highOddsLabel})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLaplacePanel((v) => !v)}
                    className="text-[11px] font-semibold text-slate-500 hover:text-[#0b2545] dark:hover:text-white px-1.5"
                  >
                    {showLaplacePanel ? (isAr ? 'إخفاء' : 'Hide') : (isAr ? 'عرض' : 'Show')}
                  </button>
                </div>
              </div>

              {showLaplacePanel && (
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800/80 max-h-72 overflow-y-auto">
                  {laplaceTopicCounts.map(({ meta, questions: topicQs }) => {
                    const dot =
                      meta.tier === 'high' ? '🟢' : meta.tier === 'med' ? '🟡' : '🔴';
                    const trendGlyph = meta.trend === 'up' ? '↑' : '↓';
                    return (
                      <button
                        key={meta.key}
                        type="button"
                        onClick={() =>
                          startLaplaceTopicQuiz(meta.key, meta.labelAr, meta.labelEn)
                        }
                        className="w-full px-4 py-2.5 text-start hover:bg-white dark:hover:bg-slate-900 transition-colors flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-bold text-[#0b2545] dark:text-slate-100 truncate">
                          {dot} {isAr ? meta.labelAr : meta.labelEn}
                        </span>
                        <span className="flex items-center gap-3 font-mono tabular-nums text-[11px] shrink-0">
                          <span className="hidden sm:inline tracking-tighter text-[#0b2545] dark:text-[#e2ac49]">
                            {formatLaplaceBar(meta.oddsPct)}
                          </span>
                          <span className="font-extrabold text-[#0b2545] dark:text-white">
                            {meta.oddsPct}%
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {meta.k}/{meta.n} {trendGlyph}
                          </span>
                          <span className="text-slate-400">
                            ({topicQs.length})
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Sections Multi-Select */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <label className="text-xs font-bold text-[#0b2545] dark:text-slate-200 flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-[#c2841a]" />
                <span>{isAr ? 'الأقسام والمواد' : 'Sections & Subjects'}</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  if (allSelected) {
                    setSelectedSections(new Set());
                  } else {
                    setSelectedSections(new Set(moduleSections.map(([sec]) => sec)));
                  }
                }}
                className="text-xs font-semibold text-[#c2841a] dark:text-[#e2ac49] hover:underline"
              >
                {allSelected
                  ? isAr
                    ? 'إلغاء تحديد الكل'
                    : 'Clear All'
                  : isAr
                    ? 'تحديد الكل'
                    : 'Select All'}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {moduleSections.map(([sec, count]) => {
                const active = selectedSections.has(sec);
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => {
                      const next = new Set(selectedSections);
                      if (next.has(sec)) next.delete(sec);
                      else next.add(sec);
                      setSelectedSections(next);
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#0b2545] bg-[#0b2545] text-white dark:border-[#c88a1e] dark:bg-[#c88a1e]'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                    }`}
                  >
                    {sec}{' '}
                    <span className="font-mono opacity-80">({count})</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Student Pool Filter (All / Unseen / Due & Mistakes / Bookmarked) */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="block text-xs font-bold text-[#0b2545] dark:text-slate-200">
              {isAr ? 'حالة الأسئلة (فلتر التقدم الشخصي)' : 'Question Pool Status'}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  ['all', isAr ? 'كل الأسئلة' : 'All Questions', modulePoolCounts.all],
                  ['unseen', isAr ? 'جديدة لم تُحل' : 'Unseen Only', modulePoolCounts.unseen],
                  ['due', isAr ? 'أخطاء ومستحقة' : 'Missed & Due', modulePoolCounts.due],
                  ['bookmarked', isAr ? 'المحفوظة ⭐' : 'Bookmarked ⭐', modulePoolCounts.bookmarked],
                ] as Array<[SetupPoolMode, string, number]>
              ).map(([modeKey, label, count]) => (
                <button
                  key={modeKey}
                  type="button"
                  onClick={() => setSetupPoolMode(modeKey)}
                  className={`rounded-lg border py-2 px-2.5 text-xs font-bold transition-colors flex items-center justify-between gap-1.5 ${
                    setupPoolMode === modeKey
                      ? 'border-[#0b2545] bg-[#0b2545] text-white dark:border-[#c88a1e] dark:bg-[#c88a1e]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="truncate">{label}</span>
                  <span className="font-mono text-[11px] opacity-80 tabular-nums shrink-0">
                    {count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Count + High-Yield Focus Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="space-y-2.5">
              <label className="block text-xs font-bold text-[#0b2545] dark:text-slate-200">
                {isAr ? 'عدد الأسئلة في الجلسة' : 'Number of Questions'}
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[10, 20, 50, 0].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setQuestionLimit(n)}
                    className={`rounded-lg border py-2 text-xs font-bold font-mono transition-colors ${
                      questionLimit === n
                        ? 'border-[#0b2545] bg-[#0b2545] text-white dark:border-[#c88a1e] dark:bg-[#c88a1e]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {n === 0 ? (isAr ? 'الكل' : 'All') : n}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <label className="block text-xs font-bold text-[#0b2545] dark:text-slate-200">
                {isAr ? 'أولوية الأهمية (High-Yield)' : 'High-Yield Priority'}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['all', isAr ? 'الكل' : 'All'],
                    [
                      'imp_first',
                      activeLaplaceInfo
                        ? isAr
                          ? 'الأعلى أولًا'
                          : 'Top Odds First'
                        : isAr
                          ? '⭐ الأهم أولاً'
                          : '⭐ High First',
                    ],
                    [
                      'imp_only',
                      activeLaplaceInfo
                        ? isAr
                          ? `${activeLaplaceInfo.highOddsLabel} فقط`
                          : `${activeLaplaceInfo.highOddsLabel} Only`
                        : isAr
                          ? '⭐ الأهم فقط'
                          : '⭐ High Only',
                    ],
                  ] as Array<[ImportanceFilter, string]>
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setImpFilter(val)}
                    className={`rounded-lg border py-2 px-2 text-xs font-bold transition-colors ${
                      impFilter === val
                        ? 'border-[#c2841a] bg-[#c2841a]/12 text-[#9a650d] dark:text-[#f0c775]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Study Mode Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            {[
              {
                label: isAr ? 'ترتيب عشوائي للأسئلة' : 'Shuffle Questions',
                desc: isAr ? 'خلط ترتيب الأسئلة في كل جلسة' : 'Randomize order each session',
                checked: shuffleOn,
                toggle: () => setShuffleOn((v) => !v),
              },
              {
                label: isAr ? 'اختيار من متعدد (MCQ) فقط' : 'MCQ Only',
                desc: isAr ? 'إخفاء الأسئلة المقالية (MEQ) في هذه الجلسة' : 'Exclude essay (MEQ) items',
                checked: mcqOnly,
                toggle: () => setMcqOnly((v) => !v),
              },
              ...(modulePoolCounts.hasOspe
                ? [
                    {
                      label: isAr ? 'شرائح مصوّرة (OSPE/OSBE) فقط' : 'Visual OSPE / OSBE Slides Only',
                      desc: isAr
                        ? 'التدرّب على الأسئلة المصحوبة بصور وشرائح عملية فقط'
                        : 'Focus exclusively on image & practical slide questions',
                      checked: ospeOnly,
                      toggle: () => setOspeOnly((v) => !v),
                    },
                  ]
                : []),
              {
                label: isAr ? 'وضع الاسترجاع النشط (Active Recall)' : 'Active Recall Mode',
                desc: isAr
                  ? 'إخفاء الاختيارات حتى تفكّر في الإجابة أولاً لتثبيت أعمق'
                  : 'Hide options until you recall the answer first',
                checked: activeRecallOn,
                toggle: () => setActiveRecallOn((v) => !v),
              },
              {
                label: isAr ? 'امتحان موقوت (Timed Exam)' : 'Timed Exam Mode',
                desc: isAr ? 'مؤقت عد تنازلي (دقيقة لكل سؤال)' : 'Countdown timer (1 min/question)',
                checked: timedModeOn,
                toggle: () => setTimedModeOn((v) => !v),
              },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={opt.toggle}
                className={`rounded-xl border p-3.5 text-start transition-colors flex items-start justify-between gap-3 ${
                  opt.checked
                    ? 'border-[#0b2545] dark:border-[#c88a1e] bg-[#0b2545]/4 dark:bg-[#c88a1e]/10'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <div>
                  <div className="text-xs font-bold text-[#0b2545] dark:text-white">
                    {opt.label}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {opt.desc}
                  </div>
                </div>
                <div
                  className={`mt-0.5 h-5 w-5 rounded-md border flex items-center justify-center shrink-0 ${
                    opt.checked
                      ? 'border-[#0b2545] bg-[#0b2545] dark:border-[#c88a1e] dark:bg-[#c88a1e] text-white'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {opt.checked && <Check className="h-3.5 w-3.5" />}
                </div>
              </button>
            ))}
          </div>

          {/* Start CTAs */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span>
                {isAr
                  ? `المتاح حسب الفلتر: ${setupFilteredPool.length} سؤال`
                  : `Matching pool: ${setupFilteredPool.length} questions`}
              </span>
              {setupFilteredPool.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSections(new Set(moduleSections.map(([sec]) => sec)));
                    setSetupPoolMode('all');
                    setMcqOnly(false);
                    setOspeOnly(false);
                    setImpFilter('all');
                  }}
                  className="font-bold text-[#c2841a] dark:text-[#e2ac49] hover:underline"
                >
                  {isAr ? 'إعادة ضبط الفلاتر' : 'Reset Filters'}
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setView('review')}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-3 text-xs font-bold text-[#0b2545] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <BookOpen className="h-4 w-4" />
                <span>{isAr ? 'وضع المراجعة والشرح' : 'Study / Review Mode'}</span>
              </button>
              <button
                type="button"
                disabled={effectiveCount === 0}
                onClick={startConfiguredQuiz}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0b2545] dark:bg-[#c88a1e] hover:bg-[#081c36] dark:hover:bg-[#b07716] disabled:opacity-40 px-6 py-3 text-sm font-bold text-white transition-colors"
              >
                <Play className="h-4 w-4" />
                <span>
                  {isAr
                    ? `ابدأ الاختبار (${effectiveCount} سؤال)`
                    : `Start Quiz (${effectiveCount} Q)`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ===========================================================================
  // VIEW 3: INTERACTIVE QUIZ RUNNER (MCQ + MEQ + ACTIVE RECALL + WATERMARK)
  // ===========================================================================
  if (view === 'quiz' && currentItem) {
    const q = currentItem.q;
    const isMeq = q.type === 'meq';
    const imp = getQuestionImportance(currentItem.modId, q);
    const answeredCount = Object.keys(answersMap).length;
    const correctSoFar = Object.values(answersMap).filter((a) => a.correct).length;
    const progressPct = Math.round(((currentIdx + 1) / sessionItems.length) * 100);
    const hideMcqOptions = !isMeq && activeRecallOn && !recallRevealed && !currentAnswer;

    return (
      <div className="max-w-3xl mx-auto space-y-5 pb-20">
        {/* Quiz Top Bar */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setView(activeMod ? 'setup' : 'home')}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {isAr ? 'خروج' : 'Exit'}
              </button>
              <span className="text-xs font-bold text-[#0b2545] dark:text-white truncate">
                {isAr ? sessionTitleAr : sessionTitleEn}
              </span>
            </div>

            <div className="flex items-center gap-2.5 font-mono text-xs tabular-nums">
              {secondsLeft !== null && (
                <span
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold ${
                    secondsLeft < 60
                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                      : 'bg-slate-100 text-[#0b2545] dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  <Timer className="h-3.5 w-3.5" />
                  {formatTimer(secondsLeft)}
                </span>
              )}
              <button
                type="button"
                onClick={() => setShowQuestionMap((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors ${
                  showQuestionMap
                    ? 'border-[#0b2545] bg-[#0b2545] text-white dark:border-[#c88a1e] dark:bg-[#c88a1e]'
                    : 'border-slate-200 dark:border-slate-700 text-[#0b2545] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
                title={isAr ? 'خريطة الأسئلة والتنقل السريع' : 'Question Map'}
              >
                <Grid3X3 className="h-3.5 w-3.5" />
                <span>
                  {currentIdx + 1} / {sessionItems.length}
                </span>
              </button>
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                ✓ {correctSoFar}/{answeredCount}
              </span>
            </div>
          </div>

          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#c88a1e] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Interactive Question Navigator Drawer */}
          {showQuestionMap && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  {isAr ? 'اضغط رقم السؤال للانتقال إليه مباشرة:' : 'Tap any question number to jump:'}
                </span>
                <span className="font-mono tabular-nums">
                  {isAr
                    ? `محلول ${answeredCount} · متبقي ${sessionItems.length - answeredCount}`
                    : `Answered ${answeredCount} · Remaining ${sessionItems.length - answeredCount}`}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto py-0.5">
                {sessionItems.map((item, idx) => {
                  const ans = answersMap[idx];
                  const isCur = idx === currentIdx;
                  const isBookmarked = Boolean(bookmarksMap[buildSrsKey(item.modId, item.q.id)]);
                  let pillCls =
                    'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300';
                  if (ans?.correct) {
                    pillCls =
                      'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300';
                  } else if (ans && !ans.correct) {
                    pillCls =
                      'border-rose-400 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300';
                  }
                  return (
                    <button
                      key={`${item.modId}_${item.q.id}_${idx}`}
                      type="button"
                      onClick={() => jumpToQuestion(idx)}
                      className={`relative h-8 min-w-[2rem] px-1.5 rounded-lg border font-mono text-[11px] font-bold tabular-nums transition-colors ${pillCls} ${
                        isCur ? 'ring-2 ring-[#c88a1e] ring-offset-1 dark:ring-offset-slate-900' : ''
                      }`}
                    >
                      {idx + 1}
                      {isBookmarked && (
                        <span
                          aria-hidden="true"
                          className="absolute -top-1 -end-1 h-2 w-2 rounded-full bg-[#c88a1e]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Question Card with Anti-Piracy Watermark */}
        <div
          key={currentIdx}
          className="study-card-enter relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#fffdf9] dark:bg-[#0d1729] p-6 sm:p-8 space-y-6 select-none"
        >
          <WatermarkOverlay
            displayName={userDisplayName}
            uid={userUid}
            email={userEmail}
            sessionShortId={sessionShortId}
          />

          <div className="relative z-20 space-y-6">
            {/* Metadata Tags & Bookmark */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2.5 py-1 font-semibold text-slate-700 dark:text-slate-200">
                {q.sec || 'عام'}
              </span>
              <span
                className={`rounded-md px-2.5 py-1 font-bold font-mono ${
                  isMeq
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                    : q.ospe
                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                      : 'bg-[#0b2545]/10 text-[#0b2545] dark:bg-sky-950/50 dark:text-sky-300'
                }`}
              >
                {isMeq ? (isAr ? 'مقالي MEQ' : 'Essay MEQ') : q.ospe ? 'OSPE' : 'MCQ'}
              </span>
              {imp === 3 && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2 py-0.5 font-bold text-amber-700 dark:text-amber-300">
                  <Star className="h-3 w-3 fill-current" />
                  {isAr ? 'عالي الأهمية' : 'High-Yield'}
                </span>
              )}
              {(() => {
                const lt = getQuestionLaplaceTopic(currentItem.modId, q);
                if (!lt) return null;
                const dot = lt.tier === 'high' ? '🟢' : lt.tier === 'med' ? '🟡' : '🔴';
                return (
                  <span className="font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                    {dot} {lt.oddsPct}% ({lt.k}/{lt.n})
                  </span>
                );
              })()}
              <div className="ms-auto flex items-center gap-2">
                {q.src && <span className="text-[11px] text-slate-400">{q.src}</span>}
                {(() => {
                  const isBookmarked = Boolean(
                    bookmarksMap[buildSrsKey(currentItem.modId, q.id)],
                  );
                  return (
                    <button
                      type="button"
                      aria-pressed={isBookmarked}
                      onClick={() => handleToggleBookmark(currentItem.modId, q.id)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        isBookmarked
                          ? 'border-[#c2841a] bg-[#c2841a]/15 text-[#9a650d] dark:text-[#f0c775]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-[#0b2545] dark:hover:text-white'
                      }`}
                    >
                      <Bookmark
                        className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`}
                      />
                      <span>
                        {isBookmarked
                          ? isAr
                            ? 'محفوظ'
                            : 'Saved'
                          : isAr
                            ? 'حفظ'
                            : 'Save'}
                      </span>
                    </button>
                  );
                })()}
              </div>
            </div>

            {/* OSPE Slide Image (Calibrated Dark Medical Frame + Tap to Zoom) */}
            {q.img && (
              <button
                type="button"
                onClick={() => setZoomedImage({ src: q.img!, alt: q.q })}
                className="group relative block w-full overflow-hidden rounded-xl border border-slate-800 bg-[#060b14] p-2 sm:p-3 focus:outline-none focus:ring-2 focus:ring-[#c88a1e]"
                aria-label={isAr ? 'تكبير صورة السؤال' : 'Zoom question image'}
              >
                <img
                  src={q.img}
                  alt={q.q}
                  className="mx-auto max-h-80 w-full rounded-lg object-contain"
                />
                <span className="inline-flex items-center gap-1 rounded-lg bg-slate-900/90 border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-white absolute bottom-3 end-3 opacity-95 group-hover:opacity-100 transition-opacity">
                  <ZoomIn className="h-3.5 w-3.5 text-[#f0c775]" />
                  {isAr ? 'اضغط للتكبير' : 'Tap to zoom'}
                </span>
              </button>
            )}

            {/* Stem (Medical questions are English, LTR aligned cleanly) */}
            <div
              dir="ltr"
              className="text-base sm:text-lg font-bold text-[#0b2545] dark:text-white leading-relaxed whitespace-pre-line text-left"
            >
              {q.q}
            </div>

            {/* MCQ Flow */}
            {!isMeq && (
              <div className="space-y-3">
                {hideMcqOptions ? (
                  <div className="rounded-xl border border-dashed border-[#c88a1e]/60 bg-amber-50/50 dark:bg-amber-950/20 p-5 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#9a650d] dark:text-[#f0c775]">
                      <Brain className="h-4 w-4" />
                      <span>
                        {isAr
                          ? 'وضع الاسترجاع النشط — حاول استدعاء الإجابة من ذاكرتك أولاً'
                          : 'Active Recall — Try recalling the answer before seeing options'}
                      </span>
                    </div>
                    <textarea
                      rows={2}
                      value={recallDraft}
                      onChange={(e) => setRecallDraft(e.target.value)}
                      placeholder={
                        isAr ? 'اكتب توقعك هنا (اختياري)...' : 'Type your recall note (optional)...'
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setRecallRevealed(true)}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#0b2545] dark:bg-[#c88a1e] px-4 py-2.5 text-xs font-bold text-white hover:opacity-90"
                    >
                      <Eye className="h-4 w-4" />
                      <span>{isAr ? 'إظهار الاختيارات' : 'Reveal Options'}</span>
                    </button>
                  </div>
                ) : (
                  <div dir="ltr" className="space-y-2.5">
                    {(q.o || []).map((opt, idx) => {
                      const isCorrectOpt =
                        opt.l.toUpperCase() === (q.a || '').toUpperCase();
                      const isChosen =
                        currentAnswer?.chosen?.toUpperCase() === opt.l.toUpperCase();

                      let styleClass =
                        'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 hover:border-[#0b2545] dark:hover:border-[#c88a1e] text-slate-800 dark:text-slate-100';
                      if (currentAnswer) {
                        if (isCorrectOpt) {
                          styleClass =
                            'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100';
                        } else if (isChosen && !isCorrectOpt) {
                          styleClass =
                            'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-950 dark:text-rose-100';
                        } else {
                          styleClass =
                            'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 text-slate-400';
                        }
                      }

                      return (
                        <button
                          key={opt.l}
                          type="button"
                          disabled={Boolean(currentAnswer)}
                          onClick={() => handleAnswerMcq(opt.l)}
                          className={`w-full rounded-xl border-2 px-4 py-3.5 text-left transition-all flex items-start gap-3 ${styleClass}`}
                        >
                          <span className="mt-0.5 flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-xs font-extrabold text-[#0b2545] dark:text-slate-200 shrink-0">
                            {opt.l}
                          </span>
                          <span className="flex-1 text-sm sm:text-base font-medium leading-snug">
                            {opt.t}
                          </span>
                          {!currentAnswer && (
                            <span className="hidden sm:inline font-mono text-[11px] text-slate-400 shrink-0">
                              [{idx + 1}]
                            </span>
                          )}
                          {currentAnswer && isCorrectOpt && (
                            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          )}
                          {currentAnswer && isChosen && !isCorrectOpt && (
                            <XCircle className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Instant Arabic Explanation + SRS Timing */}
                {currentAnswer && (
                  <div
                    className={`rounded-xl border p-4 space-y-2 ${
                      currentAnswer.correct
                        ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/80 dark:bg-emerald-950/30'
                        : 'border-rose-200 dark:border-rose-900 bg-rose-50/80 dark:bg-rose-950/30'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                      <span
                        className={
                          currentAnswer.correct
                            ? 'text-emerald-800 dark:text-emerald-300'
                            : 'text-rose-800 dark:text-rose-300'
                        }
                      >
                        {currentAnswer.correct
                          ? isAr
                            ? 'إجابة صحيحة! أحسنت'
                            : 'Correct Answer!'
                          : isAr
                            ? `إجابة غير صحيحة — الإجابة الصحيحة هي (${q.a})`
                            : `Incorrect — Correct option is (${q.a})`}
                      </span>
                      <span className="font-normal text-slate-600 dark:text-slate-400">
                        {currentAnswer.nextReviewText}
                      </span>
                    </div>
                    {q.e && (
                      <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed pt-1 border-t border-black/5 dark:border-white/10">
                        {q.e}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* MEQ (Essay) Flow */}
            {isMeq && (
              <div className="space-y-4">
                <textarea
                  rows={3}
                  value={recallDraft}
                  onChange={(e) => setRecallDraft(e.target.value)}
                  disabled={Boolean(currentAnswer)}
                  placeholder={
                    isAr
                      ? 'اكتب نقاط إجابتك هنا للتدريب (اختياري) ثم اعرض نموذج الإجابة...'
                      : 'Draft your key points here (optional), then reveal the model answer...'
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-3 text-sm text-slate-900 dark:text-slate-100"
                />

                {!meqRevealed && !currentAnswer ? (
                  <button
                    type="button"
                    onClick={() => setMeqRevealed(true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0b2545] dark:bg-[#c88a1e] px-5 py-3 text-xs font-bold text-white hover:opacity-90"
                  >
                    <Eye className="h-4 w-4" />
                    <span>{isAr ? 'إظهار نموذج الإجابة' : 'Reveal Model Answer'}</span>
                  </button>
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 p-5 space-y-2">
                      <p className="text-xs font-bold text-[#9a650d] dark:text-[#f0c775]">
                        {isAr ? 'نموذج الإجابة المعتمد:' : 'Model Answer:'}
                      </p>
                      <div
                        dir="ltr"
                        className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-line text-left"
                      >
                        {q.ans}
                      </div>
                    </div>

                    {!currentAnswer ? (
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handleGradeMeq(true)}
                          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-3 text-xs font-bold text-white transition-colors"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>{isAr ? 'عرفت أجاوب صح' : 'I Got It Right'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleGradeMeq(false)}
                          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-3 text-xs font-bold text-white transition-colors"
                        >
                          <RotateCcw className="h-4 w-4" />
                          <span>{isAr ? 'محتاج مراجعة تاني' : 'Needs Review'}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <span>
                          {currentAnswer.correct
                            ? isAr
                              ? '✓ تم التقييم: متقن'
                              : '✓ Self-graded: Good'
                            : isAr
                              ? '↻ تم إضافته لمراجعة التكرار المتباعد'
                              : '↻ Scheduled for quick SRS review'}
                        </span>
                        <span>{currentAnswer.nextReviewText}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Footer Navigation */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => jumpToQuestion(currentIdx - 1)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {t.prevQuestion}
              </button>

              {currentAnswer ? (
                <button
                  type="button"
                  onClick={goToNextQuestion}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0b2545] dark:bg-[#c88a1e] hover:bg-[#081c36] dark:hover:bg-[#b07716] px-6 py-2.5 text-xs font-bold text-white transition-colors"
                >
                  <span>
                    {currentIdx + 1 < sessionItems.length
                      ? isAr
                        ? 'السؤال التالي'
                        : 'Next Question'
                      : isAr
                        ? 'عرض النتيجة النهائية'
                        : 'View Final Results'}
                  </span>
                  <DirArrow className="h-4 w-4" />
                </button>
              ) : (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void finishSession(answersMap)}
                    className="text-xs font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {isAr ? 'إنهاء الجلسة الآن' : 'Finish Early'}
                  </button>
                  {currentIdx + 1 < sessionItems.length && (
                    <button
                      type="button"
                      onClick={() => jumpToQuestion(currentIdx + 1)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-bold text-[#0b2545] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                      <span>{isAr ? 'تخطي' : 'Skip'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {zoomedImage && (
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setZoomedImage(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-xs"
          >
            <button
              type="button"
              onClick={() => setZoomedImage(null)}
              aria-label={isAr ? 'إغلاق الصورة' : 'Close image'}
              className="absolute top-4 end-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={zoomedImage.src}
              alt={zoomedImage.alt}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[88vh] max-w-[94vw] rounded-xl bg-white object-contain shadow-2xl"
            />
          </div>
        )}
      </div>
    );
  }

  // ===========================================================================
  // VIEW 4: RESULTS & MISTAKE REVIEW
  // ===========================================================================
  if (view === 'result') {
    const total = sessionItems.length;
    const correctCount = Object.values(answersMap).filter((a) => a.correct).length;
    const pct = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const missedItems = sessionItems
      .map((item, idx) => ({ item, ans: answersMap[idx] }))
      .filter(({ ans }) => !ans || !ans.correct);

    const feedbackMsg =
      pct >= 90
        ? isAr
          ? 'ممتاز جدًا! مستوى امتياز حقيقي — استمر.'
          : 'Outstanding! True honors-level mastery.'
        : pct >= 75
          ? isAr
            ? 'أداء قوي جدًا! راجع الأخطاء البسيطة لتصل لـ 100%.'
            : 'Strong performance! Review the few missed items.'
          : pct >= 50
            ? isAr
              ? 'بداية جيدة — الأخطاء دي اتسجلت في مراجعة اليوم عشان تثبتها.'
              : 'Good start — missed items are now queued in Daily Review.'
            : isAr
              ? 'محتاج تركيز أكتر على القسم ده — راجع الشرح وجرب تاني.'
              : 'Needs more focus — review explanations below and retry.';

    return (
      <div className="max-w-3xl mx-auto space-y-6 pb-20">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-5">
          <div className="inline-flex h-24 w-24 items-center justify-center rounded-full border-4 border-[#c88a1e] bg-[#0b2545] text-white font-mono text-3xl font-extrabold tabular-nums">
            {pct}%
          </div>
          <div>
            <h2 className="text-2xl font-extrabold text-[#0b2545] dark:text-white">
              {isAr ? 'نتيجة الجلسة' : 'Session Results'}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{feedbackMsg}</p>
          </div>

          <div className="flex items-center justify-center gap-6 font-mono text-sm tabular-nums">
            <span className="text-emerald-600 dark:text-emerald-400 font-bold">
              ✓ {correctCount} {isAr ? 'صح' : 'Correct'}
            </span>
            <span className="text-rose-600 dark:text-rose-400 font-bold">
              ✕ {missedItems.length} {isAr ? 'محتاج مراجعة' : 'Missed'}
            </span>
            <span className="text-slate-500">
              {total} {isAr ? 'إجمالي' : 'Total'}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {missedItems.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  void launchQuizSession({
                    items: missedItems.map((m) => m.item),
                    titleAr: `مراجعة أخطاء — ${sessionTitleAr}`,
                    titleEn: `Retry Missed — ${sessionTitleEn}`,
                    moduleId: activeMod?.id ?? 'mod_res',
                    timed: false,
                    dailyReview: false,
                    mode: 'review_incorrect',
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl bg-[#c88a1e] hover:bg-[#b07716] px-5 py-2.5 text-xs font-bold text-white"
              >
                <RotateCcw className="h-4 w-4" />
                <span>
                  {isAr
                    ? `أعد التدرب على الأخطاء (${missedItems.length})`
                    : `Retry Missed (${missedItems.length})`}
                </span>
              </button>
            )}
            {activeMod && (
              <button
                type="button"
                onClick={() => setView('setup')}
                className="rounded-xl bg-[#0b2545] hover:bg-[#081c36] px-5 py-2.5 text-xs font-bold text-white"
              >
                {isAr ? 'جلسة جديدة في الموديول' : 'New Session'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setView('home')}
              className="rounded-xl border border-slate-300 dark:border-slate-700 px-5 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {isAr ? 'العودة لكل الموديولات' : 'Back to Modules'}
            </button>
          </div>
        </div>

        {/* Missed Questions Detailed Review */}
        {missedItems.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-sm font-extrabold text-[#0b2545] dark:text-white">
              {isAr
                ? `مراجعة الأسئلة التي أخطأت فيها (${missedItems.length})`
                : `Review Missed Questions (${missedItems.length})`}
            </h3>
            {missedItems.map(({ item, ans }) => {
              const q = item.q;
              const correctOpt = q.o?.find(
                (o) => o.l.toUpperCase() === (q.a || '').toUpperCase(),
              );
              return (
                <div
                  key={`${item.modId}_${q.id}`}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-semibold">{q.sec}</span>
                    <span className="font-mono">{q.ospe ? 'OSPE' : q.type.toUpperCase()}</span>
                  </div>
                  {q.img && (
                    <button
                      type="button"
                      onClick={() => setZoomedImage({ src: q.img!, alt: q.q })}
                      className="block w-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <img
                        src={q.img}
                        alt={q.q}
                        className="mx-auto max-h-60 w-full object-contain"
                      />
                    </button>
                  )}
                  <p dir="ltr" className="text-sm font-bold text-[#0b2545] dark:text-white text-left">
                    {q.q}
                  </p>
                  {q.type === 'mcq' ? (
                    <div className="space-y-1.5 text-xs">
                      {ans?.chosen && (
                        <p className="text-rose-600 dark:text-rose-400 font-semibold">
                          {isAr ? `اختيارك: (${ans.chosen})` : `Your choice: (${ans.chosen})`}
                        </p>
                      )}
                      <p dir="ltr" className="text-emerald-700 dark:text-emerald-400 font-bold text-left">
                        ✓ ({q.a}) {correctOpt?.t}
                      </p>
                      {q.e && (
                        <p className="pt-2 border-t border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300 leading-relaxed">
                          {q.e}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div
                      dir="ltr"
                      className="rounded-lg bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-slate-800 dark:text-slate-200 whitespace-pre-line text-left"
                    >
                      {q.ans}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {zoomedImage && (
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setZoomedImage(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-xs"
          >
            <button
              type="button"
              onClick={() => setZoomedImage(null)}
              aria-label={isAr ? 'إغلاق الصورة' : 'Close image'}
              className="absolute top-4 end-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={zoomedImage.src}
              alt={zoomedImage.alt}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[88vh] max-w-[94vw] rounded-xl bg-white object-contain shadow-2xl"
            />
          </div>
        )}
      </div>
    );
  }

  // ===========================================================================
  // VIEW 5: FULL REVIEW / STUDY MODE (SEARCH + SECTION FILTER + WATERMARK)
  // ===========================================================================
  if (view === 'review' && activeMod) {
    const visibleItems = reviewFiltered.slice(0, reviewVisibleCount);

    return (
      <div className="space-y-6 pb-20">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setView('home')}
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-[#0b2545] dark:hover:text-white"
          >
            {isAr ? <ArrowRight className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
            <span>{isAr ? 'العودة لكل الموديولات' : 'Back to Modules'}</span>
          </button>
          <button
            type="button"
            onClick={() => setView('setup')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b2545] dark:bg-[#c88a1e] px-4 py-2 text-xs font-bold text-white"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{isAr ? 'ابدأ اختبار في هذا الموديول' : 'Start Quiz'}</span>
          </button>
        </div>

        {/* Sticky Filter Bar */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-xl font-extrabold text-[#0b2545] dark:text-white">
                {isAr ? `وضع المراجعة — ${activeMod.nameAr}` : `Study Mode — ${activeMod.nameEn}`}
              </h1>
              <p className="text-xs text-slate-500">
                {isAr
                  ? `عرض ${visibleItems.length} من أصل ${reviewFiltered.length} سؤال مطابق`
                  : `Showing ${visibleItems.length} of ${reviewFiltered.length} matching questions`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setReviewBookmarksOnly((v) => !v);
                    setReviewVisibleCount(40);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                    reviewBookmarksOnly
                      ? 'border-[#c2841a] bg-[#c2841a] text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Bookmark className={`h-3.5 w-3.5 ${reviewBookmarksOnly ? 'fill-current' : ''}`} />
                  <span>{isAr ? 'المحفوظة فقط' : 'Saved Only'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHideAnswersInStudy((v) => !v);
                    setRevealedStudyIds(new Set());
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                    hideAnswersInStudy
                      ? 'border-[#0b2545] bg-[#0b2545] text-white dark:border-[#c88a1e] dark:bg-[#c88a1e]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {hideAnswersInStudy ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  <span>
                    {hideAnswersInStudy
                      ? isAr
                        ? 'وضع الاختبار الذاتي (الحلول مخفية)'
                        : 'Self-Test: Answers Hidden'
                      : isAr
                        ? 'إخفاء الحلول للمذاكرة'
                        : 'Hide Answers (Self-Test)'}
                  </span>
                </button>
              </div>
            </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5 relative">
              <Search className="h-4 w-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
              <input
                type="text"
                value={reviewSearch}
                onChange={(e) => {
                  setReviewSearch(e.target.value);
                  setReviewVisibleCount(40);
                }}
                placeholder={isAr ? 'ابحث في نص السؤال أو الشرح...' : 'Search stems or rationales...'}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 ps-9 pe-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="md:col-span-3">
              <select
                value={reviewSection}
                onChange={(e) => {
                  setReviewSection(e.target.value);
                  setReviewVisibleCount(40);
                }}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="ALL">
                  {isAr ? `كل الأقسام (${loadedQuestions.length})` : `All Sections (${loadedQuestions.length})`}
                </option>
                {moduleSections.map(([sec, count]) => (
                  <option key={sec} value={sec}>
                    {sec} ({count})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={reviewTypeFilter}
                onChange={(e) => setReviewTypeFilter(e.target.value as 'all' | 'mcq' | 'meq')}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="all">{isAr ? 'MCQ + مقالي' : 'MCQ + MEQ'}</option>
                <option value="mcq">MCQ</option>
                <option value="meq">{isAr ? 'مقالي MEQ' : 'MEQ Only'}</option>
              </select>
            </div>

            <div className="md:col-span-2">
              {activeLaplaceInfo ? (
                <select
                  value={reviewLaplaceTier}
                  onChange={(e) => {
                    setReviewLaplaceTier(e.target.value as 'all' | LaplaceTier);
                    setReviewVisibleCount(40);
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  <option value="all">{isAr ? 'كل الاحتمالات' : 'All Odds'}</option>
                  <option value="high">
                    {isAr
                      ? `🟢 أعلى (${activeLaplaceInfo.highOddsLabel})`
                      : `🟢 High (${activeLaplaceInfo.highOddsLabel})`}
                  </option>
                  <option value="med">
                    {isAr
                      ? `🟡 متوسط (${activeLaplaceInfo.medOddsLabel})`
                      : `🟡 Med (${activeLaplaceInfo.medOddsLabel})`}
                  </option>
                  <option value="low">
                    {isAr
                      ? `🔴 أقل (${activeLaplaceInfo.lowOddsLabel})`
                      : `🔴 Low (${activeLaplaceInfo.lowOddsLabel})`}
                  </option>
                </select>
              ) : (
                <button
                  type="button"
                  onClick={() => setReviewHighYieldOnly((v) => !v)}
                  className={`w-full rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                    reviewHighYieldOnly
                      ? 'border-[#c2841a] bg-[#c2841a] text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {isAr ? '⭐ الأهم فقط' : '⭐ High-Yield'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Watermarked Review Cards List */}
        <div className="relative space-y-4 select-none">
          <WatermarkOverlay
            displayName={userDisplayName}
            uid={userUid}
            email={userEmail}
            sessionShortId={sessionShortId}
          />
          <div className="relative z-20 space-y-4">
            {visibleItems.length === 0 && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#fffdf9] dark:bg-[#0d1729] p-10 text-center space-y-3">
                <p className="text-sm font-bold text-[#0b2545] dark:text-white">
                  {isAr ? 'لا توجد أسئلة مطابقة لهذا البحث أو الفلتر.' : 'No questions match your current filters.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setReviewSearch('');
                    setReviewSection('ALL');
                    setReviewTypeFilter('all');
                    setReviewHighYieldOnly(false);
                    setReviewBookmarksOnly(false);
                    setReviewLaplaceTier('all');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b2545] dark:bg-[#c88a1e] px-4 py-2 text-xs font-bold text-white"
                >
                  {isAr ? 'عرض كل الأسئلة' : 'Clear Filters'}
                </button>
              </div>
            )}

            {visibleItems.map((q) => {
              const imp = getQuestionImportance(activeMod.id, q);
              const isBookmarked = Boolean(bookmarksMap[buildSrsKey(activeMod.id, q.id)]);
              const showAnswer = !hideAnswersInStudy || revealedStudyIds.has(q.id);
              return (
                <div
                  key={q.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#fffdf9] dark:bg-[#0d1729] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono text-slate-400">#{q.id}</span>
                    <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-semibold text-slate-600 dark:text-slate-300">
                      {q.sec || 'عام'}
                    </span>
                    {q.ospe && (
                      <span className="rounded-md bg-rose-100 dark:bg-rose-950/50 px-2 py-0.5 font-mono font-bold text-rose-800 dark:text-rose-300">
                        OSPE
                      </span>
                    )}
                    {imp === 3 && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 font-bold text-amber-700 dark:text-amber-300">
                        <Star className="h-3 w-3 fill-current" />
                        {isAr ? 'عالي الأهمية' : 'High-Yield'}
                      </span>
                    )}
                    {(() => {
                      const lt = getQuestionLaplaceTopic(activeMod.id, q);
                      if (!lt) return null;
                      const dot = lt.tier === 'high' ? '🟢' : lt.tier === 'med' ? '🟡' : '🔴';
                      return (
                        <span className="font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                          {dot} {lt.oddsPct}% · {lt.k}/{lt.n}
                        </span>
                      );
                    })()}
                    <button
                      type="button"
                      aria-pressed={isBookmarked}
                      onClick={() => handleToggleBookmark(activeMod.id, q.id)}
                      className={`ms-auto inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold transition-colors ${
                        isBookmarked
                          ? 'border-[#c2841a] bg-[#c2841a]/15 text-[#9a650d] dark:text-[#f0c775]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-[#0b2545] dark:hover:text-white'
                      }`}
                    >
                      <Bookmark className={`h-3 w-3 ${isBookmarked ? 'fill-current' : ''}`} />
                      <span>{isBookmarked ? (isAr ? 'محفوظ' : 'Saved') : (isAr ? 'حفظ' : 'Save')}</span>
                    </button>
                  </div>

                  {q.img && (
                    <button
                      type="button"
                      onClick={() => setZoomedImage({ src: q.img!, alt: q.q })}
                      className="group relative block w-full overflow-hidden rounded-xl border border-slate-800 bg-[#060b14] p-2 focus:outline-none focus:ring-2 focus:ring-[#c88a1e]"
                    >
                      <img
                        src={q.img}
                        alt={q.q}
                        loading="lazy"
                        className="mx-auto max-h-64 w-full rounded-lg object-contain"
                      />
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-900/90 border border-white/15 px-2 py-0.5 text-[11px] font-semibold text-white absolute bottom-3 end-3 opacity-95 group-hover:opacity-100 transition-opacity">
                        <ZoomIn className="h-3 w-3 text-[#f0c775]" />
                        {isAr ? 'تكبير' : 'Zoom'}
                      </span>
                    </button>
                  )}

                  <p
                    dir="ltr"
                    className="text-sm sm:text-base font-bold text-[#0b2545] dark:text-white leading-relaxed text-left whitespace-pre-line"
                  >
                    {q.q}
                  </p>

                  {q.type === 'mcq' ? (
                    <div className="space-y-2">
                      <div dir="ltr" className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(q.o || []).map((opt) => {
                          const isAns = showAnswer && opt.l.toUpperCase() === (q.a || '').toUpperCase();
                          return (
                            <div
                              key={opt.l}
                              onClick={() => {
                                if (!showAnswer) {
                                  setRevealedStudyIds((prev) => new Set(prev).add(q.id));
                                }
                              }}
                              className={`rounded-lg border px-3 py-2 text-xs text-left transition-colors ${
                                !showAnswer ? 'cursor-pointer hover:border-[#0b2545] dark:hover:border-[#c88a1e]' : ''
                              } ${
                                isAns
                                  ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 font-bold text-emerald-900 dark:text-emerald-200'
                                  : 'border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              <span className="font-mono font-bold me-1.5">{opt.l}.</span>
                              {opt.t}
                            </div>
                          );
                        })}
                      </div>
                      {!showAnswer ? (
                        <button
                          type="button"
                          onClick={() => setRevealedStudyIds((prev) => new Set(prev).add(q.id))}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-bold text-[#0b2545] dark:text-[#f0c775] hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{isAr ? 'إظهار الحل والشرح' : 'Reveal Answer & Rationale'}</span>
                        </button>
                      ) : (
                        q.e && (
                          <div className="rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 px-3.5 py-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                            <span className="font-bold text-[#0b2545] dark:text-[#e2ac49] me-1">
                              {isAr ? 'الشرح:' : 'Rationale:'}
                            </span>
                            {q.e}
                          </div>
                        )
                      )}
                    </div>
                  ) : !showAnswer ? (
                    <button
                      type="button"
                      onClick={() => setRevealedStudyIds((prev) => new Set(prev).add(q.id))}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-bold text-[#0b2545] dark:text-[#f0c775] hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>{isAr ? 'إظهار نموذج الإجابة' : 'Reveal Model Answer'}</span>
                    </button>
                  ) : (
                    <div
                      dir="ltr"
                      className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/25 p-4 text-xs sm:text-sm text-slate-800 dark:text-slate-200 whitespace-pre-line text-left leading-relaxed"
                    >
                      {q.ans}
                    </div>
                  )}
                </div>
              );
            })}

            {reviewVisibleCount < reviewFiltered.length && (
              <div className="text-center pt-2">
                <button
                  type="button"
                  onClick={() => setReviewVisibleCount((c) => c + 50)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-6 py-2.5 text-xs font-bold text-[#0b2545] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {isAr
                    ? `عرض 50 سؤالًا إضافيًا (المتبقي ${reviewFiltered.length - reviewVisibleCount})`
                    : `Load 50 More (${reviewFiltered.length - reviewVisibleCount} remaining)`}
                </button>
              </div>
            )}
          </div>
        </div>

        {zoomedImage && (
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setZoomedImage(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-xs"
          >
            <button
              type="button"
              onClick={() => setZoomedImage(null)}
              aria-label={isAr ? 'إغلاق الصورة' : 'Close image'}
              className="absolute top-4 end-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={zoomedImage.src}
              alt={zoomedImage.alt}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[88vh] max-w-[94vw] rounded-xl bg-white object-contain shadow-2xl"
            />
          </div>
        )}
      </div>
    );
  }

  return null;
};
