import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './i18n/i18n';
import './index.css';
import { bootstrapKioskBackend } from '@/src/application/kiosk/bootstrapKioskBackend';
import { KioskBookingProvider } from '@/src/application/kiosk/KioskBookingContext';
import { KioskQueryProvider } from '@/src/application/kiosk/query/KioskQueryProvider';
import { getOdooKioskPort } from '@/src/infrastructure/kiosk/kioskBookingFactory';
import {
  loadTheme,
  applyThemeSemantic,
} from '@/src/design-system/themeService';
import { BrandProvider } from '@/src/lib/BrandProvider';
import { fetchBrandContract } from '@/src/lib/useBrandContract';
import { applyM3RoleMapToRoot, expandKeyColorsToM3 } from '@/src/lib/m3-color';
import { bootStatus } from '@/src/features/boot/bootStatusStore';

const kioskPort = getOdooKioskPort();

// Fetch brand contract de inmediato (paralelo a bootstrap Odoo) y
// aplica los tokens M3 al :root antes del primer render para evitar
// FOUC. Si falla, BrandProvider monta defaults bundleados.
void fetchBrandContract().then(brand => {
  const map = expandKeyColorsToM3(brand.colors, 'light');
  applyM3RoleMapToRoot(map);
});

/**
 * Bootstrap Odoo session. BootFailureController observa el store
 * y renderiza el overlay tiered (silent / Conectando / Reconectando
 * / out-of-service) según elapsed time.
 */
function runBootstrap(): Promise<void> {
  bootStatus.setStarted();
  return bootstrapKioskBackend(kioskPort)
    .then(async () => {
      bootStatus.setSuccess();
      try {
        const tokens = await loadTheme();
        applyThemeSemantic(tokens);
      } catch (error) {
        console.warn('[kiosk] tema no aplicado:', error);
      }
    })
    .catch(err => {
      console.error('[kiosk] No se pudo iniciar sesión Odoo:', err);
      bootStatus.setFailed(String(err)?.slice(0, 200));
    });
}

void runBootstrap();

// Expose retry handler que el BootFailureController llama desde
// el botón de retry (auto-retry tiered o manual).
(window as unknown as { __kioskRetryBoot?: () => void }).__kioskRetryBoot =
  () => {
    void runBootstrap();
  };

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrandProvider>
      <KioskQueryProvider>
        <KioskBookingProvider port={kioskPort}>
          <App />
        </KioskBookingProvider>
      </KioskQueryProvider>
    </BrandProvider>
  </StrictMode>,
);

// IPC handshake con Electron: notifica que React montó.
// main.cjs cierra el splash window cuando recibe esta señal +
// min display 1200ms. En entorno web (sin Electron) es no-op.
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    try {
      const k = (window as unknown as {
        electronKiosk?: { notifyAppReady?: () => void };
      }).electronKiosk;
      k?.notifyAppReady?.();
    } catch {
      /* sin electron / preload */
    }
  });
});
