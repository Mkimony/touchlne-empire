import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Dumbbell,
  FastForward,
  GraduationCap,
  Hash,
  Home,
  Landmark,
  LayoutDashboard,
  Mail,
  Pause,
  Play,
  RotateCcw,
  Save,
  Shield,
  StepForward,
  Trophy,
  Users,
} from 'lucide-react';
import {
  ENGINE_VERSION,
  MatchConfig,
  MatchFrame,
  MatchRecord,
  MatchSummary,
  PitchCondition,
  PositionGroup,
  Squad,
  TeamTactic,
} from './engine/types.ts';
import {
  clearMatchRecords,
  deleteMatchRecord,
  exportRecordAsJson,
  loadMatchRecords,
  saveMatchRecord,
} from './engine/storage.ts';
import {
  adjustBudgetAllocation,
  advanceMatchweek,
  buildEngineSquad,
  buyTransferPlayer,
  createNewCareer,
  getUserNextFixture,
  giveTeamTalk,
  hireStaffMember,
  loanOutPlayer,
  markAllInboxRead,
  markInboxMessageRead,
  negotiatePlayerContract,
  promoteAcademyPlayer,
  promoteYouthProspect,
  recallLoanPlayer,
  releaseAcademyPlayer,
  requestBoardTransferFunds,
  respondToSponsorDeal,
  respondToTransferBid,
  scoutAcademyProspect,
  scoutNewAcademyIntake,
  sellSquadPlayer,
  setAcademyPlayerFocus,
  setAcademyPlayerMentor,
  setTicketPriceTier,
  setTrainingPlan,
  simulateToWeek,
  startNextSeason,
  swapLineupPlayers,
  updateClubTactic,
  upgradeFacility,
} from './game/careerEngine.ts';
import {
  clearCareer,
  deleteSaveSlot,
  listSaveSlots,
  loadCareer,
  loadCareerFromSlot,
  saveCareer,
  saveCareerToSlot,
  SaveSlotMeta,
} from './game/storage.ts';
import type {
  CareerState,
  ClubFacilities,
  ContractOffer,
  LeagueFixture,
  StaffMember,
  TicketPriceTier,
  TrainingFocus,
  TrainingIntensity,
} from './game/types.ts';
import type { LiveOutMessage } from './workers/liveMatchWorker.ts';
import { PitchCanvas } from './components/PitchCanvas.tsx';
import { Pitch3DCanvas } from './components/Pitch3DCanvas.tsx';
import { TacticsView } from './components/TacticsView.tsx';
import { ClubLogo } from './components/game/ClubLogo.tsx';
import { ClubSelectView } from './components/game/ClubSelectView.tsx';
import { DashboardView } from './components/game/DashboardView.tsx';
import { SquadHubView } from './components/game/SquadHubView.tsx';
import { ScheduleView } from './components/game/ScheduleView.tsx';
import { TransfersFinancesView } from './components/game/TransfersFinancesView.tsx';
import { SocialMediaView } from './components/game/SocialMediaView.tsx';
import { FinancesView } from './components/game/FinancesView.tsx';
import { ClubView } from './components/game/ClubView.tsx';
import { ClubProfileView } from './components/game/ClubProfileView.tsx';
import { PlayerProfileView } from './components/game/PlayerProfileView.tsx';
import { AcademyView } from './components/game/AcademyView.tsx';
import { TrainingView } from './components/game/TrainingView.tsx';
import { MainMenuView } from './components/game/MainMenuView.tsx';
import { SaveGameModal } from './components/game/SaveGameModal.tsx';
import { LeagueView } from './components/game/LeagueView.tsx';
import { InboxView } from './components/game/InboxView.tsx';

type AppScreen = 'menu' | 'club-select' | 'career';

type UiScale = 'compact' | 'medium' | 'standard';

type ActiveTab =
  | 'dashboard'
  | 'inbox'
  | 'squad'
  | 'tactics'
  | 'training'
  | 'schedule'
  | 'academy'
  | 'transfers'
  | 'social'
  | 'finances'
  | 'club'
  | 'league'
  | 'matchday';
type EngineViewMode = '2d' | '3d';
type ProfileEntry = { kind: 'club' | 'player'; id: string };

const SPEEDS = [1, 2, 4, 8, 16];

export default function App() {
  const [career, setCareer] = useState<CareerState | null>(() => loadCareer());
  const [appScreen, setAppScreen] = useState<AppScreen>('menu');
  const [saveSlots, setSaveSlots] = useState<Array<SaveSlotMeta | null>>(() => listSaveSlots());
  const [showSaveModal, setShowSaveModal] = useState<boolean>(false);
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);
  const [tab, setTab] = useState<ActiveTab>('dashboard');

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(t);
  }, [toast]);
  const [clubInitialTab, setClubInitialTab] = useState<'board' | 'history' | 'facilities' | 'staff'>('board');
  const [profileStack, setProfileStack] = useState<ProfileEntry[]>([]);
  const [matchActive, setMatchActive] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<EngineViewMode>('3d');
  const [showAnchors, setShowAnchors] = useState<boolean>(false);
  const [showOffsideLines, setShowOffsideLines] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [hudFrame, setHudFrame] = useState<MatchFrame | null>(null);
  const [finishedSummary, setFinishedSummary] = useState<MatchSummary | null>(null);
  const [activeFixture, setActiveFixture] = useState<LeagueFixture | null>(null);
  const [activeHomeSquad, setActiveHomeSquad] = useState<Squad | null>(null);
  const [activeAwaySquad, setActiveAwaySquad] = useState<Squad | null>(null);
  const [activeHomeTactic, setActiveHomeTactic] = useState<TeamTactic | null>(null);
  const [activeAwayTactic, setActiveAwayTactic] = useState<TeamTactic | null>(null);
  const [activeSeed, setActiveSeed] = useState<number>(202601);
  const [activePitch, setActivePitch] = useState<PitchCondition>('lush');
  const [records, setRecords] = useState<MatchRecord[]>(() => loadMatchRecords());

  const workerRef = useRef<Worker | null>(null);
  const frameRef = useRef<MatchFrame | null>(null);
  const prevFrameRef = useRef<MatchFrame | null>(null);
  const lastFrameTimeRef = useRef<number>(0);

  const [uiScale, setUiScale] = useState<UiScale>(() => {
    try {
      const saved = localStorage.getItem('touchline_ui_scale');
      if (saved === 'compact' || saved === 'medium' || saved === 'standard') return saved;
    } catch {
      // ignore storage errors
    }
    return 'compact';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-ui-scale', uiScale);
    try {
      localStorage.setItem('touchline_ui_scale', uiScale);
    } catch {
      // ignore storage errors
    }
  }, [uiScale]);

  // Auto-save career to localStorage (debounced to avoid synchronous JSON stalls during interaction)
  const latestCareerRef = useRef<CareerState | null>(career);
  latestCareerRef.current = career;
  useEffect(() => {
    if (!career) return;
    const timer = window.setTimeout(() => {
      saveCareer(career);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [career]);

  useEffect(() => {
    const flushSave = () => {
      if (latestCareerRef.current) saveCareer(latestCareerRef.current);
    };
    window.addEventListener('beforeunload', flushSave);
    return () => {
      window.removeEventListener('beforeunload', flushSave);
      flushSave();
    };
  }, []);

  // Spawn live match simulation worker once
  useEffect(() => {
    const worker = new Worker(new URL('./workers/liveMatchWorker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;

    let lastHudUpdate = 0;
    worker.onmessage = (event: MessageEvent<LiveOutMessage>) => {
      const msg = event.data;
      if (!frameRef.current || msg.frame.tick !== frameRef.current.tick) {
        prevFrameRef.current = frameRef.current;
        lastFrameTimeRef.current = performance.now();
      }
      frameRef.current = msg.frame;

      if (msg.type === 'FINISHED') {
        setIsRunning(false);
        setHudFrame(msg.frame);
        setFinishedSummary(msg.summary);
        return;
      }

      setIsRunning(msg.isRunning);
      const now = performance.now();
      if (now - lastHudUpdate > 120 || !msg.isRunning || msg.frame.tick <= 2) {
        lastHudUpdate = now;
        setHudFrame(msg.frame);
      }
    };

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  const loadConfigIntoWorker = (config: MatchConfig, autoStart: boolean) => {
    prevFrameRef.current = null;
    frameRef.current = null;
    setFinishedSummary(null);
    setActiveHomeSquad(config.homeSquad);
    setActiveAwaySquad(config.awaySquad);
    setActiveHomeTactic(config.homeTactic);
    setActiveAwayTactic(config.awayTactic);
    setActiveSeed(config.seed);
    setActivePitch(config.pitchCondition);

    workerRef.current?.postMessage({
      type: 'INIT',
      config,
      autoStart,
      speed,
    });
  };

  const handleStartCareer = (clubId: string, managerName: string) => {
    const freshSeed = Math.floor(Math.random() * 900000) + 100000;
    const fresh = createNewCareer(clubId, freshSeed, managerName);
    setCareer(fresh);
    setAppScreen('career');
    setProfileStack([]);
    setMatchActive(false);
    setActiveFixture(null);
    setActiveHomeSquad(null);
    setFinishedSummary(null);
    setTab('dashboard');
  };

  const handleLoadSaveSlot = (slot: number) => {
    const loaded = loadCareerFromSlot(slot);
    if (!loaded) return;
    setIsRunning(false);
    workerRef.current?.postMessage({ type: 'PAUSE' });
    setCareer(loaded);
    setProfileStack([]);
    setMatchActive(false);
    setActiveFixture(getUserNextFixture(loaded));
    setActiveHomeSquad(null);
    setFinishedSummary(null);
    setShowSaveModal(false);
    setTab('dashboard');
    setAppScreen('career');
  };

  const handleSaveToSlot = (slot: number, label: string) => {
    if (!career) return;
    saveCareerToSlot(slot, career, label);
    setSaveSlots(listSaveSlots());
  };

  const handleDeleteSaveSlot = (slot: number) => {
    deleteSaveSlot(slot);
    setSaveSlots(listSaveSlots());
  };

  const handlePlayMatchday = () => {
    if (!career) return;
    const next = getUserNextFixture(career);
    if (!next) {
      setTab('dashboard');
      return;
    }
    const home = career.clubs[next.homeClubId];
    const away = career.clubs[next.awayClubId];
    setActiveFixture(next);
    setProfileStack([]);
    setMatchActive(true);
    setTab('matchday');
    loadConfigIntoWorker(
      {
        seed: next.seed,
        homeSquad: buildEngineSquad(home),
        awaySquad: buildEngineSquad(away),
        homeTactic: home.tactic,
        awayTactic: away.tactic,
        homeAdvantage: true,
        pitchCondition: next.pitchCondition,
      },
      true
    );
  };

  const handleQuickSimWeek = () => {
    if (!career) return;
    const updated = advanceMatchweek(career);
    setCareer(updated);
    setMatchActive(false);
    setFinishedSummary(null);
    setActiveFixture(getUserNextFixture(updated));
  };

  const handleSimToWeek = (targetWeek: number, inclusive = false) => {
    if (!career) return;
    const updated = simulateToWeek(career, targetWeek, inclusive);
    setCareer(updated);
    setMatchActive(false);
    setFinishedSummary(null);
    setActiveFixture(getUserNextFixture(updated));
  };

  const handleConfirmMatchResult = () => {
    if (!career || !finishedSummary) return;

    // Extract real live 2D/3D match events so bookings, red cards, goals & knocks impact the career!
    const yellowCardPlayerIds: string[] = [];
    const redCardPlayerIds: string[] = [];
    const goalScorerIdsHome: string[] = [];
    const goalScorerIdsAway: string[] = [];
    for (const ev of finishedSummary.events ?? []) {
      if (!ev.playerId) continue;
      if (ev.type === 'YELLOW_CARD') yellowCardPlayerIds.push(ev.playerId);
      else if (ev.type === 'RED_CARD') redCardPlayerIds.push(ev.playerId);
      else if (ev.type === 'GOAL') {
        if (ev.team === 'home') goalScorerIdsHome.push(ev.playerId);
        else goalScorerIdsAway.push(ev.playerId);
      }
    }

    // Real match fatigue/impact injury check tied to players who finished exhausted or fouled heavily
    const injuredPlayerIds: string[] = [];
    const lastFrame = frameRef.current;
    if (lastFrame && activeFixture) {
      for (const fp of lastFrame.players) {
        if (fp.redCard) continue;
        const lowStamina = fp.stamina < 38;
        const risk = lowStamina ? 0.045 : 0.008;
        // Deterministic pseudo-random based on match seed + player id hash
        let h = finishedSummary.matchSeed;
        for (let i = 0; i < fp.id.length; i++) h = (h * 31 + fp.id.charCodeAt(i)) | 0;
        const roll = (Math.abs(h) % 1000) / 1000;
        if (roll < risk) injuredPlayerIds.push(fp.id);
      }
    }

    const resultPayload = activeFixture
      ? {
          fixtureId: activeFixture.id,
          homeGoals: finishedSummary.scoreHome,
          awayGoals: finishedSummary.scoreAway,
          homeXG: finishedSummary.stats.home.xG,
          awayXG: finishedSummary.stats.away.xG,
          homeShots: finishedSummary.stats.home.shots,
          awayShots: finishedSummary.stats.away.shots,
          homePossession: finishedSummary.stats.homePossessionPct,
          yellowCardPlayerIds,
          redCardPlayerIds,
          goalScorerIdsHome,
          goalScorerIdsAway,
          injuredPlayerIds,
        }
      : undefined;

    const updated = advanceMatchweek(career, resultPayload);
    setCareer(updated);
    setFinishedSummary(null);
    setMatchActive(false);
    setActiveFixture(getUserNextFixture(updated));
    setTab('dashboard');
  };

  const handleCloseReplay = () => {
    setIsRunning(false);
    workerRef.current?.postMessage({ type: 'PAUSE' });
    setMatchActive(false);
    setFinishedSummary(null);
    setTab('league');
  };

  const handleStartNextSeason = () => {
    if (!career) return;
    const updated = startNextSeason(career);
    setCareer(updated);
    setMatchActive(false);
    setActiveFixture(getUserNextFixture(updated));
    setActiveHomeSquad(null);
    setTab('dashboard');
  };

  const handleResetCareer = () => {
    clearCareer();
    setIsRunning(false);
    workerRef.current?.postMessage({ type: 'PAUSE' });
    setCareer(null);
    setAppScreen('menu');
    setMatchActive(false);
    setActiveFixture(null);
    setActiveHomeSquad(null);
    setFinishedSummary(null);
    setTab('dashboard');
  };

  const handleOpenClubSelect = () => {
    setIsRunning(false);
    workerRef.current?.postMessage({ type: 'PAUSE' });
    setAppScreen('club-select');
  };

  const handleTogglePlay = () => {
    if (finishedSummary && activeHomeSquad && activeAwaySquad && activeHomeTactic && activeAwayTactic) {
      loadConfigIntoWorker(
        {
          seed: activeSeed,
          homeSquad: activeHomeSquad,
          awaySquad: activeAwaySquad,
          homeTactic: activeHomeTactic,
          awayTactic: activeAwayTactic,
          homeAdvantage: true,
          pitchCondition: activePitch,
        },
        true
      );
      return;
    }
    workerRef.current?.postMessage({ type: isRunning ? 'PAUSE' : 'PLAY' });
  };

  const handleSpeedChange = (nextSpeed: number) => {
    setSpeed(nextSpeed);
    workerRef.current?.postMessage({ type: 'SET_SPEED', speed: nextSpeed });
  };

  const handleSwapPlayers = (starterId: string, benchId: string) => {
    if (!career) return;
    const next = swapLineupPlayers(career, starterId, benchId);
    setCareer(next);
    if (matchActive && activeFixture && !isRunning) {
      const home = next.clubs[activeFixture.homeClubId];
      const away = next.clubs[activeFixture.awayClubId];
      loadConfigIntoWorker(
        {
          seed: activeFixture.seed,
          homeSquad: buildEngineSquad(home),
          awaySquad: buildEngineSquad(away),
          homeTactic: home.tactic,
          awayTactic: away.tactic,
          homeAdvantage: true,
          pitchCondition: activeFixture.pitchCondition,
        },
        false
      );
    }
  };

  const handleUpdateUserTactic = (tactic: TeamTactic) => {
    if (!career) return;
    const next = updateClubTactic(career, tactic);
    setCareer(next);
    if (matchActive && activeFixture) {
      const side = activeFixture.homeClubId === career.userClubId ? 'home' : 'away';
      if (side === 'home') setActiveHomeTactic(tactic);
      else setActiveAwayTactic(tactic);
      workerRef.current?.postMessage({ type: 'UPDATE_TACTIC', team: side, tactic });
    }
  };

  const handleUpdateTraining = (focus: TrainingFocus, intensity: TrainingIntensity) => {
    if (!career) return;
    setCareer(setTrainingPlan(career, { focus, intensity }));
  };

  const handleSaveRecord = () => {
    if (!finishedSummary || !activeHomeSquad || !activeAwaySquad || !activeHomeTactic || !activeAwayTactic) return;
    const record: MatchRecord = {
      id: `${activeSeed}-${Date.now()}`,
      savedAt: new Date().toISOString(),
      engineVersion: ENGINE_VERSION,
      label: `${activeHomeSquad.shortName} vs ${activeAwaySquad.shortName}`,
      recipe: {
        engineVersion: ENGINE_VERSION,
        matchSeed: activeSeed,
        homeAdvantage: true,
        pitchCondition: activePitch,
        homeSquad: activeHomeSquad,
        awaySquad: activeAwaySquad,
        homeTactic: activeHomeTactic,
        awayTactic: activeAwayTactic,
        commands: [],
      },
      summary: finishedSummary,
    };
    setRecords(saveMatchRecord(record));
  };

  const handleLoadRecord = (rec: MatchRecord) => {
    setActiveFixture(null);
    setMatchActive(true);
    setTab('matchday');
    loadConfigIntoWorker(
      {
        seed: rec.recipe.matchSeed,
        homeSquad: rec.recipe.homeSquad,
        awaySquad: rec.recipe.awaySquad,
        homeTactic: rec.recipe.homeTactic,
        awayTactic: rec.recipe.awayTactic,
        homeAdvantage: rec.recipe.homeAdvantage,
        pitchCondition: rec.recipe.pitchCondition,
      },
      false
    );
  };

  if (appScreen === 'menu') {
    return (
      <MainMenuView
        career={career}
        saveSlots={saveSlots}
        onContinue={() => setAppScreen('career')}
        onNewCareer={() => setAppScreen('club-select')}
        onLoadSlot={handleLoadSaveSlot}
        onDeleteSlot={handleDeleteSaveSlot}
      />
    );
  }

  if (!career || appScreen === 'club-select') {
    return (
      <ClubSelectView
        onStartCareer={(clubId, name) => handleStartCareer(clubId, name)}
        onCancel={() => setAppScreen(career ? 'career' : 'menu')}
        initialClubId={career?.userClubId}
        initialManagerName={career?.managerName}
      />
    );
  }

  const userClub = career.clubs[career.userClubId];
  const seasonComplete = career.currentWeek > career.totalWeeks;

  const st = hudFrame?.stats;
  const minStr = hudFrame
    ? `${String(Math.floor(hudFrame.timeSec / 60)).padStart(2, '0')}:${String(Math.floor(hudFrame.timeSec % 60)).padStart(2, '0')}`
    : '00:00';

  const homeClubMeta = activeFixture ? career.clubs[activeFixture.homeClubId] : null;
  const awayClubMeta = activeFixture ? career.clubs[activeFixture.awayClubId] : null;
  const userIsHome = activeFixture ? activeFixture.homeClubId === career.userClubId : true;

  const primaryAction = (() => {
    if (tab === 'matchday' && matchActive) {
      return {
        label: isRunning
          ? 'Pause Match'
          : finishedSummary && activeFixture
            ? 'Confirm Result'
            : finishedSummary
              ? 'Back to League'
              : 'Start Match',
        onClick: () => {
          if (finishedSummary && activeFixture) handleConfirmMatchResult();
          else if (finishedSummary) handleCloseReplay();
          else handleTogglePlay();
        },
        icon: isRunning ? (
          <Pause className="w-3.5 h-3.5" />
        ) : finishedSummary && activeFixture ? (
          <CheckCircle2 className="w-3.5 h-3.5" />
        ) : (
          <Play className="w-3.5 h-3.5" />
        ),
      };
    }
    if (matchActive) {
      return {
        label: 'Return to Match',
        onClick: () => {
          setProfileStack([]);
          setTab('matchday');
        },
        icon: <Play className="w-3.5 h-3.5" />,
      };
    }
    if (seasonComplete) {
      return {
        label: `Start Season ${career.season + 1}`,
        onClick: handleStartNextSeason,
        icon: <Play className="w-3.5 h-3.5" />,
      };
    }
    return {
      label: `Play Matchday ${career.currentWeek}`,
      onClick: handlePlayMatchday,
      icon: <Play className="w-3.5 h-3.5" />,
    };
  })();

  const activeProfile = profileStack.length > 0 ? profileStack[profileStack.length - 1] : null;

  const navigateTab = (nextTab: ActiveTab, clubSub?: 'board' | 'history' | 'facilities' | 'staff') => {
    setProfileStack([]);
    if (clubSub) setClubInitialTab(clubSub);
    else if (nextTab === 'club') setClubInitialTab('board');
    setTab(nextTab);
  };

  const handleOpenClub = (clubId: string) => {
    if (!career.clubs[clubId]) return;
    if (clubId === career.userClubId) {
      navigateTab('club', 'board');
      return;
    }
    setProfileStack((prev) => {
      const top = prev[prev.length - 1];
      if (top && top.kind === 'club' && top.id === clubId) return prev;
      return [...prev, { kind: 'club', id: clubId }];
    });
  };

  const handleOpenPlayer = (playerId: string) => {
    setProfileStack((prev) => {
      const top = prev[prev.length - 1];
      if (top && top.kind === 'player' && top.id === playerId) return prev;
      return [...prev, { kind: 'player', id: playerId }];
    });
  };

  const handleProfileBack = () => {
    setProfileStack((prev) => prev.slice(0, -1));
  };

  const unreadInboxCount = (career.inbox ?? []).filter((m) => !m.read).length;

  // Strict career sidebar — NO permanent "Live Match" tab!
  const navItems: Array<{ id: ActiveTab; label: string; icon: typeof LayoutDashboard; badge?: number }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'inbox', label: 'Inbox', icon: Mail, badge: unreadInboxCount > 0 ? unreadInboxCount : undefined },
    { id: 'squad', label: 'Squad', icon: Users },
    { id: 'tactics', label: 'Tactics', icon: ClipboardList },
    { id: 'training', label: 'Training', icon: Dumbbell },
    { id: 'schedule', label: 'Schedule', icon: CalendarDays },
    { id: 'academy', label: 'Academy', icon: GraduationCap },
    { id: 'transfers', label: 'Transfers', icon: ArrowLeftRight },
    { id: 'social', label: 'Social', icon: Hash },
    { id: 'finances', label: 'Finances', icon: Landmark },
    { id: 'club', label: 'Club', icon: Building2 },
    { id: 'league', label: 'League', icon: Trophy },
  ];

  return (
    <div className="h-screen overflow-hidden bg-[#11161A] text-[#E6ECF1] flex">
      {/* Fixed Left Sidebar */}
      <aside className="w-[196px] shrink-0 h-screen bg-[#151B20] border-r border-[#2A343D] flex flex-col justify-between p-2.5 select-none">
        <div className="space-y-2.5">
          {/* Brand */}
          <button
            onClick={() => navigateTab('dashboard')}
            className="w-full text-left px-1 focus:outline-none"
          >
            <div className="font-display text-2xl font-bold tracking-tight text-white leading-none">
              Touchline Empire
            </div>
            <div className="text-[11px] text-[#6A7985] mt-1 font-mono tabular-nums">
              Season {career.season} · Wk {Math.min(career.currentWeek, career.totalWeeks)}/{career.totalWeeks}
            </div>
          </button>

          {/* Active Club Card with Custom Crest */}
          <button
            onClick={() => handleOpenClub(userClub.id)}
            className="w-full text-left bg-[#181F25] border border-[#2A343D] hover:border-[#2EA043]/60 rounded-[3px] p-2 flex items-center gap-2.5 transition-colors"
          >
            <ClubLogo
              clubId={userClub.id}
              primaryColor={userClub.primaryColor}
              secondaryColor={userClub.secondaryColor}
              shortName={userClub.shortName}
              size={32}
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate leading-tight">
                {userClub.name}
              </div>
              <div className="text-[10.5px] text-[#94A3B0] truncate">
                {career.managerName}
              </div>
            </div>
          </button>

          {/* Primary Navigation */}
          <nav className="space-y-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = !activeProfile && tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => navigateTab(item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[2px] text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#202F2A] text-[#E6ECF1] font-semibold'
                      : 'text-[#94A3B0] hover:text-[#E6ECF1] hover:bg-[#1C242B]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#3FB950]' : 'text-[#6A7985]'}`} />
                    {item.label}
                  </span>
                  {item.badge !== undefined && (
                    <span className="px-1.5 py-0 text-[10px] font-bold tabular-nums rounded-[2px] bg-[#238636] text-white leading-4">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Matchday Action & Club Switcher */}
        <div className="space-y-1.5 pt-2.5 border-t border-[#2A343D]">
          <button
            onClick={primaryAction.onClick}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#238636] text-white rounded-[2px] hover:bg-[#2EA043] transition-colors whitespace-nowrap"
          >
            {primaryAction.icon}
            {primaryAction.label}
          </button>

          <button
            onClick={() => {
              setSaveSlots(listSaveSlots());
              setShowSaveModal(true);
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#181F25] border border-[#2A343D] text-[#C9D3DC] rounded-[2px] hover:border-[#3B4854] hover:text-white transition-colors whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5 text-[#3FB950]" />
            Save Game
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={handleOpenClubSelect}
              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium bg-[#181F25] border border-[#2A343D] text-[#C9D3DC] rounded-[2px] hover:border-[#3B4854] hover:text-white transition-colors whitespace-nowrap"
            >
              <Shield className="w-3 h-3" />
              Clubs
            </button>
            <button
              onClick={() => {
                setIsRunning(false);
                workerRef.current?.postMessage({ type: 'PAUSE' });
                setSaveSlots(listSaveSlots());
                setAppScreen('menu');
              }}
              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium bg-[#181F25] border border-[#2A343D] text-[#C9D3DC] rounded-[2px] hover:border-[#3B4854] hover:text-white transition-colors whitespace-nowrap"
            >
              <Home className="w-3 h-3" />
              Menu
            </button>
          </div>

          <div className="flex items-center justify-between gap-1 px-1 pt-0.5 text-[10px] text-[#6A7985]">
            <span>UI Scale</span>
            <div className="flex items-center gap-0.5 p-0.5 bg-[#11161A] border border-[#2A343D] rounded">
              {(
                [
                  { id: 'compact', label: 'S' },
                  { id: 'medium', label: 'M' },
                  { id: 'standard', label: 'L' },
                ] as const
              ).map((sc) => (
                <button
                  key={sc.id}
                  onClick={() => setUiScale(sc.id)}
                  title={`${sc.id[0].toUpperCase()}${sc.id.slice(1)} UI scale`}
                  className={`px-1.5 py-0.5 font-mono text-[9.5px] rounded transition-colors ${
                    uiScale === sc.id
                      ? 'bg-[#238636] text-white font-bold'
                      : 'text-[#94A3B0] hover:text-white'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between px-1 pt-0.5 text-[10.5px] text-[#6A7985]">
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              Saved locally
            </span>
            <button
              onClick={handleResetCareer}
              className="text-[#94A3B0] hover:text-[#FCA5A5] transition-colors whitespace-nowrap"
            >
              Reset
            </button>
          </div>
        </div>
      </aside>

      {/* Main Single-Screen Content Viewport */}
      <main className="flex-1 min-w-0 h-screen overflow-hidden flex flex-col p-2">
        {activeProfile?.kind === 'club' && (
          <ClubProfileView
            career={career}
            clubId={activeProfile.id}
            onBack={handleProfileBack}
            onOpenClub={handleOpenClub}
            onOpenPlayer={handleOpenPlayer}
          />
        )}

        {activeProfile?.kind === 'player' && (
          <PlayerProfileView
            career={career}
            playerId={activeProfile.id}
            onBack={handleProfileBack}
            onOpenClub={handleOpenClub}
            onNegotiateContract={(playerId: string, offer: ContractOffer, round: number) => {
              const res = negotiatePlayerContract(career, playerId, offer, round);
              if (res.outcome === 'accepted' || res.outcome === 'rejected') setCareer(res.state);
              return res;
            }}
            onBuyListing={(listingId) => {
              const res = buyTransferPlayer(career, listingId);
              if (!res.error) setCareer(res.state);
              return { error: res.error };
            }}
            onPromoteAcademy={(playerId) => {
              const res = promoteAcademyPlayer(career, playerId);
              if (!res.error) setCareer(res.state);
              return { error: res.error };
            }}
            onLoanPlayer={(playerId) => {
              const res = loanOutPlayer(career, playerId);
              if (!res.error) setCareer(res.state);
              return { error: res.error, clubName: res.clubName };
            }}
            onRecallLoan={(playerId) => {
              const res = recallLoanPlayer(career, playerId);
              if (!res.error) setCareer(res.state);
              return { error: res.error };
            }}
          />
        )}

        {!activeProfile && tab === 'dashboard' && (
          <DashboardView
            career={career}
            onPlayMatchday={handlePlayMatchday}
            onQuickSimWeek={handleQuickSimWeek}
            onStartNextSeason={handleStartNextSeason}
            onTeamTalk={(tone) => {
              const res = giveTeamTalk(career, tone);
              if (!res.error) setCareer(res.state);
              return res.error;
            }}
            onOpenClub={handleOpenClub}
            onOpenPlayer={handleOpenPlayer}
            onNavigate={(nextTab) => navigateTab(nextTab)}
          />
        )}

        {!activeProfile && tab === 'inbox' && (
          <InboxView
            career={career}
            onMarkRead={(msgId) => setCareer((prev) => (prev ? markInboxMessageRead(prev, msgId) : prev))}
            onMarkAllRead={() => setCareer((prev) => (prev ? markAllInboxRead(prev) : prev))}
            onRespondBid={(bidId, action, counterFee) => {
              const res = respondToTransferBid(career, bidId, action, counterFee);
              setCareer(res.state);
              setToast({ text: res.message, tone: res.error ? 'error' : 'ok' });
            }}
            onRespondSponsor={(dealId, accept) => {
              const res = respondToSponsorDeal(career, dealId, accept);
              setCareer(res.state);
              setToast({ text: res.message, tone: res.error ? 'error' : 'ok' });
            }}
            onOpenPlayer={handleOpenPlayer}
            onOpenClub={handleOpenClub}
            onNavigateFinances={() => navigateTab('finances')}
          />
        )}

        {!activeProfile && tab === 'squad' && (
          <SquadHubView
            career={career}
            onSwapPlayers={handleSwapPlayers}
            onNegotiateContract={(playerId: string, offer: ContractOffer, round: number) => {
              const res = negotiatePlayerContract(career, playerId, offer, round);
              if (res.outcome === 'accepted' || res.outcome === 'rejected') setCareer(res.state);
              return res;
            }}
            onPromoteYouth={() => {
              const res = promoteYouthProspect(career);
              if (!res.error) setCareer(res.state);
              return { error: res.error };
            }}
            onLoanPlayer={(playerId) => {
              const res = loanOutPlayer(career, playerId);
              if (!res.error) setCareer(res.state);
              return { error: res.error, clubName: res.clubName };
            }}
            onRecallLoan={(playerId) => {
              const res = recallLoanPlayer(career, playerId);
              if (!res.error) setCareer(res.state);
              return { error: res.error };
            }}
            onOpenPlayer={handleOpenPlayer}
          />
        )}

        {!activeProfile && tab === 'training' && (
          <TrainingView
            career={career}
            onUpdateTraining={handleUpdateTraining}
            onOpenPlayer={handleOpenPlayer}
          />
        )}

        {!activeProfile && tab === 'tactics' && (
          <div className="h-full min-h-0 overflow-hidden">
            <TacticsView
              homeSquad={buildEngineSquad(userClub)}
              homeTactic={userClub.tactic}
              hideOpponent={true}
              benchPlayers={userClub.players.filter((p) => !p.isStarter && !p.loanOutClubName)}
              allPlayers={userClub.players}
              playerRatings={Object.fromEntries(userClub.players.map((p) => [p.id, p.overall]))}
              defaultFormation={userClub.defaultFormation}
              season={career.season}
              currentWeek={career.currentWeek}
              totalWeeks={career.totalWeeks}
              onSwapSub={handleSwapPlayers}
              onOpenPlayer={handleOpenPlayer}
              onUpdateTactic={(side, next) => {
                if (side === 'home') handleUpdateUserTactic(next);
              }}
            />
          </div>
        )}

        {!activeProfile && tab === 'schedule' && (
          <ScheduleView
            career={career}
            onSimToWeek={handleSimToWeek}
            onPlayMatchday={handlePlayMatchday}
            onOpenClub={handleOpenClub}
          />
        )}

        {!activeProfile && tab === 'academy' && (
          <AcademyView
            career={career}
            onPromoteProspect={(playerId) => {
              const res = promoteAcademyPlayer(career, playerId);
              if (!res.error) setCareer(res.state);
              return { error: res.error };
            }}
            onReleaseProspect={(playerId) => setCareer(releaseAcademyPlayer(career, playerId))}
            onScoutNewIntake={(focusPos: 'ALL' | PositionGroup) => {
              const res = scoutNewAcademyIntake(career, focusPos);
              if (!res.error) setCareer(res.state);
              return { error: res.error };
            }}
            onSetFocus={(playerId, focus) =>
              setCareer(setAcademyPlayerFocus(career, playerId, focus))
            }
            onSetMentor={(playerId, mentorId) =>
              setCareer(setAcademyPlayerMentor(career, playerId, mentorId))
            }
            onDeepScout={(playerId) => {
              const res = scoutAcademyProspect(career, playerId);
              if (!res.error) setCareer(res.state);
              return { error: res.error };
            }}
            onOpenPlayer={handleOpenPlayer}
            onOpenClubFacilities={() => navigateTab('club', 'facilities')}
          />
        )}

        {!activeProfile && tab === 'transfers' && (
          <TransfersFinancesView
            career={career}
            onBuyPlayer={(listingId) => {
              const res = buyTransferPlayer(career, listingId);
              if (!res.error) setCareer(res.state);
              return { error: res.error };
            }}
            onSellPlayer={(playerId) => {
              const res = sellSquadPlayer(career, playerId);
              if (!res.error) setCareer(res.state);
              return { error: res.error };
            }}
            onOpenPlayer={handleOpenPlayer}
            onOpenClub={handleOpenClub}
          />
        )}

        {!activeProfile && tab === 'social' && (
          <SocialMediaView
            career={career}
            onOpenClub={handleOpenClub}
            onOpenPlayer={handleOpenPlayer}
          />
        )}

        {!activeProfile && tab === 'finances' && (
          <FinancesView
            career={career}
            onAdjustBudget={(delta) => setCareer(adjustBudgetAllocation(career, delta))}
            onChangeTicketTier={(tier: TicketPriceTier) => setCareer(setTicketPriceTier(career, tier))}
            onOpenInbox={() => navigateTab('inbox')}
          />
        )}

        {!activeProfile && tab === 'club' && (
          <ClubView
            key={clubInitialTab}
            career={career}
            initialTab={clubInitialTab}
            onOpenClub={handleOpenClub}
            onUpgradeFacility={(key: keyof ClubFacilities) => {
              const res = upgradeFacility(career, key);
              if (!res.error) setCareer(res.state);
              return { error: res.error };
            }}
            onRequestBoardFunds={() => {
              const res = requestBoardTransferFunds(career);
              if (!res.error) setCareer(res.state);
              return { error: res.error, granted: res.granted };
            }}
            onHireStaff={(candidate: StaffMember) => {
              const res = hireStaffMember(career, candidate);
              if (!res.error) setCareer(res.state);
              return { error: res.error };
            }}
          />
        )}

        {!activeProfile && tab === 'league' && (
          <LeagueView
            career={career}
            records={records}
            onLoadRecord={handleLoadRecord}
            onDeleteRecord={(id) => setRecords(deleteMatchRecord(id))}
            onClearRecords={() => setRecords(clearMatchRecords())}
            onExportRecord={(rec) => exportRecordAsJson(rec)}
            onOpenClub={handleOpenClub}
            onOpenPlayer={handleOpenPlayer}
          />
        )}

        {/* Matchday screen ONLY opens during an actual scheduled fixture (or saved replay) */}
        {!activeProfile && tab === 'matchday' && matchActive && activeHomeSquad && activeAwaySquad && activeHomeTactic && activeAwayTactic && (
          <div className="h-full min-h-0 flex flex-col gap-2.5 overflow-hidden">
            {/* Scoreboard */}
            <div className="shrink-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] px-4 py-2 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <ClubLogo
                  clubId={homeClubMeta?.id}
                  primaryColor={activeHomeSquad.primaryColor}
                  secondaryColor={homeClubMeta?.secondaryColor}
                  shortName={activeHomeSquad.shortName}
                  size={30}
                />
                <div className="min-w-0">
                  <button
                    onClick={() => homeClubMeta && handleOpenClub(homeClubMeta.id)}
                    className="font-display text-xl font-semibold text-white hover:text-[#3FB950] transition-colors leading-none truncate block text-left"
                  >
                    {activeHomeSquad.name}
                  </button>
                  {activeFixture && userIsHome && (
                    <div className="text-[10.5px] font-mono text-[#94A3B0] mt-0.5">
                      {activeHomeTactic.formation}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <span className="font-display text-3xl font-bold tabular-nums text-white leading-none">
                  {st?.home.goals ?? 0} – {st?.away.goals ?? 0}
                </span>
                <div className="text-left">
                  <div className="font-mono text-xs font-semibold tabular-nums text-[#2EA043] leading-tight">
                    {minStr}
                  </div>
                  <div className="font-mono text-[10px] text-[#94A3B0] uppercase leading-tight">
                    {activeFixture
                      ? `WK ${activeFixture.week} · ${(hudFrame?.phase ?? 'KICK_OFF').replace(/_/g, ' ')}`
                      : 'REPLAY'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="text-right min-w-0">
                    <button
                      onClick={() => awayClubMeta && handleOpenClub(awayClubMeta.id)}
                      className="font-display text-xl font-semibold text-white hover:text-[#3FB950] transition-colors leading-none truncate block ml-auto text-right"
                    >
                      {activeAwaySquad.name}
                    </button>
                    {activeFixture && !userIsHome && (
                      <div className="text-[10.5px] font-mono text-[#94A3B0] mt-0.5">
                        {activeAwayTactic.formation}
                      </div>
                    )}
                  </div>
                  <ClubLogo
                    clubId={awayClubMeta?.id}
                    primaryColor={activeAwaySquad.primaryColor}
                    secondaryColor={awayClubMeta?.secondaryColor}
                    shortName={activeAwaySquad.shortName}
                    size={30}
                  />
                </div>

                <div className="h-6 w-px bg-[#2A343D]" />

                <div className="flex items-center gap-0.5 p-0.5 bg-[#11161A] border border-[#2A343D] rounded-[2px]">
                  <button
                    onClick={() => setViewMode('2d')}
                    className={`px-2 py-1 text-[11px] font-mono font-semibold rounded transition-colors ${
                      viewMode === '2d' ? 'bg-[#238636] text-white' : 'text-[#94A3B0] hover:text-white'
                    }`}
                  >
                    2D
                  </button>
                  <button
                    onClick={() => setViewMode('3d')}
                    className={`px-2 py-1 text-[11px] font-mono font-semibold rounded transition-colors ${
                      viewMode === '3d' ? 'bg-[#238636] text-white' : 'text-[#94A3B0] hover:text-white'
                    }`}
                  >
                    3D
                  </button>
                </div>
              </div>
            </div>

            {/* Post-Match Result Banner */}
            {finishedSummary && (
              <div className="shrink-0 bg-[#181F25] border border-[#2EA043] rounded-[3px] px-4 py-2 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-semibold text-[#3FB950]">Full Time</span>
                  <span className="font-display text-lg font-bold text-white">
                    {activeHomeSquad.shortName} {finishedSummary.scoreHome} – {finishedSummary.scoreAway} {activeAwaySquad.shortName}
                  </span>
                  <span className="font-mono text-[#94A3B0] tabular-nums hidden sm:inline">
                    xG {finishedSummary.stats.home.xG.toFixed(2)}–{finishedSummary.stats.away.xG.toFixed(2)} · Shots {finishedSummary.stats.home.shots}–{finishedSummary.stats.away.shots}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleSaveRecord}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#11161A] border border-[#2A343D] text-[#C9D3DC] rounded hover:border-[#2EA043] hover:text-white transition-colors whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Replay
                  </button>
                  {activeFixture ? (
                    <button
                      onClick={handleConfirmMatchResult}
                      className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold bg-[#238636] text-white rounded hover:bg-[#3FB950] transition-colors whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Confirm Result &amp; Advance
                    </button>
                  ) : (
                    <button
                      onClick={handleCloseReplay}
                      className="px-3 py-1 text-xs font-semibold bg-[#238636] text-white rounded hover:bg-[#3FB950] transition-colors whitespace-nowrap"
                    >
                      Close Replay
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* 3D / 2D Viewport */}
            <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden">
              {viewMode === '3d' ? (
                <Pitch3DCanvas
                  frameRef={frameRef}
                  prevFrameRef={prevFrameRef}
                  lastFrameTimeRef={lastFrameTimeRef}
                  homeSquad={activeHomeSquad}
                  awaySquad={activeAwaySquad}
                  showAnchors={showAnchors}
                  showOffsideLines={showOffsideLines}
                  pitchCondition={activePitch}
                />
              ) : (
                <PitchCanvas
                  frameRef={frameRef}
                  prevFrameRef={prevFrameRef}
                  lastFrameTimeRef={lastFrameTimeRef}
                  homeSquad={activeHomeSquad}
                  awaySquad={activeAwaySquad}
                  showAnchors={showAnchors}
                  showOffsideLines={showOffsideLines}
                  speed={speed}
                />
              )}
            </div>

            {/* Compact Playback Dock */}
            <div className="shrink-0 bg-[#181F25] border border-[#2A343D] rounded-[3px] px-3.5 py-2 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={handleTogglePlay}
                  className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold bg-[#238636] text-white rounded hover:bg-[#3FB950] transition-colors whitespace-nowrap"
                >
                  {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {isRunning ? 'Pause' : finishedSummary ? 'Replay' : 'Play'}
                </button>
                <button
                  onClick={() => workerRef.current?.postMessage({ type: 'STEP_ONE' })}
                  title="Step 1 tick (0.1s)"
                  className="p-1.5 bg-[#11161A] border border-[#2A343D] text-[#C9D3DC] rounded hover:border-[#2EA043] hover:text-white transition-colors"
                >
                  <StepForward className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => workerRef.current?.postMessage({ type: 'INSTANT_FINISH' })}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#11161A] border border-[#2A343D] text-[#C9D3DC] rounded hover:border-[#2EA043] hover:text-white transition-colors whitespace-nowrap"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  Finish
                </button>
                <button
                  onClick={() =>
                    loadConfigIntoWorker(
                      {
                        seed: activeSeed,
                        homeSquad: activeHomeSquad,
                        awaySquad: activeAwaySquad,
                        homeTactic: activeHomeTactic,
                        awayTactic: activeAwayTactic,
                        homeAdvantage: true,
                        pitchCondition: activePitch,
                      },
                      false
                    )
                  }
                  className="p-1.5 bg-[#11161A] border border-[#2A343D] text-[#C9D3DC] rounded hover:border-[#2EA043] hover:text-white transition-colors"
                  title="Restart match"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1">
                {SPEEDS.map((sp) => (
                  <button
                    key={sp}
                    onClick={() => handleSpeedChange(sp)}
                    className={`px-1.5 py-0.5 text-[11px] font-mono rounded transition-colors ${
                      speed === sp ? 'bg-[#2EA043]/20 text-[#2EA043] font-semibold' : 'text-[#94A3B0] hover:text-white'
                    }`}
                  >
                    {sp}×
                  </button>
                ))}
              </div>

              {st && (
                <div className="hidden xl:flex items-center gap-4 font-mono text-[11px] tabular-nums">
                  <StatInline label="xG" h={st.home.xG.toFixed(2)} a={st.away.xG.toFixed(2)} />
                  <StatInline label="SH" h={`${st.home.shots}`} a={`${st.away.shots}`} />
                  <StatInline label="POSS" h={`${st.homePossessionPct.toFixed(0)}%`} a={`${st.awayPossessionPct.toFixed(0)}%`} />
                  <StatInline
                    label="PAS"
                    h={`${st.home.passesAttempted ? Math.round((st.home.passesCompleted / st.home.passesAttempted) * 100) : 0}%`}
                    a={`${st.away.passesAttempted ? Math.round((st.away.passesCompleted / st.away.passesAttempted) * 100) : 0}%`}
                  />
                </div>
              )}

              <div className="flex items-center gap-3 text-[11px] text-[#C9D3DC]">
                <label className="inline-flex items-center gap-1 cursor-pointer whitespace-nowrap">
                  <input type="checkbox" checked={showOffsideLines} onChange={(e) => setShowOffsideLines(e.target.checked)} />
                  Offside
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer whitespace-nowrap">
                  <input type="checkbox" checked={showAnchors} onChange={(e) => setShowAnchors(e.target.checked)} />
                  Anchors
                </label>
                <button
                  onClick={() => setTab('tactics')}
                  className="px-2 py-0.5 bg-[#11161A] border border-[#2A343D] text-[#C9D3DC] rounded hover:border-[#2EA043] hover:text-white transition-colors whitespace-nowrap"
                >
                  Tactics
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {showSaveModal && (
        <SaveGameModal
          mode="both"
          slots={saveSlots}
          currentCareer={career}
          onClose={() => setShowSaveModal(false)}
          onSaveSlot={handleSaveToSlot}
          onLoadSlot={handleLoadSaveSlot}
          onDeleteSlot={handleDeleteSaveSlot}
        />
      )}

      {toast && (
        <div
          className={`fixed top-3 right-3 z-50 px-3.5 py-2 text-[12px] font-semibold rounded-[2px] border shadow-lg max-w-sm ${
            toast.tone === 'error'
              ? 'bg-[#2A191C] border-rose-500/50 text-rose-200'
              : 'bg-[#182620] border-[#238636]/70 text-[#E6EDF3]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

function StatInline({ label, h, a }: { label: string; h: string; a: string }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <span className="text-[#6A7985] font-sans text-[10px]">{label}</span>
      <span className="text-[#F87171]">{h}</span>
      <span className="text-[#3B4854]">/</span>
      <span className="text-[#60A5FA]">{a}</span>
    </span>
  );
}
