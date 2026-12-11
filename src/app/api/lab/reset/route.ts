import { noContent, route } from '@/server/http';
import { resetLab } from '@/server/lab';

export const POST = route(() => {
  resetLab();
  return noContent();
});
