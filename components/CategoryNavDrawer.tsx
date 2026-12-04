"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Open on wide screens (and without JavaScript); collapsed behind a "Categories" toggle on phones. */
export function CategoryNavDrawer({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (ref.current && window.matchMedia("(max-width: 960px)").matches) ref.current.open = false;
  }, []);
  return (
    <details className="catalog-drawer" ref={ref} open>
      <summary>{label}</summary>
      {children}
    </details>
  );
}
