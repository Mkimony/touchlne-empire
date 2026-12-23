import { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  StepForward,
  FastForward,
  RotateCcw,
  Shuffle,
  Save,
  Download,
  Trash2,
} from 'lucide-react';
import {
  ENGINE_VERSION,
  MatchConfig,
  MatchFrame,
  MatchRecord,
  MatchSummary,
  PitchCondition,
  Squad,
  TeamSide,
  TeamTactic,
} from './engine/types.ts';
import {
  createIronbridgeSquad,
  createMirroredSquad,
  createNorthstarSquad,
} from './engine/squads.ts';
import { createDefaultTactic } from './engine/roles.ts';
import {
  clearMatchRecords,
  deleteMatchRecord,
  exportRecordAsJson,
  isEngineVersionCompatible,
  loadMatchRecords,
  saveMatchRecord,
} from './engine/storage.ts';
import type { LiveOutMessage } from './workers/liveMatchWorker.ts';
import { PitchCanvas } from './components/PitchCanvas.tsx';
import { Pitch3DCanvas } from './components/Pitch3DCanvas.tsx';
import { TacticsView } from './components/TacticsView.tsx';
import { SimLabView } from './components/SimLabView.tsx';

type ActiveTab = 'live' | 'tactics' | 'lab';
type MatchupPreset = 'contrasting' | 'mirrored';
type EngineViewMode = '2d' | '3d';

const SPEEDS = [1, 2, 4, 8, 16];

export default function App() {
  const [tab, setTab] = useState<ActiveTab>('live');
  const [matchup, setMatchup] = useState<MatchupPreset>('contrasting');
  const [homeSquad, setHomeSquad] = useState<Squad>(() => createNorthstarSquad());
  const [awaySquad, setAwaySquad] = useState<Squad>(() => createIronbridgeSquad());
  const [homeTactic, setHomeTactic] = useState<TeamTactic>(() =>
    createDefaultTactic('4-3-3', createNorthstarSquad(), { mentality: 'positive', passingDirectness: 34, pressing: 64, tempo: 48 })
  );
  const [awayTactic, setAwayTactic] = useState<TeamTactic>(() =>
    createDefaultTactic('4-4-2', createIronbridgeSquad(), { mentality: 'cautious', defensiveLine: 36, passingDirectness: 72, pressing: 42, tempo: 66 })
  );

  const [seed, setSeed] = useState<number>(202601);
  const [homeAdvantage, setHomeAdvantage] = useState<boolean>(true);
  const [pitchCondition, setPitchCondition] = useState<PitchCondition>('lush');
  const [showAnchors, setShowAnchors] = useState<boolean>(false);
  const [showOffsideLines, setShowOffsideLines] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<EngineViewMode>('3d');

  const [speed, setSpeed] = useState<number>(1);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [hudFrame, setHudFrame] = useState<MatchFrame | null>(null);
  const [finishedSummary, setFinishedSummary] = useState<MatchSummary | null>(null);
  const [records, setRecords] = useState<MatchRecord[]>(() => loadMatchRecords());

  // Refs shared directly with PitchCanvas for smooth 60 FPS lerp with zero React render lag
  const workerRef = useRef<Worker | null>(null);
  const frameRef = useRef<MatchFrame | null>(null);
  const prevFrameRef = useRef<MatchFrame | null>(null);
  const lastFrameTimeRef = useRef<number>(0);

  const buildConfig = (
    overrideSeed?: number,
    overrideHSq?: Squad,
    overrideASq?: Squad,
    overrideHT?: TeamTactic,
    overrideAT?: TeamTactic
  ): MatchConfig => ({
    seed: overrideSeed ?? seed,
    homeSquad: overrideHSq ?? homeSquad,
    awaySquad: overrideASq ?? awaySquad,
    homeTactic: overrideHT ?? homeTactic,
    awayTactic: overrideAT ?? awayTactic,
    homeAdvantage,
    pitchCondition,
  });

  const initMatch = (config: MatchConfig, autoStart: boolean) => {
    prevFrameRef.current = null;
    frameRef.current = null;
    setFinishedSummary(null);
    workerRef.current?.postMessage({
      type: 'INIT',
      config,
      autoStart,
      speed,
    });
  };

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
      // Throttle React HUD stats to ~8 Hz while canvas interpolates at full 60 FPS
      if (now - lastHudUpdate > 120 || !msg.isRunning || msg.frame.tick <= 2) {
        lastHudUpdate = now;
        setHudFrame(msg.frame);
      }
    };

    worker.postMessage({
      type: 'INIT',
      config: buildConfig(),
      autoStart: false,
      speed: 1,
    });

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTogglePlay = () => {
    if (finishedSummary) {
      initMatch(buildConfig(), true);
      return;
    }
    workerRef.current?.postMessage({ type: isRunning ? 'PAUSE' : 'PLAY' });
  };

  const handleSpeedChange = (nextSpeed: number) => {
    setSpeed(nextSpeed);
    workerRef.current?.postMessage({ type: 'SET_SPEED', speed: nextSpeed });
  };

  const handleMatchupSwitch = (preset: MatchupPreset) => {
    setMatchup(preset);
    if (preset === 'mirrored') {
      const h = createMirroredSquad('home', 0);
      const a = createMirroredSquad('away', 0);
      const ht = createDefaultTactic('4-3-3', h);
      const at = createDefaultTactic('4-3-3', a);
      setHomeSquad(h);
      setAwaySquad(a);
      setHomeTactic(ht);
      setAwayTactic(at);
      setHomeAdvantage(false);
      initMatch(
        { seed, homeSquad: h, awaySquad: a, homeTactic: ht, awayTactic: at, homeAdvantage: false, pitchCondition },
        false
      );
    } else {
      const h = createNorthstarSquad();
      const a = createIronbridgeSquad();
      const ht = createDefaultTactic('4-3-3', h, { mentality: 'positive', passingDirectness: 34, pressing: 64, tempo: 48 });
      const at = createDefaultTactic('4-4-2', a, { mentality: 'cautious', defensiveLine: 36, passingDirectness: 72, pressing: 42, tempo: 66 });
      setHomeSquad(h);
      setAwaySquad(a);
      setHomeTactic(ht);
      setAwayTactic(at);
      setHomeAdvantage(true);
      initMatch(
        { seed, homeSquad: h, awaySquad: a, homeTactic: ht, awayTactic: at, homeAdvantage: true, pitchCondition },
        false
      );
    }
  };

  const handleUpdateTactic = (side: TeamSide, next: TeamTactic) => {
    if (side === 'home') setHomeTactic(next);
    else setAwayTactic(next);
    workerRef.current?.postMessage({ type: 'UPDATE_TACTIC', team: side, tactic: next });
  };

  const handleRandomSeed = () => {
    const next = Math.floor(Math.random() * 900000) + 100000;
    setSeed(next);
    initMatch(buildConfig(next), false);
  };

  const handleSaveRecord = () => {
    if (!finishedSummary) return;
    const record: MatchRecord = {
      id: `${seed}-${Date.now()}`,
      savedAt: new Date().toISOString(),
      engineVersion: ENGINE_VERSION,
      label: `${homeSquad.shortName} vs ${awaySquad.shortName}`,
      recipe: {
        engineVersion: ENGINE_VERSION,
        matchSeed: seed,
        homeAdvantage,
        pitchCondition,
        homeSquad,
        awaySquad,
        homeTactic,
        awayTactic,
        commands: [],
      },
      summary: finishedSummary,
    };
    setRecords(saveMatchRecord(record));
  };

  const handleLoadRecipe = (rec: MatchRecord) => {
    setHomeSquad(rec.recipe.homeSquad);
    setAwaySquad(rec.recipe.awaySquad);
    setHomeTactic(rec.recipe.homeTactic);
    setAwayTactic(rec.recipe.awayTactic);
    setSeed(rec.recipe.matchSeed);
    setHomeAdvantage(rec.recipe.homeAdvantage);
    setPitchCondition(rec.recipe.pitchCondition);
    setTab('live');
    initMatch(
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

  const handleInspectSeedFromLab = (targetSeed: number) => {
    setSeed(targetSeed);
    setTab('live');
    const h = matchup === 'mirrored' ? createMirroredSquad('home', 0) : homeSquad;
    const a = matchup === 'mirrored' ? createMirroredSquad('away', 0) : awaySquad;
    const ht = matchup === 'mirrored' ? createDefaultTactic('4-3-3', h) : homeTactic;
    const at = matchup === 'mirrored' ? createDefaultTactic('4-3-3', a) : awayTactic;
    initMatch({ seed: targetSeed, homeSquad: h, awaySquad: a, homeTactic: ht, awayTactic: at, homeAdvantage, pitchCondition }, true);
  };

  const st = hudFrame?.stats;
  const minStr = hudFrame
    ? `${String(Math.floor(hudFrame.timeSec / 60)).padStart(2, '0')}:${String(Math.floor(hudFrame.timeSec % 60)).padStart(2, '0')}`
    : '00:00';

  return (
    <div className="min-h-screen bg-[#0B111B] text-[#E2E8F0] flex flex-col">
      {/* Clean 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-20 bg-[#0B111B]/95 border-b border-[#243247] backdrop-blur-sm">
        <div className="max-w-[1380px] mx-auto px-5 h-14 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setTab('live');
            }}
            className="font-display text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            Touchline Empire
          </a>

          <nav className="flex items-center gap-6 text-sm font-medium">
            {(
              [
                { id: 'live', label: 'Live Match' },
                { id: 'tactics', label: 'Tactics' },
                { id: 'lab', label: 'Sim Lab' },
              ] as Array<{ id: ActiveTab; label: string }>
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  tab === item.id
                    ? 'text-white border-[#10B981]'
                    : 'text-[#94A3B8] border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <button
            onClick={() => {
              if (tab !== 'live') setTab('live');
              handleTogglePlay();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-[#10B981] text-[#061210] rounded-md hover:bg-[#34D399] transition-colors whitespace-nowrap shrink-0"
          >
            {isRunning && tab === 'live' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isRunning && tab === 'live' ? 'Pause' : finishedSummary ? 'Replay Seed' : 'Start Match'}
          </button>
        </div>
      </header>

      {/* Main Viewport */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-5 py-6">
        {tab === 'live' && (
          <div className="space-y-5">
            {/* Compact Match Setup Strip */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#243247] pb-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1 p-1 bg-[#131C2B] border border-[#243247] rounded-lg">
                  <button
                    onClick={() => handleMatchupSwitch('contrasting')}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      matchup === 'contrasting' ? 'bg-[#1A2538] text-white' : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    Contrasting Clubs
                  </button>
                  <button
                    onClick={() => handleMatchupSwitch('mirrored')}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      matchup === 'mirrored' ? 'bg-[#1A2538] text-white' : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    Mirrored Baseline
                  </button>
                </div>

                {/* 2D / 3D Engine View Toggle */}
                <div className="flex items-center gap-1 p-1 bg-[#131C2B] border border-[#243247] rounded-lg">
                  <button
                    onClick={() => setViewMode('2d')}
                    className={`px-2.5 py-1 text-xs font-mono font-semibold rounded-md transition-colors whitespace-nowrap ${
                      viewMode === '2d' ? 'bg-[#10B981] text-[#061210]' : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    2D
                  </button>
                  <button
                    onClick={() => setViewMode('3d')}
                    className={`px-2.5 py-1 text-xs font-mono font-semibold rounded-md transition-colors whitespace-nowrap ${
                      viewMode === '3d' ? 'bg-[#10B981] text-[#061210]' : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    3D
                  </button>
                </div>

                <label className="inline-flex items-center gap-1.5 text-xs text-[#CBD5E1] cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={homeAdvantage}
                    onChange={(e) => {
                      setHomeAdvantage(e.target.checked);
                      initMatch({ ...buildConfig(), homeAdvantage: e.target.checked }, false);
                    }}
                    className="rounded border-[#243247]"
                  />
                  Home adv.
                </label>

                <select
                  value={pitchCondition}
                  onChange={(e) => {
                    const pc = e.target.value as PitchCondition;
                    setPitchCondition(pc);
                    initMatch({ ...buildConfig(), pitchCondition: pc }, false);
                  }}
                  className="bg-[#131C2B] border border-[#243247] text-xs text-[#E2E8F0] px-2.5 py-1.5 rounded-md focus:outline-none focus:border-[#10B981]"
                >
                  <option value="dry">Pitch: Dry</option>
                  <option value="lush">Pitch: Lush</option>
                  <option value="wet">Pitch: Wet</option>
                </select>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="text-[#94A3B8]">Seed</span>
                <input
                  type="number"
                  value={seed}
                  onChange={(e) => setSeed(Number(e.target.value) || 1)}
                  className="w-24 bg-[#131C2B] border border-[#243247] px-2.5 py-1 rounded font-mono text-xs text-white tabular-nums focus:outline-none focus:border-[#10B981]"
                />
                <button
                  onClick={() => initMatch(buildConfig(), false)}
                  className="px-2.5 py-1 bg-[#131C2B] border border-[#243247] text-[#CBD5E1] rounded hover:border-[#10B981] hover:text-white transition-colors whitespace-nowrap"
                >
                  Load
                </button>
                <button
                  onClick={handleRandomSeed}
                  title="New random seed"
                  className="p-1.5 bg-[#131C2B] border border-[#243247] text-[#CBD5E1] rounded hover:border-[#10B981] hover:text-white transition-colors"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Scoreboard + Phase Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 bg-[#131C2B] border border-[#243247] rounded-lg px-5 py-3">
              <div className="flex items-center gap-3 min-w-[180px]">
                <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: homeSquad.primaryColor }} />
                <span className="font-display text-2xl font-semibold text-white whitespace-nowrap">{homeSquad.name}</span>
                <span className="text-xs font-mono text-[#94A3B8]">{homeTactic.formation}</span>
              </div>

              <div className="flex items-center gap-5">
                <span className="font-display text-4xl font-bold tabular-nums text-white leading-none">
                  {st?.home.goals ?? 0} – {st?.away.goals ?? 0}
                </span>
                <div className="text-left">
                  <div className="font-mono text-sm font-semibold tabular-nums text-[#10B981]">{minStr}</div>
                  <div className="font-mono text-[11px] text-[#94A3B8] uppercase">
                    {(hudFrame?.phase ?? 'KICK_OFF').replace(/_/g, ' ')}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 justify-end min-w-[180px]">
                <span className="text-xs font-mono text-[#94A3B8]">{awayTactic.formation}</span>
                <span className="font-display text-2xl font-semibold text-white whitespace-nowrap">{awaySquad.name}</span>
                <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: awaySquad.primaryColor }} />
              </div>
            </div>

            {/* Dual-Engine Match Viewport (2D Dot Tactical / 3D Stadium & Rigged Players) */}
            <div className="w-full flex justify-center">
              <div className="w-full max-w-[1040px]">
                {viewMode === '3d' ? (
                  <Pitch3DCanvas
                    frameRef={frameRef}
                    prevFrameRef={prevFrameRef}
                    lastFrameTimeRef={lastFrameTimeRef}
                    homeSquad={homeSquad}
                    awaySquad={awaySquad}
                    showAnchors={showAnchors}
                    showOffsideLines={showOffsideLines}
                    pitchCondition={pitchCondition}
                  />
                ) : (
                  <PitchCanvas
                    frameRef={frameRef}
                    prevFrameRef={prevFrameRef}
                    lastFrameTimeRef={lastFrameTimeRef}
                    homeSquad={homeSquad}
                    awaySquad={awaySquad}
                    showAnchors={showAnchors}
                    showOffsideLines={showOffsideLines}
                    speed={speed}
                  />
                )}
              </div>
            </div>

            {/* Minimal Playback Controls Dock */}
            <div className="max-w-[1040px] mx-auto flex flex-wrap items-center justify-between gap-4 bg-[#131C2B] border border-[#243247] rounded-lg px-4 py-2.5">
              <div className="flex items-center gap-2">
                <button
                  onClick={handleTogglePlay}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#10B981] text-[#061210] rounded hover:bg-[#34D399] transition-colors whitespace-nowrap"
                >
                  {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {isRunning ? 'Pause' : finishedSummary ? 'Replay' : 'Play'}
                </button>
                <button
                  onClick={() => workerRef.current?.postMessage({ type: 'STEP_ONE' })}
                  title="Step 1 tick (0.1s)"
                  className="p-1.5 bg-[#0B111B] border border-[#243247] text-[#CBD5E1] rounded hover:border-[#10B981] hover:text-white transition-colors"
                >
                  <StepForward className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => workerRef.current?.postMessage({ type: 'INSTANT_FINISH' })}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#0B111B] border border-[#243247] text-[#CBD5E1] rounded hover:border-[#10B981] hover:text-white transition-colors whitespace-nowrap"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  Instant Finish
                </button>
                <button
                  onClick={() => initMatch(buildConfig(), false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#0B111B] border border-[#243247] text-[#CBD5E1] rounded hover:border-[#10B981] hover:text-white transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              </div>

              <div className="flex items-center gap-1">
                {SPEEDS.map((sp) => (
                  <button
                    key={sp}
                    onClick={() => handleSpeedChange(sp)}
                    className={`px-2 py-1 text-xs font-mono rounded transition-colors ${
                      speed === sp ? 'bg-[#10B981]/20 text-[#10B981] font-semibold' : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {sp}×
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-4 text-xs text-[#CBD5E1]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                  <input type="checkbox" checked={showOffsideLines} onChange={(e) => setShowOffsideLines(e.target.checked)} />
                  Offside lines
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                  <input type="checkbox" checked={showAnchors} onChange={(e) => setShowAnchors(e.target.checked)} />
                  Role anchors
                </label>
                {finishedSummary && (
                  <button
                    onClick={handleSaveRecord}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1A2538] border border-[#10B981]/60 text-[#10B981] rounded hover:bg-[#10B981]/10 transition-colors whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Record
                  </button>
                )}
              </div>
            </div>

            {/* Compact Live Telemetry Table */}
            {st && (
              <div className="max-w-[1040px] mx-auto grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-x-6 gap-y-3 py-3 border-y border-[#243247] font-mono text-xs tabular-nums">
                <StatPair label="xG" h={st.home.xG.toFixed(2)} a={st.away.xG.toFixed(2)} />
                <StatPair label="Shots (SOT)" h={`${st.home.shots} (${st.home.shotsOnTarget})`} a={`${st.away.shots} (${st.away.shotsOnTarget})`} />
                <StatPair label="Possession" h={`${st.homePossessionPct.toFixed(0)}%`} a={`${st.awayPossessionPct.toFixed(0)}%`} />
                <StatPair
                  label="Passes (%)"
                  h={`${st.home.passesCompleted} (${st.home.passesAttempted ? Math.round((st.home.passesCompleted / st.home.passesAttempted) * 100) : 0}%)`}
                  a={`${st.away.passesCompleted} (${st.away.passesAttempted ? Math.round((st.away.passesCompleted / st.away.passesAttempted) * 100) : 0}%)`}
                />
                <StatPair label="Fouls / Yel" h={`${st.home.fouls} / ${st.home.yellowCards}`} a={`${st.away.fouls} / ${st.away.yellowCards}`} />
                <StatPair label="Cor / Off / Pen" h={`${st.home.corners} / ${st.home.offsides} / ${st.home.penalties}`} a={`${st.away.corners} / ${st.away.offsides} / ${st.away.penalties}`} />
              </div>
            )}

            {/* Resilient Saved MatchRecord Ledger */}
            <div className="max-w-[1040px] mx-auto space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <div className="text-xs text-[#94A3B8]">
                  Saved Match Records · stored with full summary stats &amp; event log alongside seed recipe ({ENGINE_VERSION})
                </div>
                {records.length > 0 && (
                  <button
                    onClick={() => setRecords(clearMatchRecords())}
                    className="text-xs text-[#94A3B8] hover:text-[#FCA5A5] transition-colors"
                  >
                    Clear all
                  </button>
                )}
              </div>

              {records.length === 0 ? (
                <p className="text-xs text-[#64748B] py-2">
                  Finish a match and click Save Record to store its resilient box score and deterministic seed recipe.
                </p>
              ) : (
                <div className="bg-[#131C2B] border border-[#243247] rounded-lg divide-y divide-[#243247]">
                  {records.map((rec) => {
                    const compatible = isEngineVersionCompatible(rec.engineVersion);
                    return (
                      <div key={rec.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs">
                        <div className="flex items-center gap-3 font-mono tabular-nums">
                          <span className="font-sans font-medium text-white">{rec.label}</span>
                          <span className="text-[#10B981] font-semibold">
                            {rec.summary.scoreHome}–{rec.summary.scoreAway}
                          </span>
                          <span className="text-[#94A3B8]">
                            xG {rec.summary.stats.home.xG.toFixed(2)}–{rec.summary.stats.away.xG.toFixed(2)}
                          </span>
                          <span className="text-[#64748B]">seed {rec.recipe.matchSeed}</span>
                          <span className={compatible ? 'text-[#94A3B8]' : 'text-[#F59E0B]'}>
                            v{rec.engineVersion}{compatible ? '' : ' (summary locked)'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleLoadRecipe(rec)}
                            className="px-2.5 py-1 bg-[#0B111B] border border-[#243247] text-[#CBD5E1] rounded hover:border-[#10B981] hover:text-white transition-colors"
                          >
                            Load Seed
                          </button>
                          <button
                            onClick={() => exportRecordAsJson(rec)}
                            title="Export JSON"
                            className="p-1 text-[#94A3B8] hover:text-white transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setRecords(deleteMatchRecord(rec.id))}
                            title="Delete"
                            className="p-1 text-[#94A3B8] hover:text-[#FCA5A5] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'tactics' && (
          <TacticsView
            homeSquad={homeSquad}
            awaySquad={awaySquad}
            homeTactic={homeTactic}
            awayTactic={awayTactic}
            onUpdateTactic={handleUpdateTactic}
          />
        )}

        {tab === 'lab' && (
          <SimLabView
            homeSquad={homeSquad}
            awaySquad={awaySquad}
            homeTactic={homeTactic}
            awayTactic={awayTactic}
            pitchCondition={pitchCondition}
            onInspectSeed={handleInspectSeedFromLab}
          />
        )}
      </main>
    </div>
  );
}

function StatPair({ label, h, a }: { label: string; h: string; a: string }) {
  return (
    <div className="space-y-0.5">
      <div className="font-sans text-[11px] text-[#94A3B8]">{label}</div>
      <div className="flex items-center gap-1.5 text-white">
        <span className="text-[#10B981]">{h}</span>
        <span className="text-[#475569]">/</span>
        <span className="text-[#38BDF8]">{a}</span>
      </div>
    </div>
  );
}
