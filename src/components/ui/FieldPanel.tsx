/**
 * @fileoverview Panel anchored to a form field, shared by Select, DatePicker and TimePicker.
 */

"use client";

import { ReactNode, RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

interface FieldPanelProps {
  id?: string;
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  /** Give the panel at least the width of the field */
  matchWidth?: boolean;
  /** Set for panels that are dialogs; a listbox brings its own role */
  label?: string;
}

const GAP = 4;
const MARGIN = 8;

const FOCUSABLE =
  'button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), [tabindex="0"]';

export default function FieldPanel({
  id,
  anchorRef,
  onClose,
  children,
  className = "",
  matchWidth = false,
  label,
}: FieldPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Below the field, or above it when there is more room there
  useLayoutEffect(() => {
    const place = () => {
      const anchor = anchorRef.current;
      const panel = panelRef.current;
      if (!anchor || !panel) return;

      const rect = anchor.getBoundingClientRect();
      if (matchWidth) panel.style.minWidth = `${rect.width}px`;
      panel.style.maxHeight = "none";

      const height = panel.offsetHeight;
      const below = window.innerHeight - rect.bottom - GAP - MARGIN;
      const above = rect.top - GAP - MARGIN;
      const opensUp = height > below && above > below;
      const room = Math.max(opensUp ? above : below, 0);
      const shown = Math.min(height, room);

      panel.style.maxHeight = `${room}px`;
      panel.style.top = `${opensUp ? rect.top - GAP - shown : rect.bottom + GAP}px`;
      panel.style.left = `${Math.max(
        MARGIN,
        Math.min(rect.left, window.innerWidth - panel.offsetWidth - MARGIN),
      )}px`;
    };

    const handleScroll = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node)) return;
      place();
    };

    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [anchorRef, matchWidth]);

  useEffect(() => {
    const anchor = anchorRef.current;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || anchor?.contains(target)) {
        return;
      }
      onCloseRef.current();
    };

    // Captured first, so that Escape closes the panel and not the modal under it
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        anchor?.focus({ preventScroll: true });
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [anchorRef]);

  // The panel sits at the end of the page: keep Tab inside it while it is open
  const handleTab = (event: React.KeyboardEvent) => {
    if (event.key !== "Tab" || !panelRef.current) return;
    const items = Array.from(
      panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
    );
    if (items.length === 0) return;
    const index = items.indexOf(document.activeElement as HTMLElement);
    const next = event.shiftKey
      ? index <= 0
        ? items.length - 1
        : index - 1
      : index === items.length - 1
        ? 0
        : index + 1;
    event.preventDefault();
    items[next].focus();
  };

  return createPortal(
    <div
      ref={panelRef}
      id={id}
      role={label ? "dialog" : undefined}
      aria-label={label}
      onKeyDown={handleTab}
      className={`fixed z-10000 overflow-y-auto rounded-lg border border-border bg-card text-foreground shadow-lg animate-fade-in ${className}`}
    >
      {children}
    </div>,
    document.body,
  );
}
