/**
 * @fileoverview Rules shared by the keyboard shortcuts of the app.
 */

/**
 * Whether a key press may act as a shortcut: not while the user is typing, nor
 * when the browser or the focused control has its own use for the key.
 */
export function isShortcut(event: KeyboardEvent): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  const target = event.target;
  if (!(target instanceof HTMLElement)) return true;
  if (target.isContentEditable) return false;
  if (target.closest('input, textarea, select, [role="combobox"]')) {
    return false;
  }
  // Space already presses the focused button
  return !(event.key === " " && target.closest("button, a"));
}
