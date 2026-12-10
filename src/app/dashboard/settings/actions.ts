'use server';

import { unstable_rethrow } from 'next/navigation';

import { ApiError, serverApiFetch } from '@/lib/server-api-client';
import type { ActionResult } from '@/types/action-result';

const path = '/users/me/daily-job-match';
export type DailyJobMatchCriteria = {
  salary: string;
  location: string;
  radiusMiles: number | null;
};

type Preference = { enabled: boolean; criteria?: DailyJobMatchCriteria | null };

export async function saveDailyJobMatchCriteria(
  criteria: DailyJobMatchCriteria
): Promise<ActionResult<Preference>> {
  try {
    const data = await serverApiFetch<Preference>(`${path}/criteria`, {
      method: 'PUT',
      body: JSON.stringify(criteria),
    });
    return { ok: true, data };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ApiError && error.status === 422) {
      return { ok: false, error: 'Could not verify the selected NYC borough. Please try again.' };
    }
    return { ok: false, error: 'Could not save your job match preferences. Please try again.' };
  }
}

export async function getDailyJobMatch(): Promise<ActionResult<Preference>> {
  try {
    const data = await serverApiFetch<Preference>(path, { cache: 'no-store' });
    return { ok: true, data };
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, error: 'Could not load Daily Job Match. Please refresh to try again.' };
  }
}

export async function setDailyJobMatch(enabled: boolean): Promise<ActionResult<Preference>> {
  try {
    const data = await serverApiFetch<Preference>(path, {
      method: 'PUT',
      body: JSON.stringify({ enabled }),
    });
    return { ok: true, data };
  } catch (error) {
    unstable_rethrow(error);
    if (enabled && error instanceof ApiError && error.status === 422) {
      return { ok: false, error: 'Upload a résumé before subscribing to Daily Job Match.' };
    }
    return { ok: false, error: 'Could not save Daily Job Match. Please try again.' };
  }
}
