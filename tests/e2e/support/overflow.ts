import type { Page } from "@playwright/test";

/** One thing that does not fit: where it sticks out, and a short description of it. */
export type Overflow = { kind: "off-screen" | "cut-off"; what: string };

/**
 * Lists elements that stick out past the right edge of the screen, or that a
 * parent with `overflow: hidden` cuts off. Skipped on purpose: anything inside a
 * sideways-scroll area (board columns, tab strips), text that ends in "…"
 * (truncate), and fixed layers (toasts, the phone bar, drawers).
 */
export async function findOverflow(page: Page): Promise<Overflow[]> {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const found: { kind: "off-screen" | "cut-off"; what: string }[] = [];
    const describe = (start: Element) => {
      // Name an icon by the element that holds it.
      const el = start instanceof SVGSVGElement ? (start.parentElement ?? start) : start;
      const label = el.getAttribute("aria-label") ?? (el.textContent ?? "").trim().slice(0, 30);
      return `${el.tagName.toLowerCase()}.${String(el.getAttribute("class") ?? "").slice(0, 50)} "${label}"`;
    };

    for (const el of document.querySelectorAll("main *, aside *")) {
      // An icon's own circles and paths: the <svg> box around them is checked instead
      // (an <svg> clips its contents, which would hide a sideways-scroll area further up).
      if (el instanceof SVGElement && !(el instanceof SVGSVGElement)) continue;
      const style = getComputedStyle(el);
      if (style.position === "fixed" || style.textOverflow === "ellipsis") continue;
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;

      let inScroller = false;
      let clipper: Element | null = null;
      for (let parent = el.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        const parentStyle = getComputedStyle(parent);
        if (parentStyle.position === "fixed") inScroller = true;
        if (parentStyle.overflowX === "auto" || parentStyle.overflowX === "scroll") inScroller = true;
        if (inScroller) break;
        if (parentStyle.overflowX === "hidden" || parentStyle.overflowX === "clip") {
          if (box.right > parent.getBoundingClientRect().right + 2) clipper = parent;
          break;
        }
      }
      if (inScroller) continue;
      // A big element inside a small clipped frame is a decoration (e.g. a cover photo), not a field.
      if (clipper && box.width < clipper.getBoundingClientRect().width * 3) found.push({ kind: "cut-off", what: describe(el) });
      else if (!clipper && box.right > width + 1) found.push({ kind: "off-screen", what: describe(el) });
    }
    if (document.documentElement.scrollWidth > width + 1) found.push({ kind: "off-screen", what: "the page scrolls sideways" });
    // Only the outermost of nested offenders is useful; 8 is plenty to find the cause.
    return found.slice(0, 8);
  });
}
