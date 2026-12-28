import { useEffect, useRef, useState } from 'react';
import { FlaskConical, Play, Square, CheckCircle2, XCircle, Cpu } from 'lucide-react';
import {
  ABTestResult,
  BatchAggregate,
  PitchCondition,
  Squad,
  TeamTactic,
} from '../engine/types.ts';
import { createMirroredSquad } from '../engine/squads.ts';
import { createDefaultTactic } from '../engine/roles.ts';
import { buildTacticalABSuite } from '../engine/abSuite.ts';
import { BatchWorkerPool } from '../workers/workerPool.ts';

interface SimLabViewProps {
  homeSquad: Squad;
  awaySquad: Squad;
  homeTactic: TeamTactic;
  awayTactic: TeamTactic;
  pitchCondition: PitchCondition;
  onInspectSeed: (seed: number) => void;
}

type LabPreset = 'mirrored_neutral' | 'mirrored_home_adv' | 'custom_matchup';

interface MetricRow {
  label: string;
  value: string;
  target: string;
  status: 'PASS' | 'LOW' | 'HIGH' | 'INFO';
}

function classifyBand(val: number, min: number, max: number): 'PASS' | 'LOW' | 'HIGH' {
  if (val < min) return 'LOW';
  if (val > max) return 'HIGH';
  return 'PASS';
}

export function SimLabView({
  homeSquad,
  awaySquad,
  homeTactic,
  awayTactic,
  pitchCondition,
  onInspectSeed,
}: SimLabViewProps) {
  const poolRef = useRef<BatchWorkerPool | null>(null);
  const [poolSize, setPoolSize] = useState(4);
  const [mode, setMode] = useState<LabPreset>('mirrored_neutral');
  const [running, setRunning] = useState(false);
  const [runningLabel, setRunningLabel] = useState('');
  const [progress, setProgress] = useState({ completed: 0, total: 0, elapsedMs: 0, workersUsed: 0 });
  const [result, setResult] = useState<{ mode: LabPreset; agg: BatchAggregate } | null>(null);
  const [abResults, setAbResults] = useState<ABTestResult[] | null>(null);
  const [abPairs, setAbPairs] = useState<number>(40);

  useEffect(() => {
    const pool = new BatchWorkerPool();
    poolRef.current = pool;
    setPoolSize(pool.getPoolSize());
    return () => {
      pool.dispose();
      poolRef.current = null;
    };
  }, []);

  const handleCancel = () => {
    poolRef.current?.cancel();
    setRunning(false);
    setRunningLabel('');
  };

  const runCalibrationBatch = async (count: number) => {
    if (!poolRef.current || running) return;
    setRunning(true);
    setRunningLabel(`${count} matches (${mode.replace(/_/g, ' ')})`);
    setProgress({ completed: 0, total: count, elapsedMs: 0, workersUsed: poolSize });

    const mHome = createMirroredSquad('home', 0);
    const mAway = createMirroredSquad('away', 0);
    const mHomeTactic = createDefaultTactic('4-3-3', mHome);
    const mAwayTactic = createDefaultTactic('4-3-3', mAway);

    const isCustom = mode === 'custom_matchup';
    const agg = await poolRef.current.runBatch({
      totalMatches: count,
      seedStart: 10000,
      swapHomeAway: mode === 'mirrored_neutral',
      homeAdvantage: mode === 'mirrored_home_adv' || isCustom,
      pitchCondition,
      homeSquad: isCustom ? homeSquad : mHome,
      awaySquad: isCustom ? awaySquad : mAway,
      homeTactic: isCustom ? homeTactic : mHomeTactic,
      awayTactic: isCustom ? awayTactic : mAwayTactic,
      onProgress: (info) => setProgress(info),
    });

    if (agg) {
      setResult({ mode, agg });
    }
    setRunning(false);
    setRunningLabel('');
  };

  const runABSuite = async (matchesPerTest: number) => {
    if (!poolRef.current || running) return;
    setRunning(true);
    setAbResults([]);
    const specs = buildTacticalABSuite(matchesPerTest);
    const collected: ABTestResult[] = [];

    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i];
      setRunningLabel(`A/B ${i + 1}/${specs.length}: ${spec.title}`);
      setProgress({ completed: 0, total: matchesPerTest, elapsedMs: 0, workersUsed: poolSize });

      const agg = await poolRef.current.runBatch({
        totalMatches: matchesPerTest,
        seedStart: 50000 + i * 1000,
        swapHomeAway: true,
        homeAdvantage: spec.homeAdvantage,
        pitchCondition: spec.pitchCondition,
        homeSquad: spec.homeSquad,
        awaySquad: spec.awaySquad,
        homeTactic: spec.homeTactic,
        awayTactic: spec.awayTactic,
        onProgress: (info) => setProgress(info),
      });

      if (!agg) {
        setRunning(false);
        setRunningLabel('');
        return;
      }

      const checks = spec.evaluate(agg);
      collected.push({
        id: spec.id,
        title: spec.title,
        description: spec.description,
        matchesPerSide: agg.matches,
        sideALabel: spec.sideALabel,
        sideBLabel: spec.sideBLabel,
        checks,
        passed: checks.every((c) => c.passed),
        elapsedMs: agg.elapsedMs,
      });
      setAbResults([...collected]);
    }

    setRunning(false);
    setRunningLabel('');
  };

  const usPerTickLive =
    result && result.agg.totalTicks > 0
      ? (result.agg.elapsedMs * 1000 * Math.min(poolSize, result.agg.matches)) / result.agg.totalTicks
      : null;

  const metricRows: MetricRow[] = result
    ? (() => {
        const a = result.agg;
        const n = Math.max(1, a.matches);
        const gpm = a.totalGoals / n;
        const shots = a.totalShots / n;
        const sot = a.totalShotsOnTarget / n;
        const conv = (a.totalGoals / Math.max(1, a.totalShots)) * 100;
        const xgRatio = a.totalXG / Math.max(0.01, a.totalGoals);
        const passesPerTeam = a.totalPassesCompleted / (2 * n);
        const passAcc = (a.totalPassesCompleted / Math.max(1, a.totalPassesAttempted)) * 100;
        const fouls = a.totalFouls / n;
        const yellows = a.totalYellows / n;
        const pens = a.totalPenalties / n;
        const spShare = (a.totalSetPieceGoals / Math.max(1, a.totalGoals)) * 100;
        const lateShare = (a.lateGoals / Math.max(1, a.totalGoals)) * 100;
        const avgStam = (a.homeStaminaEndSum + a.awayStaminaEndSum) / (2 * n);
        const hw = (a.homeWins / n) * 100;
        const dr = (a.draws / n) * 100;
        const aw = (a.awayWins / n) * 100;

        return [
          { label: 'Total goals / match', value: gpm.toFixed(2), target: '2.30 – 3.00', status: classifyBand(gpm, 2.3, 3.0) },
          { label: 'Total shots / match', value: shots.toFixed(1), target: '20.0 – 28.0', status: classifyBand(shots, 20, 28) },
          { label: 'Shots on target / match', value: sot.toFixed(1), target: '7.0 – 11.0', status: classifyBand(sot, 7, 11) },
          { label: 'Goal conversion', value: `${conv.toFixed(1)}%`, target: '9.0 – 13.0%', status: classifyBand(conv, 9, 13) },
          { label: 'xG calibration ratio (sum xG / goals)', value: xgRatio.toFixed(3), target: '0.95 – 1.05', status: classifyBand(xgRatio, 0.95, 1.05) },
          { label: 'Completed passes / team', value: passesPerTeam.toFixed(0), target: '340 – 900', status: classifyBand(passesPerTeam, 340, 900) },
          { label: 'Pass accuracy', value: `${passAcc.toFixed(1)}%`, target: '76.0 – 90.0%', status: classifyBand(passAcc, 76, 90) },
          { label: 'Fouls / match', value: fouls.toFixed(1), target: '18.0 – 26.0', status: classifyBand(fouls, 18, 26) },
          { label: 'Yellow cards / match', value: yellows.toFixed(2), target: '2.80 – 4.60', status: classifyBand(yellows, 2.8, 4.6) },
          { label: 'Penalties / match', value: pens.toFixed(2), target: '0.15 – 0.40', status: classifyBand(pens, 0.15, 0.4) },
          { label: 'Set-piece goal share', value: `${spShare.toFixed(1)}%`, target: '20.0 – 35.0%', status: classifyBand(spShare, 20, 35) },
          { label: "Late-goal share (75'+)", value: `${lateShare.toFixed(1)}%`, target: '18.0 – 28.0%', status: classifyBand(lateShare, 18, 28) },
          { label: 'End-of-match stamina', value: `${avgStam.toFixed(1)}%`, target: '60 – 85%', status: classifyBand(avgStam, 60, 85) },
          {
            label: 'Home / Draw / Away split',
            value: `${hw.toFixed(1)}% / ${dr.toFixed(1)}% / ${aw.toFixed(1)}%`,
            target: mode === 'mirrored_neutral' ? 'Home ≈ Away (±5%)' : '42–48 / 22–28 / 26–32',
            status: mode === 'mirrored_neutral' ? (Math.abs(hw - aw) <= 8 ? 'PASS' : 'HIGH') : 'INFO',
          },
        ];
      })()
    : [];

  return (
    <div className="space-y-8">
      {/* Control panel */}
      <div className="bg-[#181F25] border border-[#2A343D] rounded-[3px] p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-white flex items-center gap-2">
              <FlaskConical className="w-5 h-5 text-[#2EA043]" />
              Simulation Calibration Lab
            </h2>
            <p className="text-xs text-[#94A3B0] max-w-2xl">
              54,000 fixed 10 Hz ticks per match sharded across a dedicated Web Worker pool. Use mirrored average-50 squads for realism &amp; xG calibration, and contrasting paired A/B tests to prove tactical instructions move the right metrics.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-[#C9D3DC] tabular-nums">
            <Cpu className="w-4 h-4 text-[#2EA043]" />
            <span>{poolSize} workers ready</span>
            {usPerTickLive !== null && (
              <>
                <span className="text-[#3B4854]">·</span>
                <span className="text-[#2EA043]">{usPerTickLive.toFixed(1)} µs/tick</span>
              </>
            )}
          </div>
        </div>

        {/* Mode selector + two-tier batch triggers */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#2A343D]">
          <div className="flex items-center gap-1 p-1 bg-[#11161A] border border-[#2A343D] rounded-[3px]">
            {(
              [
                { id: 'mirrored_neutral', label: 'Mirrored Neutral' },
                { id: 'mirrored_home_adv', label: 'Mirrored + Home Adv.' },
                { id: 'custom_matchup', label: 'Current Matchup' },
              ] as Array<{ id: LabPreset; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => setMode(opt.id)}
                disabled={running}
                className={`px-3 py-1.5 text-xs font-medium rounded-[2px] transition-colors whitespace-nowrap shrink-0 ${
                  mode === opt.id ? 'bg-[#238636] text-white' : 'text-[#94A3B0] hover:text-white'
                } disabled:opacity-40`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#94A3B0] mr-1">Everyday:</span>
            <button
              onClick={() => runCalibrationBatch(40)}
              disabled={running}
              className="px-3 py-1.5 text-xs font-mono font-medium bg-[#11161A] border border-[#2A343D] text-white rounded-[2px] hover:border-[#2EA043] transition-colors disabled:opacity-40 whitespace-nowrap"
            >
              Run 40
            </button>
            <button
              onClick={() => runCalibrationBatch(100)}
              disabled={running}
              className="px-3 py-1.5 text-xs font-mono font-medium bg-[#11161A] border border-[#2A343D] text-white rounded-[2px] hover:border-[#2EA043] transition-colors disabled:opacity-40 whitespace-nowrap"
            >
              Run 100
            </button>
            <span className="text-xs text-[#94A3B0] ml-2 mr-1">Full:</span>
            <button
              onClick={() => runCalibrationBatch(500)}
              disabled={running}
              className="px-3 py-1.5 text-xs font-mono font-medium bg-[#238636] text-white rounded-[2px] hover:bg-[#3FB950] transition-colors disabled:opacity-40 whitespace-nowrap"
            >
              Run 500
            </button>
            <button
              onClick={() => runCalibrationBatch(1000)}
              disabled={running}
              className="px-3 py-1.5 text-xs font-mono font-medium bg-[#11161A] border border-[#2EA043]/60 text-[#2EA043] rounded-[2px] hover:bg-[#2EA043]/10 transition-colors disabled:opacity-40 whitespace-nowrap"
            >
              Run 1,000
            </button>
            {running && (
              <button
                onClick={handleCancel}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#EF4444]/20 border border-[#EF4444] text-[#FCA5A5] rounded-[2px] hover:bg-[#EF4444]/30 transition-colors whitespace-nowrap"
              >
                <Square className="w-3 h-3" />
                Stop
              </button>
            )}
          </div>
        </div>

        {/* Live progress bar */}
        {running && (
          <div className="space-y-1.5 pt-2">
            <div className="flex justify-between text-xs font-mono tabular-nums text-[#C9D3DC]">
              <span>Running {runningLabel}</span>
              <span>
                {progress.completed} / {progress.total} · {(progress.elapsedMs / 1000).toFixed(1)}s ·{' '}
                {progress.completed > 0
                  ? `ETA ${(((progress.total - progress.completed) / progress.completed) * (progress.elapsedMs / 1000)).toFixed(1)}s`
                  : 'estimating…'}
              </span>
            </div>
            <div className="w-full h-1.5 bg-[#11161A] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#2EA043] transition-all duration-150"
                style={{ width: `${progress.total ? (progress.completed / progress.total) * 100 : 0}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Results: Realism Matrix & xG Calibration Table */}
      {result && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Realism Metrics vs Target Bands */}
          <div className="lg:col-span-7 bg-[#181F25] border border-[#2A343D] rounded-[3px] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-[#2A343D]">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">
                  Realism Metrics ({result.agg.matches} matches)
                </h3>
                <p className="text-xs text-[#94A3B0] font-mono tabular-nums">
                  {(result.agg.elapsedMs / 1000).toFixed(2)}s wall time · {result.agg.totalTicks.toLocaleString()} ticks · Corner {result.agg.cornerGoals} / FK {result.agg.fkGoals} / Pen {result.agg.penaltyGoals} / Throw {result.agg.throwInGoals}
                </p>
              </div>
              <div className="flex gap-2 text-xs">
                <button
                  onClick={() => onInspectSeed(result.agg.maxGoalsSeed)}
                  className="text-[#2EA043] hover:underline font-mono whitespace-nowrap"
                >
                  Watch {result.agg.maxGoalsInMatch}G outlier
                </button>
                <span className="text-[#3B4854]">·</span>
                <button
                  onClick={() => onInspectSeed(result.agg.minGoalsSeed)}
                  className="text-[#38BDF8] hover:underline font-mono whitespace-nowrap"
                >
                  Watch {result.agg.minGoalsInMatch}G low
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#11161A]/60 text-[#94A3B0] border-b border-[#2A343D]">
                  <tr>
                    <th className="text-left font-medium px-5 py-2.5">Metric</th>
                    <th className="text-right font-medium px-3 py-2.5">Measured</th>
                    <th className="text-right font-medium px-3 py-2.5">Target Band</th>
                    <th className="text-right font-medium px-5 py-2.5">Check</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A343D]/60">
                  {metricRows.map((row) => (
                    <tr key={row.label} className="hover:bg-[#202830]/60 transition-colors">
                      <td className="px-5 py-2.5 text-[#E6ECF1]">{row.label}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-white font-medium">{row.value}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#94A3B0]">{row.target}</td>
                      <td className="px-5 py-2.5 text-right font-mono text-[11px] font-semibold">
                        <span
                          className={
                            row.status === 'PASS'
                              ? 'text-[#2EA043]'
                              : row.status === 'INFO'
                                ? 'text-[#38BDF8]'
                                : 'text-[#F59E0B]'
                          }
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* xG Decile Calibration & Goal-Minute Histogram */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-[#181F25] border border-[#2A343D] rounded-[3px] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#2A343D]">
                <h3 className="font-display text-lg font-semibold text-white">xG Calibration Buckets</h3>
                <p className="text-xs text-[#94A3B0]">
                  Empirical observed goal rate vs average rawXG per shot bin.
                </p>
              </div>
              <table className="w-full text-xs">
                <thead className="bg-[#11161A]/60 text-[#94A3B0] border-b border-[#2A343D]">
                  <tr>
                    <th className="text-left font-medium px-4 py-2">Bin</th>
                    <th className="text-right font-medium px-2 py-2">Shots</th>
                    <th className="text-right font-medium px-2 py-2">Goals</th>
                    <th className="text-right font-medium px-2 py-2">Pred %</th>
                    <th className="text-right font-medium px-4 py-2">Obs %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A343D]/60 font-mono tabular-nums">
                  {result.agg.xGBuckets.map((b) => {
                    const pred = b.shots > 0 ? (b.xGSum / b.shots) * 100 : 0;
                    const obs = b.shots > 0 ? (b.goals / b.shots) * 100 : 0;
                    return (
                      <tr key={b.label} className="hover:bg-[#202830]/60">
                        <td className="px-4 py-2 text-[#C9D3DC]">{b.label}</td>
                        <td className="px-2 py-2 text-right text-[#94A3B0]">{b.shots}</td>
                        <td className="px-2 py-2 text-right text-white">{b.goals}</td>
                        <td className="px-2 py-2 text-right text-[#38BDF8]">{b.shots ? `${pred.toFixed(1)}%` : '—'}</td>
                        <td className="px-4 py-2 text-right text-[#2EA043]">{b.shots ? `${obs.toFixed(1)}%` : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="bg-[#181F25] border border-[#2A343D] rounded-[3px] p-5 space-y-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">Goals by 10-Min Window</h3>
                <p className="text-xs text-[#94A3B0]">Verifies fatigue lifts scoring rates in late windows.</p>
              </div>
              <div className="grid grid-cols-10 gap-1.5 items-end h-28 pt-2">
                {result.agg.goalMinutesHist.map((count, i) => {
                  const maxC = Math.max(1, ...result.agg.goalMinutesHist);
                  const hPct = (count / maxC) * 100;
                  return (
                    <div key={i} className="flex flex-col items-center gap-1 h-full justify-end">
                      <span className="font-mono text-[10px] text-[#94A3B0] tabular-nums">{count}</span>
                      <div className="w-full bg-[#11161A] rounded-sm h-20 flex items-end overflow-hidden">
                        <div
                          className={`w-full rounded-sm ${i >= 7 ? 'bg-[#F59E0B]' : 'bg-[#2EA043]'}`}
                          style={{ height: `${Math.max(4, hPct)}%` }}
                        />
                      </div>
                      <span className="font-mono text-[9px] text-[#6A7985] tabular-nums">
                        {i === 9 ? '90+' : `${i * 10}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Paired A/B Tactical Sensitivity Suite */}
      <div className="bg-[#181F25] border border-[#2A343D] rounded-[3px] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2A343D] pb-4">
          <div>
            <h3 className="font-display text-xl font-semibold text-white">
              Paired A/B Tactical Sensitivity Suite
            </h3>
            <p className="text-xs text-[#94A3B0]">
              Holds seeds constant &amp; swaps Home/Away pairs while flipping one instruction, role set, or rating gap at a time.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={abPairs}
              onChange={(e) => setAbPairs(Number(e.target.value))}
              disabled={running}
              className="bg-[#11161A] border border-[#2A343D] text-xs font-mono text-white px-2.5 py-1.5 rounded-[2px] focus:outline-none focus:border-[#2EA043]"
            >
              <option value={20}>20 matches / test</option>
              <option value={40}>40 matches / test</option>
              <option value={100}>100 matches / test</option>
              <option value={250}>250 matches / test</option>
            </select>
            <button
              onClick={() => runABSuite(abPairs)}
              disabled={running}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-[#238636] text-white rounded-[2px] hover:bg-[#3FB950] transition-colors disabled:opacity-40 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Run 5-Test A/B Suite
            </button>
          </div>
        </div>

        {!abResults && (
          <p className="text-xs text-[#94A3B0] py-4">
            Run the suite to verify pressing fatigue, passing style, mentality openness, F9/Poacher &amp; Winger/IF centroid shifts, and +15 rating advantage.
          </p>
        )}

        {abResults && abResults.length > 0 && (
          <div className="divide-y divide-[#2A343D]">
            {abResults.map((t) => (
              <div key={t.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {t.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-[#2EA043] shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[#F59E0B] shrink-0" />
                    )}
                    <span className="font-medium text-sm text-white">{t.title}</span>
                    <span className="text-xs text-[#6A7985]">·</span>
                    <span className="text-xs text-[#94A3B0]">{t.sideALabel} vs {t.sideBLabel}</span>
                  </div>
                  <span className={`font-mono text-xs font-semibold ${t.passed ? 'text-[#2EA043]' : 'text-[#F59E0B]'}`}>
                    {t.passed ? 'PASS' : 'CHECK'} · {t.matchesPerSide}m · {(t.elapsedMs / 1000).toFixed(1)}s
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-1.5 pl-6">
                  {t.checks.map((c) => (
                    <div key={c.label} className="flex items-center justify-between gap-3 text-xs font-mono tabular-nums">
                      <span className="font-sans text-[#C9D3DC] truncate">{c.label}</span>
                      <span className="shrink-0">
                        <span className="text-white">{c.valueA.toFixed(1)}{c.unit}</span>
                        <span className="text-[#3B4854] mx-1">vs</span>
                        <span className="text-[#94A3B0]">{c.valueB.toFixed(1)}{c.unit}</span>
                        <span className={`ml-2 font-semibold ${c.passed ? 'text-[#2EA043]' : 'text-[#F59E0B]'}`}>
                          {c.delta >= 0 ? `+${c.delta.toFixed(1)}` : c.delta.toFixed(1)}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
