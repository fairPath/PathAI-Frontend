'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';

import { getLatestAnalysis, startAnalysis } from '@/app/dashboard/profile/action';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ANALYSIS_POLL_SCHEDULE,
  groupIssues,
  isTerminal,
  SLOW_ANALYSIS_MESSAGE,
  splitOnSnippet,
} from '@/lib/analysis';
import {
  canStartAnotherAnalysis,
  describeFailure,
  describeStartFailure,
} from '@/lib/analysis-errors';
import { runAiAction } from '@/lib/ai-request';
import { nextPoll, type PollPhase } from '@/lib/polling';
import { ActionResult } from '@/types/action-result';
import { Analysis, IssueDetail, Scores } from '@/types/ResumeAnalysis';

const DISCLOSURE =
  'Analyze sends your resume, with personal details removed, to OpenAI for review.';

type PanelState =
  | { kind: 'none' }
  | { kind: 'analysis'; analysis: Analysis }
  | { kind: 'error'; message: string };

type AnalysisPanelProps = {
  hasResume: boolean;
  // The latest Analysis, loaded on the server with the page.
  initialAnalysis: ActionResult<Analysis | null>;
};

function toPanelState(result: ActionResult<Analysis | null>): PanelState {
  if (!result.ok) return { kind: 'error', message: result.error };
  if (result.data === null) return { kind: 'none' };
  return { kind: 'analysis', analysis: result.data };
}

export function AnalysisPanel({ hasResume, initialAnalysis }: AnalysisPanelProps) {
  // A still-running Analysis picks up polling straight away.
  const [state, setState] = useState<PanelState>(() => toPanelState(initialAnalysis));
  const [starting, setStarting] = useState(false);
  // True while the last status check failed; the running Analysis stays on screen.
  const [pollFailed, setPollFailed] = useState(false);
  // Bumped after every poll attempt, so a failed poll still schedules the next one.
  const [pollAttempt, setPollAttempt] = useState(0);
  // Set from the server's created_at, so a reload picks up where the Analysis really is.
  const [phase, setPhase] = useState<PollPhase>('normal');
  const runningStartTime =
    state.kind === 'analysis' && !isTerminal(state.analysis.status)
      ? state.analysis.created_at
      : null;

  const poll = useCallback(async () => {
    try {
      const result = await runAiAction(getLatestAnalysis);
      if (result.ok) {
        setPollFailed(false);
        setState(toPanelState(result));
      } else {
        // A failed check says nothing about the Analysis itself: keep showing
        // it as running and try again on the next tick.
        setPollFailed(true);
      }
    } finally {
      setPollAttempt((attempt) => attempt + 1);
    }
  }, []);

  // Poll until the Analysis reaches a terminal status or the hard cap passes.
  // One plan per tick: it sets the phase and the wait before the next poll.
  useEffect(() => {
    if (state.kind !== 'analysis' || isTerminal(state.analysis.status)) return;
    const { created_at: createdAt, analysis_id: analysisId } = state.analysis;
    const plan = nextPoll(createdAt, Date.now(), pollAttempt, ANALYSIS_POLL_SCHEDULE);
    setPhase(plan.phase);
    if (plan.phase === 'expired') {
      // Client error log; the repo has no reporting service, so this follows its console.error pattern.
      console.error('Analysis polling hit the client hard cap', { analysisId });
      return;
    }
    const timer = setTimeout(() => void poll(), plan.delayMs ?? 0);
    return () => clearTimeout(timer);
  }, [state, pollAttempt, poll]);

  useEffect(() => {
    if (!runningStartTime) return;
    const created = Date.parse(runningStartTime);
    const validTS = Number.isFinite(created);
    if (!validTS) return;
    const deadline = created + ANALYSIS_POLL_SCHEDULE.hardCapMs;
    const now = Date.now();
    const delay = deadline - now;

    const timer = setTimeout(() => {
      setPhase('expired');
    }, delay);

    return () => clearTimeout(timer);
  }, [runningStartTime]);

  async function handleAnalyze() {
    setStarting(true);
    try {
      if (expired) {
        //check if server already has completed analysis before starting over
        const latestAnalysis = await runAiAction(getLatestAnalysis);
        if (latestAnalysis.ok && latestAnalysis.data && isTerminal(latestAnalysis.data.status)) {
          setState(toPanelState(latestAnalysis));
          return;
        }
      }
      const result = await runAiAction(startAnalysis);
      setPollFailed(false);
      setPhase('normal');
      setPollAttempt(0);
      // A rejection is built here, in the browser, so a Cooldown's retry_at
      // is shown in the user's own timezone.
      setState(
        result.ok
          ? { kind: 'analysis', analysis: result.data }
          : { kind: 'error', message: describeStartFailure(result.errorCode, result.retryAt) }
      );
    } finally {
      setStarting(false);
    }
  }

  const expired =
    phase === 'expired' && state.kind === 'analysis' && !isTerminal(state.analysis.status);
  const running = state.kind === 'analysis' && !isTerminal(state.analysis.status) && !expired;
  // A failure a retry cannot fix hides Retry; Analyze must not offer the same retry.
  const blocked = state.kind === 'analysis' && !canStartAnotherAnalysis(state.analysis);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Resume analysis</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <Button onClick={handleAnalyze} disabled={!hasResume || starting || running || blocked}>
            {(starting || running) && <Loader2 className="animate-spin" />}
            Analyze
          </Button>
          <p className="text-xs text-muted-foreground">{DISCLOSURE}</p>
        </div>

        {!hasResume && (
          <p className="text-sm text-muted-foreground">Upload a resume to analyze it.</p>
        )}

        {state.kind === 'error' && (
          <p role="alert" className="text-sm text-destructive">
            {state.message}
          </p>
        )}

        {state.kind === 'analysis' && (
          <AnalysisView
            analysis={state.analysis}
            phase={phase}
            onRetry={handleAnalyze}
            retrying={starting}
            expired={expired}
          />
        )}

        {running && pollFailed && (
          <p className="text-xs text-muted-foreground">
            Couldn&apos;t check progress just now. Still trying…
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function AnalysisView({
  analysis,
  phase,
  onRetry,
  retrying,
  expired,
}: {
  analysis: Analysis;
  phase: PollPhase;
  onRetry: () => void;
  retrying: boolean;
  expired: boolean;
}) {
  if (!isTerminal(analysis.status) && !expired) {
    return (
      <div aria-live="polite" className="space-y-1">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Analyzing your resume…
        </p>
        {phase === 'slow' && (
          <p className="text-sm text-muted-foreground">{SLOW_ANALYSIS_MESSAGE}</p>
        )}
      </div>
    );
  }

  if (expired || analysis.status === 'FAILED') {
    // The hard cap shows the generic retryable failure.
    const failure = expired
      ? describeFailure(null, true)
      : describeFailure(analysis.error_code, analysis.retryable);
    return (
      <div role="alert" className="flex items-center gap-4">
        <p className="text-sm text-destructive">{failure.message}</p>
        {failure.canRetry && (
          <Button variant="outline" size="sm" onClick={onRetry} disabled={retrying}>
            Retry
          </Button>
        )}
      </div>
    );
  }

  return (
    <div aria-live="polite" className="space-y-5">
      {analysis.scores && <ScoreGrid scores={analysis.scores} />}
      <IssueList issues={analysis.issues ?? []} />
    </div>
  );
}

function ScoreGrid({ scores }: { scores: Scores }) {
  const tiles: [string, number][] = [
    ['Overall', scores.overall],
    ['Formatting', scores.formatting],
    ['Parseability', scores.parseability],
    ['Writing', scores.writing],
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {tiles.map(([label, value]) => (
        <div key={label} className="rounded-lg bg-muted p-4">
          <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
          <p className="mt-1 text-2xl font-semibold">{value}</p>
        </div>
      ))}
    </div>
  );
}

function IssueList({ issues }: { issues: IssueDetail[] }) {
  if (issues.length === 0) {
    return <p className="text-sm text-muted-foreground">No issues found.</p>;
  }
  const { documentIssues, lineGroups } = groupIssues(issues);

  return (
    <div className="space-y-5">
      {documentIssues.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Whole resume</h3>
          <ul className="space-y-3">
            {documentIssues.map((issue) => (
              <IssueItem key={issue.issue_id} issue={issue} />
            ))}
          </ul>
        </section>
      )}

      {lineGroups.map((group) => (
        <section key={group.lineId} className="space-y-2">
          <LineText lineText={group.lineText} snippet={group.issues[0]?.snippet ?? null} />
          <ul className="space-y-3">
            {group.issues.map((issue) => (
              <IssueItem key={issue.issue_id} issue={issue} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function LineText({ lineText, snippet }: { lineText: string; snippet: string | null }) {
  const parts = splitOnSnippet(lineText, snippet);
  return (
    <p className="rounded-md bg-muted px-3 py-2 text-sm">
      {parts ? (
        <>
          {parts.before}
          <mark className="rounded bg-yellow-200 px-0.5 dark:bg-yellow-800">{parts.match}</mark>
          {parts.after}
        </>
      ) : (
        lineText
      )}
    </p>
  );
}

const SEVERITY_LABEL = { high: 'High', medium: 'Medium', low: 'Low' } as const;

function IssueItem({ issue }: { issue: IssueDetail }) {
  return (
    <li className="rounded-lg border p-3">
      <p className="text-xs font-medium uppercase text-muted-foreground">
        {SEVERITY_LABEL[issue.severity]} · {issue.category}
      </p>
      <p className="mt-1 text-sm">{issue.description}</p>
      <p className="mt-2 text-sm">
        <span className="font-medium">Suggestion: </span>
        {issue.suggestion}
      </p>
    </li>
  );
}
