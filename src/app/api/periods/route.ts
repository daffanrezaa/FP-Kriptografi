import type { PeriodsRes } from '@/lib/api/types';
import { listPeriods } from '@/server/catalog';
import { json, route } from '@/server/http';

export const GET = route(() => json({ periods: listPeriods() } satisfies PeriodsRes));
