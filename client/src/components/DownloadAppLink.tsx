/** Downloads the Android app (client/public/IRIMS.apk). Hidden inside the app itself, where Capacitor adds window.Capacitor. */
export function DownloadAppLink({ className = '' }: { className?: string }) {
  if ('Capacitor' in window) return null;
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
