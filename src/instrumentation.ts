export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { initLicenseGate } = await import('@/lib/licensing/license-gate');
    await initLicenseGate();

    // Uma stack gerida (com INSTALLATION_ID) só arranca com licença
    // válida e com a senha de controlo. Sem isso o processo morre: o
    // orquestrador volta a tentar, mas a instância nunca serve tráfego
    // sem estar licenciada.
    const { assertBootControl, BootControlError } = await import(
      '@/lib/licensing/boot-gate'
    );
    try {
      await assertBootControl();
    } catch (err) {
      if (err instanceof BootControlError) {
        console.error(
          JSON.stringify({
            level: 'CRITICAL',
            event: 'boot_control_failed',
            reason: err.reason,
            installation_id: process.env.INSTALLATION_ID ?? null,
            license_status: err.license?.status ?? null,
            license_reason: err.license?.reason ?? null,
          }),
        );
        process.exit(1);
      }
      throw err;
    }
  }
}
