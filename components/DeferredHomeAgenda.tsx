'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';

const HomeAgenda = dynamic(() => import('@/components/HomeAgenda'));

export default function DeferredHomeAgenda() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (!('IntersectionObserver' in window)) {
      setShouldLoad(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: '250px' },
    );
    observer.observe(container);

    return () => observer.disconnect();
  }, []);

  return (
    <div ref={containerRef} className="min-h-[120px]">
      {shouldLoad ? <HomeAgenda /> : null}
    </div>
  );
}
