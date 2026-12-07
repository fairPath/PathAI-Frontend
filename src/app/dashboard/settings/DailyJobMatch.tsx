'use client';

import { useState } from 'react';

import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { jobSalaryOptions } from '@/lib/job-search';

import { getDailyJobMatch, saveDailyJobMatchCriteria, setDailyJobMatch } from './actions';
import type { DailyJobMatchCriteria } from './actions';

const emptyCriteria: DailyJobMatchCriteria = {
  salary: '',
  location: '',
  radiusMiles: null,
};
const radiusOptions = [5, 10, 25, 50, 100];
const selectClass = 'h-9 rounded-md border border-input bg-background px-3 text-sm';

function hasPreference(criteria: DailyJobMatchCriteria | null | undefined) {
  return Boolean(criteria?.salary || (criteria?.location?.trim() && criteria.radiusMiles));
}

export default function DailyJobMatch({
  preference,
}: {
  preference: Awaited<ReturnType<typeof getDailyJobMatch>>;
}) {
  const [enabled, setEnabled] = useState(preference.ok && preference.data.enabled);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(preference.ok ? '' : preference.error);
  const [saved, setSaved] = useState(preference.ok ? preference.data.criteria : null);
  const [criteria, setCriteria] = useState({
    ...emptyCriteria,
    ...(preference.ok ? preference.data.criteria : null),
  });
  const [criteriaSaved, setCriteriaSaved] = useState(false);
  const supportsCriteria = preference.ok && preference.data.criteria !== undefined;
  const showCriteria = !preference.ok || supportsCriteria;

  function changeCriteria(change: Partial<DailyJobMatchCriteria>) {
    setCriteria((current) => ({ ...current, ...change }));
    setCriteriaSaved(false);
  }

  async function saveCriteria() {
    setPending(true);
    setError('');
    setCriteriaSaved(false);
    try {
      const result = await saveDailyJobMatchCriteria(criteria);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSaved(result.data.criteria);
      setCriteria({ ...emptyCriteria, ...result.data.criteria });
      setCriteriaSaved(true);
    } catch {
      setError('Could not save your job match preferences. Please try again.');
    } finally {
      setPending(false);
    }
  }

  async function update(next: boolean) {
    if (next && supportsCriteria && !hasPreference(saved)) {
      setError(
        hasPreference(criteria)
          ? 'Save your preferences before subscribing to Daily Job Match.'
          : 'Enter at least one preference to enable Daily Job Match.'
      );
      return;
    }
    setPending(true);
    setError('');
    try {
      const result = await setDailyJobMatch(next);
      if (result.ok) setEnabled(result.data.enabled);
      else setError(result.error);
    } catch {
      setError('Could not save Daily Job Match. Please try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardContent className="grid gap-4">
        <div className="grid grid-cols-[1fr_auto] items-start gap-x-4 gap-y-1">
          <Label id="daily-job-match-label" htmlFor="daily-job-match">
            Daily Job Match
          </Label>
          <div className="flex items-center gap-2">
            {preference.ok && (
              <label
                htmlFor="daily-job-match"
                className="cursor-pointer text-sm text-muted-foreground"
              >
                <span role="status">
                  {pending ? 'Saving…' : enabled ? 'Subscribed' : 'Subscribe'}
                </span>
              </label>
            )}
            <Switch
              id="daily-job-match"
              aria-labelledby="daily-job-match-label"
              aria-describedby="daily-job-match-description"
              checked={enabled}
              disabled={!preference.ok || pending}
              onCheckedChange={update}
            />
          </div>
          <p id="daily-job-match-description" className="col-span-2 text-sm text-muted-foreground">
            {showCriteria
              ? 'Save a minimum salary or a location and radius, and upload a résumé to receive daily matches after the job catalog refreshes.'
              : 'Get a demo email with sample jobs when you turn this on, then daily after the job catalog refreshes. You can turn it off anytime.'}
          </p>
        </div>
        {showCriteria && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void saveCriteria();
            }}
          >
            <fieldset disabled={!preference.ok || pending} className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="job-match-salary">Minimum salary</Label>
                <select
                  id="job-match-salary"
                  className={selectClass}
                  value={criteria.salary}
                  onChange={(event) => changeCriteria({ salary: event.target.value })}
                >
                  <option value="">Any salary</option>
                  {jobSalaryOptions.map((salary) => (
                    <option key={salary}>{salary}</option>
                  ))}
                </select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="job-match-location">City or ZIP code</Label>
                <Input
                  id="job-match-location"
                  value={criteria.location}
                  maxLength={150}
                  onChange={(event) => {
                    const location = event.target.value;
                    changeCriteria({
                      location,
                      radiusMiles: location.trim() ? (criteria.radiusMiles ?? 25) : null,
                    });
                  }}
                />
                <Label htmlFor="job-match-radius">Radius</Label>
                <select
                  id="job-match-radius"
                  className={selectClass}
                  value={criteria.radiusMiles ?? ''}
                  disabled={!criteria.location.trim()}
                  onChange={(event) => changeCriteria({ radiusMiles: Number(event.target.value) })}
                >
                  {!criteria.radiusMiles && <option value="">Enter a city or ZIP code</option>}
                  {radiusOptions.map((miles) => (
                    <option key={miles} value={miles}>
                      {miles} miles
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" disabled={!hasPreference(criteria)}>
                  Save preferences
                </Button>
                {criteriaSaved && (
                  <p role="status" className="text-sm text-muted-foreground">
                    Preferences saved.
                  </p>
                )}
              </div>
            </fieldset>
          </form>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
