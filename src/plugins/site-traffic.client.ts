import { trafficPage } from '@/domain/operations-dashboard';

export default defineNuxtPlugin((nuxtApp) => {
  const router = useRouter();
  let previous = '';
  const track = (path: string, fullPath: string) => {
    const current = fullPath.split('#', 1)[0]!;
    if (current === previous) return;
    previous = current;
    const page = trafficPage(path);
    if (!page) return;
    void fetch('/api/trafico/vista', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ page }),
      keepalive: true,
    }).catch(() => {});
  };
  nuxtApp.hook('app:mounted', () => {
    const route = router.currentRoute.value;
    track(route.path, route.fullPath);
    router.afterEach((to, _from, failure) => {
      if (!failure) track(to.path, to.fullPath);
    });
  });
});
