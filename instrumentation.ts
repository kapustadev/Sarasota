// Warm the WooCommerce products cache at server start and keep it fresh in
// the background, so the first user opening Products never waits for
// WooCommerce. register() must not block server readiness: fire and forget.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { refreshProductsCache, wooConfigured } = await import('./lib/woocommerce');
  if (!wooConfigured()) return;
  const warm = () => { void refreshProductsCache().catch(() => {}); };
  warm();
  const timer = setInterval(warm, 4 * 60 * 1000);
  if (typeof timer.unref === 'function') timer.unref();
}
