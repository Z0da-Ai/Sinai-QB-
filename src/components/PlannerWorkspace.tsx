import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  Clock,
  LayoutGrid,
  List,
  Lock,
  Search,
  Target,
  X,
} from 'lucide-react';
import type {
  AcademicPlan,
  Faculty,
  Locale,
  ModuleItem,
  PlanDay,
  PlanTask,
  PlanVersion,
  Product,
} from '../types/domain.ts';
import { getCopy } from '../lib/i18n.ts';
import { formatEgp } from '../lib/securityLogic.ts';
import { getProductPlanId } from '../services/platformService.ts';
import {
  groupFacultiesByInstitution,
  normalizeInstitutionKey,
} from '../lib/institutionRegistry.ts';
import {
  ARISH_MED_Y2_S1_EXAMS,
  ARISH_MED_Y2_S1_PLAN_META,
  ARISH_MED_Y2_S1_TASK_META,
  type ArishExamMilestone,
} from '../data/arishMedY2S1Plan.ts';
import {
  getGrade9PlanBundle,
  type Grade9ExamMilestone,
} from '../data/grade9Plans.ts';

interface PlannerWorkspaceProps {
  locale: Locale;
  unlockedPlanIds: string[];
  products: Product[];
  loading: boolean;
  faculties: Faculty[];
  availablePlans: AcademicPlan[];
  plan: AcademicPlan | null;
  versions: PlanVersion[];
  modules: ModuleItem[];
  days: PlanDay[];
  tasks: PlanTask[];
  progressMap: Record<string, boolean>;
  onSelectPlan: (planId: string) => void;
  onToggleTask: (stableTaskKey: string, nextValue: boolean) => Promise<void>;
  onSubscribePlan: (planId: string) => void;
}

function getPlanShortLabel(plan: AcademicPlan, locale: Locale): string {
  const labels: Record<string, { en: string; ar: string }> = {
    plan_y2_s1: { en: 'Arish Med · Y2 T1', ar: 'تانية طب العريش · ترم 1' },
    plan_prep3_t1: { en: '3rd Prep · Gen T1', ar: 'تالتة إعدادي عام · ترم 1' },
    plan_prep3_lang_t1: { en: '3rd Prep · Lang T1', ar: 'تالتة إعدادي لغات · ترم 1' },
  };
  const match = labels[plan.id];
  if (match) return locale === 'ar' ? match.ar : match.en;
  return locale === 'ar' ? plan.titleAr : plan.titleEn;
}

function getTaskTypeLabel(taskType: PlanTask['taskType'], locale: Locale): string {
  if (locale === 'ar') {
    switch (taskType) {
      case 'lecture':
        return 'مذاكرة نظري';
      case 'practical':
        return 'عملي وتطبيق';
      case 'review':
        return 'مراجعة';
      case 'exam':
        return 'امتحان رسمي';
    }
  }
  switch (taskType) {
    case 'lecture':
      return 'Theory Study';
    case 'practical':
      return 'Practical / Lab';
    case 'review':
      return 'Revision';
    case 'exam':
      return 'Official Exam';
  }
}

function formatStudyDate(
  isoDate: string,
  locale: Locale,
  opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' },
): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
  return dt.toLocaleDateString(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    ...opts,
    timeZone: 'UTC',
  });
}

function daysBetweenIso(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00Z`).getTime();
  const b = new Date(`${toIso}T00:00:00Z`).getTime();
  return Math.ceil((b - a) / 86_400_000);
}

function stripSubjectPrefix(title: string, subject?: string): string {
  if (!subject) return title;
  const dashPrefix = `${subject} — `;
  if (title.startsWith(dashPrefix)) return title.slice(dashPrefix.length);
  const colonPrefix = `${subject}: `;
  if (title.startsWith(colonPrefix)) return title.slice(colonPrefix.length);
  return title;
}

export const PlannerWorkspace: React.FC<PlannerWorkspaceProps> = ({
  locale,
  unlockedPlanIds,
  products,
  loading,
  faculties,
  availablePlans,
  plan,
  versions,
  modules,
  days,
  tasks,
  progressMap,
  onSelectPlan,
  onToggleTask,
  onSubscribePlan,
}) => {
  const t = getCopy(locale);
  const isAr = locale === 'ar';

  const unlockedSet = useMemo(() => new Set(unlockedPlanIds), [unlockedPlanIds]);
  const hasAnyUnlocked = unlockedPlanIds.length > 0;
  const activePlanId = plan?.id ?? availablePlans[0]?.id ?? '';
  const isCurrentPlanUnlocked = Boolean(activePlanId && unlockedSet.has(activePlanId));

  const productByPlanId = useMemo(() => {
    const map: Record<string, Product> = {};
    for (const pr of products) {
      const pid = getProductPlanId(pr);
      if (pid) map[pid] = pr;
    }
    return map;
  }, [products]);

  const [moduleFilter, setModuleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed' | 'overdue'>('all');
  const [selectedExam, setSelectedExam] = useState<ArishExamMilestone | null>(null);
  const [selectedG9Exam, setSelectedG9Exam] = useState<Grade9ExamMilestone | null>(null);
  const [expandedTasks, setExpandedTasks] = useState<Record<string, boolean>>({});
  const [subtaskMap, setSubtaskMap] = useState<Record<string, Record<number, boolean>>>({});
  const [onlyExams, setOnlyExams] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [institutionFilter, setInstitutionFilter] = useState<string>('all');
  const [facultyFilter, setFacultyFilter] = useState<string>('all');
  const [togglingDayDate, setTogglingDayDate] = useState<string | null>(null);

  const scheduleTopRef = useRef<HTMLDivElement | null>(null);
  const todayIso = new Date().toISOString().slice(0, 10);

  const isArishMedOfficial = plan?.id === ARISH_MED_Y2_S1_PLAN_META.id;
  const grade9Bundle = useMemo(() => getGrade9PlanBundle(plan?.id), [plan?.id]);

  useEffect(() => {
    if (!plan?.id || !grade9Bundle) {
      setSubtaskMap({});
      return;
    }
    try {
      const raw = window.localStorage.getItem(`sinai_qb_g9_subtasks_${plan.id}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, Record<number, boolean>>;
        setSubtaskMap(parsed && typeof parsed === 'object' ? parsed : {});
      } else {
        setSubtaskMap({});
      }
    } catch {
      setSubtaskMap({});
    }
  }, [plan?.id, grade9Bundle]);

  const handleToggleSubtask = (stableTaskKey: string, idx: number) => {
    setSubtaskMap((prev) => {
      const taskSubs = { ...(prev[stableTaskKey] ?? {}) };
      taskSubs[idx] = !taskSubs[idx];
      const next = { ...prev, [stableTaskKey]: taskSubs };
      if (plan?.id) {
        try {
          window.localStorage.setItem(`sinai_qb_g9_subtasks_${plan.id}`, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
      }
      return next;
    });
  };

  const institutionGroups = useMemo(
    () => groupFacultiesByInstitution(faculties, locale),
    [faculties, locale],
  );

  const facultyById = useMemo(() => {
    const map: Record<string, Faculty> = {};
    for (const f of faculties) map[f.id] = f;
    return map;
  }, [faculties]);

  const visiblePlans = useMemo(() => {
    return availablePlans.filter((p) => {
      if (facultyFilter !== 'all' && p.facultyId !== facultyFilter) return false;
      if (institutionFilter !== 'all') {
        const fac = facultyById[p.facultyId];
        if (!fac || normalizeInstitutionKey(fac.universityName) !== institutionFilter) {
          return false;
        }
      }
      return true;
    });
  }, [availablePlans, facultyFilter, institutionFilter, facultyById]);

  const selectedEmptyFaculty =
    facultyFilter !== 'all' && visiblePlans.length === 0 ? facultyById[facultyFilter] ?? null : null;

  const planModules = useMemo(() => {
    if (!plan) return modules;
    const taskModIds = new Set(tasks.map((item) => item.moduleId));
    const scoped = modules.filter((m) => m.cohortId === plan.cohortId);
    if (taskModIds.size > 0) {
      const used = scoped.filter((m) => taskModIds.has(m.id));
      if (used.length > 0) return used;
    }
    return scoped.length > 0 ? scoped : modules;
  }, [modules, plan, tasks]);

  const moduleMap = useMemo(() => {
    const map: Record<string, ModuleItem> = {};
    for (const m of modules) map[m.id] = m;
    return map;
  }, [modules]);

  const enrichedTasks = useMemo(() => {
    return tasks.map((task) => {
      const done = Boolean(progressMap[task.stableTaskKey]);
      const overdue = !done && task.studyDate < todayIso && task.taskType !== 'exam';
      const meta = ARISH_MED_Y2_S1_TASK_META[task.stableTaskKey];
      const g9Meta = grade9Bundle?.taskMeta[task.stableTaskKey];
      return { ...task, done, overdue, meta, g9Meta };
    });
  }, [tasks, progressMap, todayIso, grade9Bundle]);

  // Core trackable tasks (non-exam tasks drive completion % cleanly; if a plan has only exams, include all)
  const trackableTasks = useMemo(() => {
    const nonExam = enrichedTasks.filter((x) => x.taskType !== 'exam');
    return nonExam.length > 0 ? nonExam : enrichedTasks;
  }, [enrichedTasks]);

  const totalTasks = trackableTasks.length;
  const completedTasks = trackableTasks.filter((x) => x.done).length;
  const overallPercent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const dayIndexByDate = useMemo(() => {
    const sorted = [...days].sort((a, b) => a.studyDate.localeCompare(b.studyDate));
    const map: Record<string, number> = {};
    sorted.forEach((d, idx) => {
      map[d.studyDate] = idx + 1;
    });
    return map;
  }, [days]);

  const moduleDayCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const d of days) {
      if (d.moduleId) counts[d.moduleId] = (counts[d.moduleId] || 0) + 1;
    }
    return counts;
  }, [days]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedTasks.filter((item) => {
      if (moduleFilter !== 'all' && item.moduleId !== moduleFilter) return false;
      if (onlyExams && item.taskType !== 'exam') return false;
      if (selectedExam) {
        if (selectedExam.modCode === 'RESEARCH') {
          const isResearch =
            item.meta?.kind === 'research' ||
            item.stableTaskKey.includes('research') ||
            item.titleEn.toLowerCase().includes('research');
          if (!isResearch) return false;
        } else {
          if (item.moduleId !== selectedExam.moduleId) return false;
          if (item.meta) {
            const flags = item.meta.flags;
            if (selectedExam.part === 'T' && !/[tq]/.test(flags)) return false;
            if (selectedExam.part === 'P' && !/[pi]/.test(flags)) return false;
          } else {
            if (selectedExam.part === 'P' && item.taskType !== 'practical') return false;
            if (selectedExam.part === 'T' && item.taskType === 'practical') return false;
          }
        }
      }
      if (selectedG9Exam) {
        if (!item.g9Meta || !selectedG9Exam.subjects.includes(item.g9Meta.subject)) {
          return false;
        }
      }
      if (statusFilter === 'completed' && !item.done) return false;
      if (statusFilter === 'pending' && (item.done || item.overdue)) return false;
      if (statusFilter === 'overdue' && !item.overdue) return false;
      if (q) {
        const hay = `${item.titleEn} ${item.titleAr} ${item.meta?.subject ?? ''} ${item.meta?.tagEn ?? ''} ${item.meta?.tagAr ?? ''} ${item.g9Meta?.subject ?? ''} ${item.g9Meta?.description ?? ''} ${item.studyDate}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    enrichedTasks,
    moduleFilter,
    statusFilter,
    onlyExams,
    selectedExam,
    selectedG9Exam,
    searchQuery,
  ]);

  const groupedByDay = useMemo(() => {
    const byDate: Record<string, typeof filteredTasks> = {};
    for (const item of filteredTasks) {
      if (!byDate[item.studyDate]) byDate[item.studyDate] = [];
      byDate[item.studyDate].push(item);
    }
    const dayByDate: Record<string, PlanDay> = {};
    for (const d of days) dayByDate[d.studyDate] = d;

    return Object.keys(byDate)
      .sort()
      .map((date) => {
        const items = byDate[date];
        const day = dayByDate[date];
        const primaryModuleId = day?.moduleId ?? items[items.length - 1]?.moduleId ?? 'other';
        return {
          date,
          dayNum: dayIndexByDate[date] ?? 0,
          day,
          primaryModuleId,
          items,
        };
      });
  }, [filteredTasks, days, dayIndexByDate]);

  // Group consecutive days by module section (or 2 official phases for Grade 9 Term 1 plans)
  const moduleSections = useMemo(() => {
    const sections: Array<{
      key: string;
      moduleId: string;
      mod?: ModuleItem;
      phase?: 1 | 2;
      customTitle?: string;
      customAccent?: string;
      dayGroups: typeof groupedByDay;
    }> = [];

    if (grade9Bundle) {
      const phase1Days = groupedByDay.filter(
        (grp) => (grade9Bundle.dayPhases[grp.date] ?? 1) === 1,
      );
      const phase2Days = groupedByDay.filter(
        (grp) => grade9Bundle.dayPhases[grp.date] === 2,
      );

      if (phase1Days.length > 0) {
        sections.push({
          key: 'g9_phase_1',
          moduleId: 'g9_phase_1',
          phase: 1,
          customTitle: isAr
            ? 'الجدول اليومي — أول 20 يومًا (الدراسة والمراجعة)'
            : 'Daily Schedule — First 20 Days (Study & Review)',
          customAccent: '#0b2545',
          dayGroups: phase1Days,
        });
      }
      if (phase2Days.length > 0) {
        sections.push({
          key: 'g9_phase_2',
          moduleId: 'g9_phase_2',
          phase: 2,
          customTitle: isAr
            ? 'أيام الاستدراك والتثبيت (اليوم 21 — 25)'
            : 'Catch-Up & Consolidation Days (Days 21–25)',
          customAccent: '#c2841a',
          dayGroups: phase2Days,
        });
      }
      return sections;
    }

    for (const grp of groupedByDay) {
      const last = sections[sections.length - 1];
      if (last && last.moduleId === grp.primaryModuleId) {
        last.dayGroups.push(grp);
      } else {
        sections.push({
          key: `${grp.primaryModuleId}_${sections.length}`,
          moduleId: grp.primaryModuleId,
          mod: moduleMap[grp.primaryModuleId],
          dayGroups: [grp],
        });
      }
    }
    return sections;
  }, [groupedByDay, moduleMap, grade9Bundle, isAr]);

  const nextOfficialExam = useMemo(() => {
    if (isArishMedOfficial) {
      const upcoming = ARISH_MED_Y2_S1_EXAMS.find((e) => e.date >= todayIso);
      if (!upcoming) return null;
      return {
        label: isAr ? upcoming.titleAr : upcoming.titleEn,
        code: upcoming.code,
        date: upcoming.date,
        diffDays: daysBetweenIso(todayIso, upcoming.date),
      };
    }
    if (grade9Bundle) {
      const upcoming = grade9Bundle.exams.find((e) => !e.isHoliday && e.date >= todayIso);
      if (!upcoming) return null;
      return {
        label: isAr ? upcoming.titleAr : upcoming.titleEn,
        code: isAr ? upcoming.shortAr : upcoming.shortEn,
        date: upcoming.date,
        diffDays: daysBetweenIso(todayIso, upcoming.date),
      };
    }
    const upcomingMod = [...planModules]
      .filter((m) => m.examDate >= todayIso)
      .sort((a, b) => a.examDate.localeCompare(b.examDate))[0];
    if (!upcomingMod) return null;
    return {
      label: isAr ? upcomingMod.nameAr : upcomingMod.nameEn,
      code: upcomingMod.code,
      date: upcomingMod.examDate,
      diffDays: daysBetweenIso(todayIso, upcomingMod.examDate),
    };
  }, [isArishMedOfficial, grade9Bundle, planModules, todayIso, isAr]);

  const countdowns = useMemo(() => {
    return planModules.map((m) => ({
      module: m,
      diffDays: daysBetweenIso(todayIso, m.examDate),
    }));
  }, [planModules, todayIso]);

  const handlePlanSwitch = (planId: string) => {
    if (planId === plan?.id) return;
    setModuleFilter('all');
    setStatusFilter('all');
    setSelectedExam(null);
    setSelectedG9Exam(null);
    setExpandedTasks({});
    setOnlyExams(false);
    setSearchQuery('');
    onSelectPlan(planId);
  };

  const handleToggleExamFilter = (ex: ArishExamMilestone) => {
    setModuleFilter('all');
    setOnlyExams(false);
    setSelectedG9Exam(null);
    setSelectedExam((prev) => (prev?.id === ex.id ? null : ex));
    window.setTimeout(() => {
      scheduleTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const handleToggleG9ExamFilter = (ex: Grade9ExamMilestone) => {
    if (ex.isHoliday) return;
    setModuleFilter('all');
    setOnlyExams(false);
    setSelectedExam(null);
    setSelectedG9Exam((prev) => (prev?.id === ex.id ? null : ex));
    window.setTimeout(() => {
      scheduleTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const handleToggleDayAll = async (date: string, items: typeof filteredTasks) => {
    const checkable = items.filter((i) => i.taskType !== 'exam');
    if (checkable.length === 0) return;
    const allDone = checkable.every((i) => i.done);
    const nextValue = !allDone;
    const targets = checkable.filter((i) => i.done !== nextValue);
    if (targets.length === 0) return;

    setTogglingDayDate(date);
    try {
      await Promise.all(targets.map((item) => onToggleTask(item.stableTaskKey, nextValue)));
    } finally {
      setTogglingDayDate(null);
    }
  };

  const handleJumpToToday = () => {
    const el = document.getElementById(`day-card-${todayIso}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const hasTodayCard = useMemo(
    () => groupedByDay.some((g) => g.date === todayIso),
    [groupedByDay, todayIso],
  );

  if (!hasAnyUnlocked) {
    return (
      <div className="space-y-8 pb-20">
        {/* Clean Directory Header — No global price or fixed-price banner */}
        <header className="rounded-2xl border border-[#0b2545]/15 dark:border-slate-800 bg-[#0b2545] text-white p-6 sm:p-8">
          <div className="space-y-2.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#f0c775] font-semibold">
              <Lock className="h-3.5 w-3.5" />
              <span>
                {isAr
                  ? 'دليل خطط المذاكرة المتاحة'
                  : 'Available Study Plans Directory'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {isAr
                ? 'اختر خطتك واشترك لفتح الجدول اليومي بالكامل'
                : 'Choose Your Study Plan to Unlock Its Daily Schedule'}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {isAr
                ? 'كل خطة لها باقتها المستقلة بسعرها الخاص. اختر الخطة المناسبة لك أدناه للاشتراك وفتح المهام اليومية وتتبع إنجازك فور تفعيل حسابك.'
                : 'Each study plan is offered as an independent package with its own pricing. Pick your plan below to subscribe and unlock its full daily checklist.'}
            </p>
          </div>
        </header>

        {/* Institution / Track Filter Bar */}
        {institutionGroups.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-4">
            <button
              type="button"
              onClick={() => {
                setInstitutionFilter('all');
                setFacultyFilter('all');
              }}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                institutionFilter === 'all'
                  ? 'bg-[#0b2545] dark:bg-[#c88a1e] text-white'
                  : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900'
              }`}
            >
              {isAr ? 'الكل' : 'All Tracks'}
            </button>
            {institutionGroups.map((grp) => (
              <button
                key={grp.key}
                type="button"
                onClick={() => {
                  setInstitutionFilter(grp.key);
                  setFacultyFilter('all');
                }}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  institutionFilter === grp.key
                    ? 'bg-[#0b2545] dark:bg-[#c88a1e] text-white'
                    : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900'
                }`}
              >
                {isAr ? grp.labelAr : grp.labelEn}
              </button>
            ))}
          </div>
        )}

        {/* Browsable Locked Plans Grid (No public exam schedules disclosed) */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-bold text-[#0b2545] dark:text-white">
              {isAr ? 'الخطط المتاحة حاليًا' : 'Available Study Plans'}
              <span className="ms-2 font-mono text-xs font-semibold text-slate-500">
                ({visiblePlans.length})
              </span>
            </h2>
          </div>

          {visiblePlans.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {isAr
                  ? 'لا توجد خطط منشورة في هذا القسم حاليًا.'
                  : 'No published plans in this track yet.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {visiblePlans.map((p) => {
                const fac = facultyById[p.facultyId];
                const pMods = modules.filter((m) => m.cohortId === p.cohortId).slice(0, 6);
                const isOfficialArishY2 = p.id === 'plan_y2_s1';
                const g9CardBundle = getGrade9PlanBundle(p.id);
                const planProduct = productByPlanId[p.id];

                return (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#fffdf9] dark:bg-[#0d1729] p-6 flex flex-col justify-between gap-5 transition-colors hover:border-[#c88a1e]/60"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#c2841a] dark:text-[#e2ac49] truncate">
                          {fac
                            ? isAr
                              ? fac.nameAr
                              : fac.nameEn
                            : isAr
                              ? 'خطة معتمدة'
                              : 'Official Plan'}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                          <Lock className="h-3 w-3" />
                          {isAr ? 'مقفل' : 'Locked'}
                        </span>
                      </div>

                      <h3 className="text-base font-extrabold text-[#0b2545] dark:text-white leading-snug">
                        {isAr ? p.titleAr : p.titleEn}
                      </h3>

                      {isOfficialArishY2 && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          <span>{isAr ? '52 يوم دراسي' : '52 Study Days'}</span>
                          <span>·</span>
                          <span>{isAr ? '172 مهمة' : '172 Tasks'}</span>
                        </div>
                      )}

                      {g9CardBundle && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          <span>
                            {g9CardBundle.days.length} {isAr ? 'يوم دراسي' : 'Study Days'}
                          </span>
                          <span>·</span>
                          <span>
                            {g9CardBundle.tasks.length} {isAr ? 'مهمة' : 'Tasks'}
                          </span>
                        </div>
                      )}

                      {pMods.length > 0 && (
                        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-1.5">
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {isAr ? 'المواد والموديولات المشمولة:' : 'Included Subjects:'}
                          </p>
                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-700 dark:text-slate-300">
                            {pMods.map((m) => (
                              <span key={m.id} className="inline-flex items-center gap-1.5">
                                <span
                                  className="h-2 w-2 rounded-full shrink-0"
                                  style={{ backgroundColor: m.accentColor }}
                                />
                                <span>{isAr ? m.nameAr : m.nameEn}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {planProduct && (
                        <div className="flex items-baseline justify-between text-xs">
                          <span className="text-slate-500 dark:text-slate-400">
                            {isAr ? 'سعر باقة الخطة' : 'Plan Package Price'}
                          </span>
                          <span className="text-base font-extrabold font-mono tabular-nums text-[#0b2545] dark:text-[#f0c775]">
                            {formatEgp(planProduct.priceEgp, locale)}
                          </span>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => onSubscribePlan(p.id)}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0b2545] dark:bg-[#c88a1e] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#081c36] dark:hover:bg-[#b07716] transition-colors"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span>
                          {isAr ? 'اشترك لفتح هذه الخطة' : 'Subscribe to Unlock Plan'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse pb-16">
        <div className="h-24 rounded-2xl bg-slate-100 dark:bg-slate-900" />
        <div className="h-32 rounded-2xl bg-slate-100 dark:bg-slate-900" />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-64 rounded-2xl bg-slate-100 dark:bg-slate-900" />
          ))}
        </div>
      </div>
    );
  }

  if (availablePlans.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center space-y-2">
        <CalendarDays className="mx-auto h-8 w-8 text-slate-400" />
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          {isAr ? 'لا توجد خطط دراسية منشورة بعد' : 'No published study plans yet'}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          {isAr
            ? 'يمكن للمشرف تهيئة ونشر خطط الكليات والمدارس مباشرة من لوحة الإدارة.'
            : 'An administrator can publish university and school study plans from the Admin Console.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-20">
      {/* 1. Executive Plan Header + Today/Next Exam Status */}
      <header className="space-y-6 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="space-y-2 min-w-0">
            {isCurrentPlanUnlocked && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-[#c2841a] dark:text-[#e2ac49]">
                  {days.length} {isAr ? 'يوم دراسي' : 'Study Days'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {t.versionLabel} {plan?.versionNumber ?? 1}
                </span>
                {planModules.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {planModules
                        .map((m) =>
                          moduleDayCounts[m.id]
                            ? `${m.code} (${moduleDayCounts[m.id]} ${isAr ? 'يوم' : 'd'})`
                            : m.code,
                        )
                        .join(' · ')}
                    </span>
                  </>
                )}
              </div>
            )}

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0b2545] dark:text-white text-balance">
              {plan ? (isAr ? plan.titleAr : plan.titleEn) : t.plannerTitle}
            </h1>

            {versions[0]?.changelogNote && (
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
                {versions[0].changelogNote}
              </p>
            )}
          </div>

          {/* Today & Next Official Exam Card (Only shown for unlocked plans) */}
          {isCurrentPlanUnlocked && (
            <div className="shrink-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-4 min-w-[240px] space-y-1.5">
              <div className="flex items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
                <span>{isAr ? 'التاريخ اليوم' : 'Today'}</span>
                {hasTodayCard && (
                  <button
                    type="button"
                    onClick={handleJumpToToday}
                    className="font-semibold text-[#0b2545] dark:text-[#e2ac49] hover:underline underline-offset-4 whitespace-nowrap"
                  >
                    {isAr ? 'الانتقال لليوم' : 'Jump to today'}
                  </button>
                )}
              </div>
              <p className="text-sm font-bold text-[#0b2545] dark:text-white">
                {formatStudyDate(todayIso, locale)}
              </p>
              {nextOfficialExam && (
                <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 text-xs">
                  <span className="text-slate-600 dark:text-slate-300 truncate">
                    {isAr ? 'الامتحان القادم:' : 'Next exam:'}{' '}
                    <strong className="text-[#0b2545] dark:text-white">{nextOfficialExam.code}</strong>
                  </span>
                  <span className="font-mono tabular-nums font-bold text-[#c2841a] dark:text-[#e2ac49] whitespace-nowrap">
                    {nextOfficialExam.diffDays > 0
                      ? `${nextOfficialExam.diffDays} ${t.daysLeft}`
                      : nextOfficialExam.diffDays === 0
                        ? t.today
                        : t.passed}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Plan & Institution Switcher */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {visiblePlans.length > 0 && (
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 w-fit max-w-full overflow-x-auto">
              {visiblePlans.map((p) => {
                const active = p.id === plan?.id;
                const locked = !unlockedSet.has(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePlanSwitch(p.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#0b2545] dark:bg-[#c88a1e] text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {locked && <Lock className="h-3 w-3 opacity-75 shrink-0" />}
                    <span>{getPlanShortLabel(p, locale)}</span>
                  </button>
                );
              })}
            </div>
          )}

          {institutionGroups.length > 1 && (
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={institutionFilter}
                onChange={(e) => {
                  const nextInst = e.target.value;
                  setInstitutionFilter(nextInst);
                  setFacultyFilter('all');
                  if (nextInst !== 'all') {
                    const firstLive = availablePlans.find((p) => {
                      const f = facultyById[p.facultyId];
                      return f && normalizeInstitutionKey(f.universityName) === nextInst;
                    });
                    if (firstLive) handlePlanSwitch(firstLive.id);
                  }
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value="all">
                  {isAr ? 'كل المراحل والكليات' : 'All Tracks & Faculties'}
                </option>
                {institutionGroups.map((g) => (
                  <option key={g.key} value={g.key}>
                    {isAr ? g.labelAr : g.labelEn}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </header>

      {!isCurrentPlanUnlocked && plan ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 sm:p-10 max-w-2xl mx-auto text-center space-y-5">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0b2545]/8 dark:bg-[#c88a1e]/15 text-[#0b2545] dark:text-[#e2ac49]">
            <Lock className="h-6 w-6" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-extrabold text-[#0b2545] dark:text-white">
              {isAr ? plan.titleAr : plan.titleEn}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {isAr
                ? 'هذه الخطة لها باقتها المستقلة وغير مفعّلة في حسابك حاليًا. اشترك في باقة هذه الخطة لفتح جميع أيامها ومهامها.'
                : 'This study plan has its own independent package and is not active on your account yet.'}
            </p>
          </div>
          {productByPlanId[plan.id] && (
            <p className="text-2xl font-extrabold font-mono tabular-nums text-[#0b2545] dark:text-[#f0c775]">
              {formatEgp(productByPlanId[plan.id].priceEgp, locale)}
            </p>
          )}
          <button
            type="button"
            onClick={() => onSubscribePlan(plan.id)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0b2545] dark:bg-[#c88a1e] px-6 py-3 text-sm font-bold text-white hover:bg-[#081c36] dark:hover:bg-[#b07716] transition-colors"
          >
            <Lock className="h-4 w-4" />
            <span>{isAr ? 'اشترك لفتح هذه الخطة' : 'Subscribe to Unlock Plan'}</span>
          </button>
        </div>
      ) : selectedEmptyFaculty ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
          <CalendarDays className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {isAr ? selectedEmptyFaculty.nameAr : selectedEmptyFaculty.nameEn}
          </h2>
          <button
            type="button"
            onClick={() => {
              setFacultyFilter('all');
              setInstitutionFilter('all');
            }}
            className="mt-3 text-xs font-bold text-[#0b2545] dark:text-[#e2ac49] underline underline-offset-4"
          >
            {isAr ? 'العودة للخطط المتاحة الآن' : 'Show published plans'}
          </button>
        </div>
      ) : (
        <>
          {/* 2. Overall Mastery Strip + Per-Module Breakdown */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {t.overallProgress}
                </p>
                <div className="flex items-baseline gap-2.5">
                  <span className="text-3xl font-extrabold font-mono tabular-nums text-[#0b2545] dark:text-white">
                    {overallPercent}%
                  </span>
                  <span className="text-sm font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {completedTasks} / {totalTasks} {isAr ? 'مهمة مكتملة' : 'tasks completed'}
                  </span>
                </div>
              </div>

              {/* Clean interactive module quick-jump buttons */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                {planModules.map((m) => {
                  const modTasks = trackableTasks.filter((item) => item.moduleId === m.id);
                  const modDone = modTasks.filter((item) => item.done).length;
                  const modPct = modTasks.length ? Math.round((modDone / modTasks.length) * 100) : 0;
                  const active = moduleFilter === m.id && !selectedExam && !selectedG9Exam;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setSelectedExam(null);
                        setSelectedG9Exam(null);
                        setModuleFilter((prev) => (prev === m.id ? 'all' : m.id));
                      }}
                      className={`inline-flex items-center gap-2 text-xs transition-opacity whitespace-nowrap ${
                        active
                          ? 'font-bold text-[#0b2545] dark:text-white underline underline-offset-8 decoration-2'
                          : 'text-slate-600 dark:text-slate-300 hover:text-[#0b2545] dark:hover:text-white'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-[3px] shrink-0"
                        style={{ backgroundColor: m.accentColor }}
                      />
                      <span className="font-mono font-bold">{m.code}</span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {modPct}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Clean High-Contrast Progress Rail */}
            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-l from-[#0b2545] via-[#1b4b8a] to-[#c2841a] dark:from-[#e2ac49] dark:via-[#c88a1e] dark:to-[#38bdf8] transition-all duration-300"
                style={{ width: `${overallPercent}%` }}
              />
            </div>

            {/* Official Exam Milestone Timeline Strip */}
            {isArishMedOfficial ? (
              <div className="pt-2 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {isAr
                      ? 'جدول الامتحانات الرسمية (اضغط على أي امتحان لفلترة مهامه فقط)'
                      : 'Official Exam Schedule (click any exam to filter its tasks)'}
                  </span>
                  {selectedExam && (
                    <button
                      type="button"
                      onClick={() => setSelectedExam(null)}
                      className="font-semibold text-[#c2841a] dark:text-[#e2ac49] hover:underline whitespace-nowrap"
                    >
                      {isAr ? 'إظهار الخطة كاملة' : 'Show full plan'}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                  {ARISH_MED_Y2_S1_EXAMS.map((ex) => {
                    const diffDays = daysBetweenIso(todayIso, ex.date);
                    const isNext = nextOfficialExam?.date === ex.date && nextOfficialExam?.code === ex.code;
                    const isActive = selectedExam?.id === ex.id;
                    const mod = moduleMap[ex.moduleId];
                    const accent = ex.modCode === 'RESEARCH' ? '#c2841a' : mod?.accentColor ?? '#0b2545';

                    return (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => handleToggleExamFilter(ex)}
                        className={`group relative rounded-xl border p-3 text-start transition-colors ${
                          isActive
                            ? 'border-[#0b2545] bg-[#0b2545] text-white dark:border-[#c88a1e] dark:bg-[#c88a1e] dark:text-white'
                            : isNext
                              ? 'border-[#c2841a] bg-[#fdfaf3] dark:bg-slate-800/70 text-slate-900 dark:text-white'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700 text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[11px]">
                          <span
                            className={`font-mono tabular-nums ${
                              isActive ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {formatStudyDate(ex.date, locale, { day: 'numeric', month: 'short' })}
                          </span>
                          <span
                            className="h-2 w-2 rounded-xs shrink-0"
                            style={{ backgroundColor: isActive ? '#ffffff' : accent }}
                          />
                        </div>
                        <p className="mt-1.5 text-sm font-extrabold font-mono tracking-tight truncate">
                          {ex.code}
                        </p>
                        <div
                          className={`mt-1 flex items-center justify-between gap-1 text-[11px] ${
                            isActive ? 'text-white/90' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <span className="truncate">{ex.badgeEn}</span>
                          <span className="font-mono tabular-nums shrink-0">
                            {diffDays > 0 ? `${diffDays}d` : diffDays === 0 ? t.today : '—'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : grade9Bundle ? (
              <div className="pt-2 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {isAr
                      ? 'جدول امتحانات الشهادة الإعدادية — الشرقية (اضغط على أي امتحان لفلترة مواده)'
                      : 'Official Grade 9 Exam Schedule — Sharqia (click any exam to filter its subjects)'}
                  </span>
                  {selectedG9Exam && (
                    <button
                      type="button"
                      onClick={() => setSelectedG9Exam(null)}
                      className="font-semibold text-[#c2841a] dark:text-[#e2ac49] hover:underline whitespace-nowrap"
                    >
                      {isAr ? 'إظهار الخطة كاملة' : 'Show full plan'}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                  {grade9Bundle.exams.map((ex) => {
                    const diffDays = daysBetweenIso(todayIso, ex.date);
                    const isActive = selectedG9Exam?.id === ex.id;
                    const isNext =
                      !ex.isHoliday &&
                      nextOfficialExam?.date === ex.date &&
                      nextOfficialExam?.code === (isAr ? ex.shortAr : ex.shortEn);

                    if (ex.isHoliday) {
                      return (
                        <div
                          key={ex.id}
                          className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950/40 p-3 text-start opacity-80"
                        >
                          <div className="flex items-center justify-between gap-1 text-[11px] text-slate-400 dark:text-slate-500">
                            <span className="font-mono tabular-nums">{ex.dateLabelAr}</span>
                            <span className="h-2 w-2 rounded-xs shrink-0 bg-slate-300 dark:bg-slate-700" />
                          </div>
                          <p className="mt-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 leading-snug">
                            {isAr ? ex.shortAr : ex.shortEn}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500 truncate">
                            {isAr ? 'يوم مراجعة مفتوح' : 'Revision Buffer'}
                          </p>
                        </div>
                      );
                    }

                    return (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => handleToggleG9ExamFilter(ex)}
                        className={`group relative rounded-xl border p-3 text-start transition-colors ${
                          isActive
                            ? 'border-[#0b2545] bg-[#0b2545] text-white dark:border-[#c88a1e] dark:bg-[#c88a1e] dark:text-white'
                            : isNext
                              ? 'border-[#c2841a] bg-[#fdfaf3] dark:bg-slate-800/70 text-slate-900 dark:text-white'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700 text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[11px]">
                          <span
                            className={`font-mono tabular-nums ${
                              isActive ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {ex.dateLabelAr}
                          </span>
                          <span
                            className="h-2 w-2 rounded-xs shrink-0"
                            style={{ backgroundColor: isActive ? '#ffffff' : '#c2841a' }}
                          />
                        </div>
                        <p className="mt-1.5 text-xs font-extrabold leading-snug line-clamp-2">
                          {isAr ? ex.titleAr : ex.titleEn}
                        </p>
                        <div
                          className={`mt-1.5 flex items-center justify-between gap-1 text-[11px] ${
                            isActive ? 'text-white/90' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <span className="truncate">
                            {ex.subjects.length} {isAr ? 'مادة' : 'subj'}
                          </span>
                          <span className="font-mono tabular-nums shrink-0">
                            {diffDays > 0 ? `${diffDays}d` : diffDays === 0 ? t.today : '—'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {countdowns.map(({ module: m, diffDays }) => {
                  const modTasks = trackableTasks.filter((item) => item.moduleId === m.id);
                  const modDone = modTasks.filter((item) => item.done).length;
                  const modPct = modTasks.length ? Math.round((modDone / modTasks.length) * 100) : 0;

                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setModuleFilter((prev) => (prev === m.id ? 'all' : m.id))}
                      className={`rounded-xl border p-3.5 text-start transition-colors space-y-2.5 ${
                        moduleFilter === m.id
                          ? 'border-[#0b2545] dark:border-[#c88a1e] bg-slate-50 dark:bg-slate-800/60'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-bold" style={{ color: m.accentColor }}>
                          {m.code}
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-slate-500 dark:text-slate-400">
                          {diffDays > 0
                            ? `${diffDays} ${t.daysLeft}`
                            : diffDays === 0
                              ? t.today
                              : t.passed}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {isAr ? m.nameAr : m.nameEn}
                      </p>
                      <div className="h-1.5 w-full rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full transition-all duration-300"
                          style={{ width: `${modPct}%`, backgroundColor: m.accentColor }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Active Exam Filter Indicator */}
          {selectedExam && (
            <div className="rounded-xl border border-[#0b2545]/20 dark:border-[#c88a1e]/40 bg-[#f6f8fb] dark:bg-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
              <div className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-200">
                <Award className="h-4 w-4 text-[#c2841a] shrink-0" />
                <span className="font-bold text-[#0b2545] dark:text-white">
                  {isAr ? selectedExam.titleAr : selectedExam.titleEn}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {isAr ? selectedExam.badgeAr : selectedExam.badgeEn}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {formatStudyDate(selectedExam.date, locale, { day: 'numeric', month: 'long' })}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-xs font-mono tabular-nums font-semibold text-[#0b2545] dark:text-[#e2ac49]">
                  {filteredTasks.length} {isAr ? 'مهمة' : 'tasks'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedExam(null)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
              >
                <X className="h-3.5 w-3.5" />
                <span>{isAr ? 'إظهار الكل' : 'Show All'}</span>
              </button>
            </div>
          )}

          {selectedG9Exam && (
            <div className="rounded-xl border border-[#0b2545]/20 dark:border-[#c88a1e]/40 bg-[#f6f8fb] dark:bg-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
              <div className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-200">
                <Award className="h-4 w-4 text-[#c2841a] shrink-0" />
                <span className="font-bold text-[#0b2545] dark:text-white">
                  {isAr ? selectedG9Exam.titleAr : selectedG9Exam.titleEn}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {selectedG9Exam.dateLabelAr}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-xs font-mono tabular-nums font-semibold text-[#0b2545] dark:text-[#e2ac49]">
                  {filteredTasks.length} {isAr ? 'مهمة' : 'tasks'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedG9Exam(null)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
              >
                <X className="h-3.5 w-3.5" />
                <span>{isAr ? 'إظهار الكل' : 'Show All'}</span>
              </button>
            </div>
          )}

          {/* 3. Workspace Toolbar: Status + Search + Module + Grid/List Switcher */}
          <div
            ref={scheduleTopRef}
            className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 scroll-mt-24"
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                {(['all', 'pending', 'completed', 'overdue'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                      statusFilter === st
                        ? 'bg-white dark:bg-slate-900 text-[#0b2545] dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {st === 'all'
                      ? t.filterAll
                      : st === 'pending'
                        ? t.filterPending
                        : st === 'completed'
                          ? t.filterCompleted
                          : t.filterOverdue}
                  </button>
                ))}
              </div>

              {!grade9Bundle && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedExam(null);
                    setSelectedG9Exam(null);
                    setOnlyExams((prev) => !prev);
                  }}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    onlyExams
                      ? 'border-[#0b2545] bg-[#0b2545] dark:border-[#c88a1e] dark:bg-[#c88a1e] text-white'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  {isAr ? 'أيام الامتحانات فقط' : 'Exams Only'}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 sm:flex-none sm:w-56">
                <Search className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-3 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    grade9Bundle
                      ? isAr
                        ? 'ابحث بالدرس أو المادة...'
                        : 'Search lessons or subjects...'
                      : isAr
                        ? 'ابحث باسم المحاضرة أو المادة...'
                        : 'Search lectures or topics...'
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 ps-8 pe-8 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#0b2545] dark:focus:border-[#c88a1e] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute top-1/2 -translate-y-1/2 end-2.5 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <select
                value={moduleFilter}
                onChange={(e) => {
                  setSelectedExam(null);
                  setSelectedG9Exam(null);
                  setModuleFilter(e.target.value);
                }}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value="all">{t.allModules}</option>
                {planModules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} — {isAr ? m.nameAr : m.nameEn}
                  </option>
                ))}
              </select>

              <div className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  title={isAr ? 'عرض شبكة الأيام' : 'Day Cards Grid'}
                  className={`p-1.5 rounded-lg transition-colors ${
                    viewMode === 'grid'
                      ? 'bg-white dark:bg-slate-900 text-[#0b2545] dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  title={isAr ? 'عرض القائمة' : 'Compact List'}
                  className={`p-1.5 rounded-lg transition-colors ${
                    viewMode === 'list'
                      ? 'bg-white dark:bg-slate-900 text-[#0b2545] dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                  }`}
                >
                  <List className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* 4. Module Sections & Daily Schedule Cards (Exact RES -> BLL -> CVS Division) */}
          {moduleSections.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center">
              <CalendarDays className="mx-auto h-8 w-8 text-slate-400 mb-3" />
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {isAr
                  ? 'لا توجد مهام مطابقة للفلاتر الحالية.'
                  : 'No scheduled tasks match the current filters.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setModuleFilter('all');
                  setStatusFilter('all');
                  setSelectedExam(null);
                  setSelectedG9Exam(null);
                  setOnlyExams(false);
                  setSearchQuery('');
                }}
                className="mt-4 text-xs font-bold text-[#0b2545] dark:text-[#e2ac49] underline underline-offset-4"
              >
                {isAr ? 'إعادة ضبط الفلاتر' : 'Reset Filters'}
              </button>
            </div>
          ) : (
            <div className="space-y-10">
              {moduleSections.map((section) => {
                const mod = section.mod;
                const modAccent = section.customAccent ?? mod?.accentColor ?? '#0b2545';
                const modAllTasks = section.phase
                  ? trackableTasks.filter((x) => x.g9Meta?.phase === section.phase)
                  : trackableTasks.filter((x) => x.moduleId === section.moduleId);
                const modDoneCount = modAllTasks.filter((x) => x.done).length;
                const modPct = modAllTasks.length
                  ? Math.round((modDoneCount / modAllTasks.length) * 100)
                  : 0;

                return (
                  <section key={section.key} className="space-y-5">
                    {/* Architectural Module / Phase Section Header */}
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="h-3 w-3 rounded-[3px] shrink-0"
                          style={{ backgroundColor: modAccent }}
                        />
                        <h2 className="text-lg font-extrabold tracking-tight text-[#0b2545] dark:text-white truncate">
                          {section.customTitle
                            ? section.customTitle
                            : mod
                              ? `${mod.code} — ${isAr ? mod.nameAr : mod.nameEn}`
                              : section.moduleId}
                        </h2>
                        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {section.dayGroups.length} {isAr ? 'يوم' : 'days'}
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {modDoneCount}/{modAllTasks.length} ·{' '}
                          <strong className="text-[#0b2545] dark:text-white">{modPct}%</strong>
                        </span>
                        <div className="hidden sm:block h-1.5 w-24 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full transition-all duration-300"
                            style={{ width: `${modPct}%`, backgroundColor: modAccent }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Day Cards Grid (Default) OR Compact List */}
                    <div
                      className={
                        viewMode === 'grid'
                          ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-start'
                          : 'space-y-4'
                      }
                    >
                      {section.dayGroups.map(({ date, dayNum, day, items }) => {
                        const isToday = date === todayIso;
                        const isExamDay = Boolean(day?.isExamDay || items.some((i) => i.taskType === 'exam'));
                        const checkableItems = items.filter((i) => i.taskType !== 'exam');
                        const doneInDay = checkableItems.filter((i) => i.done).length;
                        const allDayDone = checkableItems.length > 0 && doneInDay === checkableItems.length;
                        const dayPct = checkableItems.length
                          ? Math.round((doneInDay / checkableItems.length) * 100)
                          : isExamDay
                            ? 100
                            : 0;
                        const totalDayMinutes = items.reduce((acc, i) => acc + i.estimatedMinutes, 0);

                        const cleanDaySummary = day
                          ? (isAr ? day.labelAr : day.labelEn).replace(/^(اليوم \d+|Day \d+)\s*·\s*/, '')
                          : '';

                        return (
                          <article
                            key={date}
                            id={`day-card-${date}`}
                            className={`rounded-2xl border bg-white dark:bg-slate-900 overflow-hidden transition-colors ${
                              isToday
                                ? 'border-[#c2841a] ring-1 ring-[#c2841a]/40'
                                : isExamDay
                                  ? 'border-rose-300/90 dark:border-rose-900/80'
                                  : allDayDone
                                    ? 'border-emerald-300/80 dark:border-emerald-900/60'
                                    : 'border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            {/* Day Card Header */}
                            <div
                              className={`px-4 py-3.5 flex items-start justify-between gap-3 ${
                                isExamDay
                                  ? 'bg-rose-50/70 dark:bg-rose-950/25'
                                  : isToday
                                    ? 'bg-[#fdfaf3] dark:bg-[#19160d]'
                                    : 'bg-slate-50/70 dark:bg-slate-800/35'
                              }`}
                            >
                              <div className="flex items-start gap-3 min-w-0">
                                {/* Clean Monospace Day Index */}
                                <div
                                  className={`shrink-0 w-11 rounded-xl border py-1.5 text-center leading-none ${
                                    isExamDay
                                      ? 'border-rose-300 dark:border-rose-800 bg-rose-600 text-white'
                                      : isToday
                                        ? 'border-[#c2841a] bg-[#0b2545] text-white'
                                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0b2545] dark:text-white'
                                  }`}
                                >
                                  <span
                                    className={`block text-[9px] font-semibold mb-0.5 ${
                                      isExamDay || isToday
                                        ? 'text-white/80'
                                        : 'text-slate-400 dark:text-slate-500'
                                    }`}
                                  >
                                    {isAr ? 'يوم' : 'DAY'}
                                  </span>
                                  <span className="font-mono tabular-nums text-sm font-extrabold">
                                    {String(dayNum || 1).padStart(2, '0')}
                                  </span>
                                </div>

                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                                    <span className="font-medium">
                                      {formatStudyDate(date, locale)}
                                    </span>
                                    {isToday && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-bold text-[#c2841a] dark:text-[#e2ac49]">
                                          {t.today}
                                        </span>
                                      </>
                                    )}
                                    {isExamDay && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-bold text-rose-700 dark:text-rose-400">
                                          {isAr ? 'يوم امتحان' : 'Exam Day'}
                                        </span>
                                      </>
                                    )}
                                  </div>

                                  <p className="mt-0.5 text-xs font-bold text-[#0b2545] dark:text-slate-100 leading-snug line-clamp-2">
                                    {cleanDaySummary || date}
                                  </p>

                                  <div className="mt-1 flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                                    <span>
                                      {checkableItems.length > 0
                                        ? `${doneInDay}/${checkableItems.length}`
                                        : `${items.length}`}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      {totalDayMinutes >= 60
                                        ? `${Math.floor(totalDayMinutes / 60)}${isAr ? 'س' : 'h'}${
                                            totalDayMinutes % 60
                                              ? ` ${totalDayMinutes % 60}${isAr ? 'د' : 'm'}`
                                              : ''
                                          }`
                                        : `${totalDayMinutes}${isAr ? 'د' : 'm'}`}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {/* 1-Click Complete Entire Day Button */}
                              {checkableItems.length > 0 && (
                                <button
                                  type="button"
                                  disabled={togglingDayDate === date}
                                  onClick={() => void handleToggleDayAll(date, items)}
                                  title={
                                    allDayDone
                                      ? isAr
                                        ? 'إلغاء تعليم اليوم'
                                        : 'Uncheck entire day'
                                      : isAr
                                        ? 'تعليم اليوم بالكامل كمكتمل'
                                        : 'Mark entire day completed'
                                  }
                                  className={`shrink-0 h-8 w-8 rounded-full border flex items-center justify-center transition-colors disabled:opacity-50 ${
                                    allDayDone
                                      ? 'border-emerald-600 bg-emerald-600 text-white'
                                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-400 hover:border-[#0b2545] hover:text-[#0b2545] dark:hover:border-[#e2ac49] dark:hover:text-[#e2ac49]'
                                  }`}
                                >
                                  <CheckCheck className="h-4 w-4" />
                                </button>
                              )}
                            </div>

                            {/* Flush Hairline Day Progress Rail */}
                            <div className="h-[3px] w-full bg-slate-100 dark:bg-slate-800">
                              <div
                                className="h-full transition-all duration-300"
                                style={{
                                  width: `${dayPct}%`,
                                  backgroundColor: isExamDay
                                    ? '#e11d48'
                                    : allDayDone
                                      ? '#059669'
                                      : modAccent,
                                }}
                              />
                            </div>

                            {/* Tasks Inside Day Card */}
                            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                              {items.map((item) => {
                                const taskMod = moduleMap[item.moduleId];
                                const meta = item.meta;
                                const g9Meta = item.g9Meta;
                                const isExamItem = item.taskType === 'exam';
                                const displayTitle = stripSubjectPrefix(
                                  isAr ? item.titleAr : item.titleEn,
                                  g9Meta?.subject ?? meta?.subject,
                                );
                                const subjectKicker =
                                  g9Meta?.subject ?? meta?.subject ?? (taskMod?.code ?? item.moduleId);
                                const tagText = g9Meta
                                  ? isAr
                                    ? g9Meta.kindAr
                                    : g9Meta.kindEn
                                  : meta
                                    ? isAr
                                      ? meta.tagAr
                                      : meta.tagEn
                                    : getTaskTypeLabel(item.taskType, locale);

                                const hasG9Details = Boolean(
                                  g9Meta && (g9Meta.description || g9Meta.subtasks.length > 0),
                                );

                                if (g9Meta) {
                                  const isExpanded = Boolean(expandedTasks[item.stableTaskKey]);
                                  const checkedSubs = subtaskMap[item.stableTaskKey] ?? {};
                                  const subTotal = g9Meta.subtasks.length;
                                  const subDone = g9Meta.subtasks.reduce(
                                    (acc, _, idx) => acc + (checkedSubs[idx] ? 1 : 0),
                                    0,
                                  );

                                  return (
                                    <div
                                      key={item.id}
                                      className={`transition-colors ${
                                        item.done ? 'bg-slate-50/50 dark:bg-slate-950/30' : ''
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void onToggleTask(item.stableTaskKey, !item.done)
                                        }
                                        className={`w-full px-4 pt-3 ${
                                          hasG9Details ? 'pb-2' : 'pb-3'
                                        } text-start flex items-start gap-3 transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/35`}
                                      >
                                        <span
                                          className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                                            item.done
                                              ? 'border-[#0b2545] bg-[#0b2545] dark:border-[#c88a1e] dark:bg-[#c88a1e] text-white'
                                              : item.overdue
                                                ? 'border-rose-400 dark:border-rose-600 bg-white dark:bg-slate-950'
                                                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950'
                                          }`}
                                        >
                                          {item.done && <Check className="h-3 w-3 stroke-[3]" />}
                                        </span>

                                        <div className="min-w-0 flex-1 space-y-1">
                                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                            <span
                                              className="font-semibold truncate"
                                              style={{
                                                color: taskMod?.accentColor ?? '#0b2545',
                                              }}
                                            >
                                              {subjectKicker}
                                            </span>
                                            <span
                                              className="text-slate-300 dark:text-slate-700"
                                              aria-hidden="true"
                                            >
                                              ·
                                            </span>
                                            <span className="text-slate-500 dark:text-slate-400">
                                              {tagText}
                                            </span>
                                            {g9Meta.needsBookCheck && (
                                              <>
                                                <span
                                                  className="text-slate-300 dark:text-slate-700"
                                                  aria-hidden="true"
                                                >
                                                  ·
                                                </span>
                                                <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                                                  <AlertTriangle className="h-3 w-3 shrink-0" />
                                                  <span>
                                                    {isAr
                                                      ? 'مطابقة مع الكتاب'
                                                      : 'Verify textbook'}
                                                  </span>
                                                </span>
                                              </>
                                            )}
                                          </div>

                                          <p
                                            dir="auto"
                                            className={`text-[13px] font-medium leading-relaxed break-words ${
                                              item.done
                                                ? 'text-slate-400 dark:text-slate-500 line-through'
                                                : 'text-slate-900 dark:text-slate-100'
                                            }`}
                                          >
                                            {displayTitle}
                                          </p>

                                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                                            <span className="inline-flex items-center gap-1">
                                              <Clock className="h-3 w-3" />
                                              {item.estimatedMinutes} {isAr ? 'دقيقة' : 'min'}
                                            </span>
                                            {item.overdue && !item.done && (
                                              <>
                                                <span aria-hidden="true">·</span>
                                                <span className="font-sans font-semibold text-rose-600 dark:text-rose-400">
                                                  {t.filterOverdue}
                                                </span>
                                              </>
                                            )}
                                          </div>
                                        </div>
                                      </button>

                                      {hasG9Details && (
                                        <div className="px-4 pb-3 ps-[46px]">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setExpandedTasks((prev) => ({
                                                ...prev,
                                                [item.stableTaskKey]: !prev[item.stableTaskKey],
                                              }))
                                            }
                                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0b2545] dark:text-[#e2ac49] hover:underline underline-offset-4"
                                          >
                                            <ChevronDown
                                              className={`h-3.5 w-3.5 transition-transform ${
                                                isExpanded ? 'rotate-180' : ''
                                              }`}
                                            />
                                            <span>
                                              {isAr
                                                ? 'تفاصيل الدرس والمهام الفرعية'
                                                : 'Lesson details & subtasks'}
                                            </span>
                                            {subTotal > 0 && (
                                              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                                ({subDone}/{subTotal})
                                              </span>
                                            )}
                                          </button>

                                          {isExpanded && (
                                            <div className="mt-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3 space-y-2.5">
                                              {g9Meta.description && (
                                                <p
                                                  dir="auto"
                                                  className="text-xs leading-relaxed text-slate-700 dark:text-slate-300"
                                                >
                                                  {g9Meta.description}
                                                </p>
                                              )}
                                              {g9Meta.subtasks.length > 0 && (
                                                <ul className="space-y-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-800/80">
                                                  {g9Meta.subtasks.map((sub, idx) => {
                                                    const subChecked = Boolean(checkedSubs[idx]);
                                                    return (
                                                      <li key={idx}>
                                                        <button
                                                          type="button"
                                                          onClick={() =>
                                                            handleToggleSubtask(
                                                              item.stableTaskKey,
                                                              idx,
                                                            )
                                                          }
                                                          className="w-full flex items-start gap-2 text-start text-xs leading-relaxed group"
                                                        >
                                                          <span
                                                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                                                              subChecked
                                                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                                                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 group-hover:border-[#0b2545]'
                                                            }`}
                                                          >
                                                            {subChecked && (
                                                              <Check className="h-2.5 w-2.5 stroke-[3]" />
                                                            )}
                                                          </span>
                                                          <span
                                                            dir="auto"
                                                            className={
                                                              subChecked
                                                                ? 'text-slate-400 dark:text-slate-500 line-through'
                                                                : 'text-slate-700 dark:text-slate-200'
                                                            }
                                                          >
                                                            {sub}
                                                          </span>
                                                        </button>
                                                      </li>
                                                    );
                                                  })}
                                                </ul>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  );
                                }

                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => void onToggleTask(item.stableTaskKey, !item.done)}
                                    className={`w-full px-4 py-3 text-start flex items-start gap-3 transition-colors ${
                                      item.done
                                        ? 'bg-slate-50/50 dark:bg-slate-950/30'
                                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/35'
                                    }`}
                                  >
                                    <span
                                      className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                                        item.done
                                          ? 'border-[#0b2545] bg-[#0b2545] dark:border-[#c88a1e] dark:bg-[#c88a1e] text-white'
                                          : isExamItem
                                            ? 'border-rose-400 dark:border-rose-600 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
                                            : item.overdue
                                              ? 'border-rose-400 dark:border-rose-600 bg-white dark:bg-slate-950'
                                              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950'
                                      }`}
                                    >
                                      {item.done ? (
                                        <Check className="h-3 w-3 stroke-[3]" />
                                      ) : isExamItem ? (
                                        <Award className="h-3 w-3" />
                                      ) : null}
                                    </span>

                                    <div className="min-w-0 flex-1 space-y-1">
                                      {/* Clean Unboxed Kicker (Zero-Pill) */}
                                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                        <span
                                          className="font-semibold truncate"
                                          style={{
                                            color: isExamItem
                                              ? '#e11d48'
                                              : meta?.isIdentify
                                                ? '#c2841a'
                                                : taskMod?.accentColor ?? '#0b2545',
                                          }}
                                        >
                                          {subjectKicker}
                                        </span>
                                        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                                          ·
                                        </span>
                                        <span className="text-slate-500 dark:text-slate-400">
                                          {tagText}
                                        </span>
                                      </div>

                                      {/* Task Title */}
                                      <p
                                        dir="auto"
                                        className={`text-[13px] font-medium leading-relaxed break-words ${
                                          item.done
                                            ? 'text-slate-400 dark:text-slate-500 line-through'
                                            : 'text-slate-900 dark:text-slate-100'
                                        }`}
                                      >
                                        {displayTitle}
                                      </p>

                                      {/* Quiet Tabular Footer */}
                                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                                        <span className="inline-flex items-center gap-1">
                                          <Clock className="h-3 w-3" />
                                          {item.estimatedMinutes} {isAr ? 'دقيقة' : 'min'}
                                        </span>
                                        {item.overdue && !item.done && (
                                          <>
                                            <span aria-hidden="true">·</span>
                                            <span className="font-sans font-semibold text-rose-600 dark:text-rose-400">
                                              {t.filterOverdue}
                                            </span>
                                          </>
                                        )}
                                        {item.versionIntroduced > 1 && (
                                          <>
                                            <span aria-hidden="true">·</span>
                                            <span>v{item.versionIntroduced}</span>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>

                            {/* Grade 9 Daily Outcome Footer */}
                            {grade9Bundle &&
                              !selectedG9Exam &&
                              grade9Bundle.dayOutcomes[date] && (
                                <div className="border-t border-slate-100 dark:border-slate-800 bg-[#fdfaf3]/80 dark:bg-slate-950/50 px-4 py-2.5 flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                                  <Target className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[#c2841a] dark:text-[#e2ac49]" />
                                  <p className="leading-relaxed">
                                    <strong className="text-[#0b2545] dark:text-white">
                                      {isAr ? 'ناتج اليوم: ' : 'Day Outcome: '}
                                    </strong>
                                    {grade9Bundle.dayOutcomes[date]}
                                  </p>
                                </div>
                              )}
                          </article>
                        );
                      })}
                    </div>
                  </section>
                );
              })}

              {/* Grade 9 Official Exam-Week Day-by-Day Plan */}
              {grade9Bundle && grade9Bundle.examDayPlan.length > 0 && (
                <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                    <div>
                      <p className="text-xs font-semibold text-[#c2841a] dark:text-[#e2ac49]">
                        {isAr ? 'جدول ليالي الامتحان' : 'Exam Week Execution Guide'}
                      </p>
                      <h2 className="text-lg font-extrabold text-[#0b2545] dark:text-white mt-0.5">
                        {isAr
                          ? 'خطة أيام الامتحانات الرسمية (14 — 21 يناير)'
                          : 'Official Exam Days Plan (Jan 14 — Jan 21)'}
                      </h2>
                    </div>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {isAr ? 'محافظة الشرقية · ترم أول' : 'Sharqia Governorate · Term 1'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {grade9Bundle.examDayPlan.map((row, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 px-4 py-3 space-y-1"
                      >
                        <div className="text-xs font-bold text-[#0b2545] dark:text-[#e2ac49]">
                          {isAr ? row.dateLabelAr : row.dateLabelEn}
                        </div>
                        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                          {row.planAr}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
