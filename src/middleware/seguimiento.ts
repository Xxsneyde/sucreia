import { api } from '@/lib/api';
import { useSession } from '@/lib/session';

export default defineNuxtRouteMiddleware(async () => {
  if (import.meta.server) return;
  const session = useSession();
  await session.load();
  if (!session.user) return;
  const result = await api<{ allowed: boolean }>('GET', '/seguimiento/acceso').catch(() => null);
  if (!result?.allowed) return abortNavigation(createError({ statusCode: 404 }));
});
