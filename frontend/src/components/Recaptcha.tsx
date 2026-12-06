import { useEffect, useRef } from 'react';

interface Grecaptcha { render(element: HTMLElement, options: object): number; reset(id?: number): void }
declare global { interface Window { grecaptcha?: Grecaptcha; moleculabRecaptchaLoaded?: () => void } }

let loading: Promise<Grecaptcha> | null = null;
function loadRecaptcha(): Promise<Grecaptcha> {
  if (window.grecaptcha?.render) return Promise.resolve(window.grecaptcha);
  loading ??= new Promise((resolve, reject) => {
    window.moleculabRecaptchaLoaded = () => resolve(window.grecaptcha!);
    const script = document.createElement('script');
    script.src = 'https://www.google.com/recaptcha/api.js?render=explicit&hl=fr&onload=moleculabRecaptchaLoaded';
    script.async = true;
    script.onerror = () => { loading = null; reject(new Error('reCAPTCHA indisponible')); };
    document.head.appendChild(script);
  });
  return loading;
}

/** Google reCAPTCHA v2 checkbox. `resetKey` changes after a failed submission, because a token works only once. */
export default function Recaptcha({ siteKey, onToken, resetKey }: { siteKey: string; onToken: (token: string | null) => void; resetKey: number }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<number | null>(null);
  const callback = useRef(onToken);
  callback.current = onToken;

  useEffect(() => {
    let active = true;
    loadRecaptcha().then((g) => {
      if (!active || !box.current || widget.current !== null) return;
      widget.current = g.render(box.current, {
        sitekey: siteKey,
        callback: (token: string) => callback.current(token),
        'expired-callback': () => callback.current(null),
        'error-callback': () => callback.current(null),
      });
    }).catch(() => callback.current(null));
    return () => { active = false; };
  }, [siteKey]);

  useEffect(() => {
    if (resetKey > 0 && widget.current !== null) window.grecaptcha?.reset(widget.current);
  }, [resetKey]);

  return <div ref={box} aria-label="Vérification anti-robot" className="min-h-[78px]" />;
}
