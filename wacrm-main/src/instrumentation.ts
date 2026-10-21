export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { initLicenseGate } = await import('@/lib/licensing/license-gate');
    await initLicenseGate();
  }
}
