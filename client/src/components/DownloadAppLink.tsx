import { useState } from 'react';
import { Button, Modal } from './ui';

// iPads report themselves as a Mac, so the touch check tells them apart.
const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// Already running as an app: the Android app adds window.Capacitor; a home-screen app runs standalone.
const isApp = 'Capacitor' in window || window.matchMedia('(display-mode: standalone)').matches;

/**
 * Android and computers: downloads client/public/IRIMS.apk.
 * iPhone and iPad: shows the Add to Home Screen steps, because Apple blocks app files from websites.
 */
export function DownloadAppLink({ className = '' }: { className?: string }) {
  const [open, setOpen] = useState(false);
  if (isApp) return null;

  if (isIos) {
    return (
      <>
        <Button variant="secondary" className={className} onClick={() => setOpen(true)}>
          Download app
        </Button>
        <Modal open={open} title="Add IRIMS to your iPhone" onClose={() => setOpen(false)}>
          <ol className="list-decimal space-y-2 pl-5 text-left text-sm text-slate-700">
            <li>
              Open this page in <strong>Safari</strong>.
            </li>
            <li>
              Tap the <strong>Share</strong> button (a square with an arrow pointing up). If you don't see it, tap <strong>•••</strong> first.
            </li>
            <li>
              Scroll down and tap <strong>Add to Home Screen</strong>.
            </li>
            <li>
              Tap <strong>Add</strong>. The IRIMS icon appears on your home screen.
            </li>
          </ol>
          <p className="mt-4 text-left text-sm text-slate-500">Open IRIMS from the new icon and sign in with your usual email and password.</p>
        </Modal>
      </>
    );
  }

  return (
    <a
      href="/IRIMS.apk"
      download="IRIMS.apk"
      title="Download the IRIMS app for Android phones"
      className={`inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-1 ${className}`}
    >
      Download app
    </a>
  );
}
