import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export function resolveRoutePath(target, currentPathname = '') {
  const clean = String(target || '').replace(/^\//, '');
  const prefix = currentPathname.startsWith('/frontend') ? '/frontend' : '';
  return `${prefix}/${clean}`;
}

export function usePageSetup({ title, bodyClass }) {
  const location = useLocation();

  useEffect(() => {
    document.title = title;
    document.body.className = bodyClass;
  }, [title, bodyClass]);

  useEffect(() => {
    if (!location.hash) {
      window.scrollTo(0, 0);
    }
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const revealEls = document.querySelectorAll(
      '.reveal, .reveal-left, .reveal-right, .reveal-scale, .word-reveal'
    );
    if (!revealEls.length) return;

    if (reduceMotion || !('IntersectionObserver' in window)) {
      revealEls.forEach((el) => el.classList.add('in-view'));
      return;
    }

    const vh = window.innerHeight || document.documentElement.clientHeight;
    revealEls.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < vh && rect.bottom > 0) {
        el.classList.add('in-view');
      }
    });

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          entry.target.classList.toggle('in-view', entry.isIntersecting);
        });
      },
      { threshold: 0.05, rootMargin: '0px 0px 0px 0px' }
    );

    revealEls.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [location.pathname]);
}
