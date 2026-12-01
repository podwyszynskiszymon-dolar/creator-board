/**
 * Visual effects for the demo video, injected ONLY into the recording browser
 * (context.addInitScript), never into the app. Recorded browsers draw no mouse
 * pointer, so this draws one, plus click ripples, captions, a title card, an
 * end card and zooms. Everything lives in its own layer outside <body>, so
 * zooming the app (a CSS transform on <body>) never scales the effects.
 *
 * This function is serialised into the page: it must not use anything from
 * outside its own body.
 */
export function installDemoOverlay() {
  const ready = () => {
    if (document.getElementById("demo-layer")) return;

    const style = document.createElement("style");
    style.textContent = `
      nextjs-portal { display: none !important; }
      body { transition: transform 900ms cubic-bezier(.2,.8,.2,1); }
      #demo-layer { position: fixed; inset: 0; pointer-events: none; z-index: 2147483647; font-family: ui-sans-serif, system-ui, sans-serif; }
      #demo-cursor { position: absolute; width: 22px; height: 22px; margin: -3px 0 0 -3px; transition: transform 120ms; filter: drop-shadow(0 2px 3px rgba(0,0,0,.45)); }
      #demo-cursor.down { transform: scale(.85); }
      .demo-ripple { position: absolute; width: 46px; height: 46px; margin: -23px 0 0 -23px; border-radius: 50%;
        border: 3px solid rgba(139,92,246,.9); animation: demo-ripple 600ms ease-out forwards; }
      @keyframes demo-ripple { from { transform: scale(.3); opacity: 1; } to { transform: scale(1.4); opacity: 0; } }
      #demo-caption { position: absolute; left: 50%; bottom: 44px; transform: translate(-50%, 12px); opacity: 0;
        padding: 12px 22px; border-radius: 999px; background: rgba(15,15,25,.82); color: white; font-size: 22px; font-weight: 600;
        letter-spacing: -.01em; box-shadow: 0 10px 30px rgba(0,0,0,.35); backdrop-filter: blur(8px);
        transition: opacity 350ms, transform 350ms; white-space: nowrap; }
      #demo-caption.on { opacity: 1; transform: translate(-50%, 0); }
      .demo-card { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
        gap: 14px; color: white; opacity: 0; transition: opacity 450ms;
        background: radial-gradient(circle at 30% 20%, #7c3aed 0%, #312e81 45%, #0b0b17 100%); }
      .demo-card.on { opacity: 1; }
      .demo-card h1 { margin: 0; font-size: 68px; font-weight: 800; letter-spacing: -.03em; transform: translateY(14px);
        transition: transform 700ms cubic-bezier(.2,.8,.2,1); }
      .demo-card.on h1 { transform: none; }
      .demo-card p { margin: 0; font-size: 26px; opacity: .85; }
      .demo-card small { margin-top: 18px; font-size: 18px; opacity: .65; letter-spacing: .04em; }
    `;
    document.head.appendChild(style);

    const layer = document.createElement("div");
    layer.id = "demo-layer";
    layer.innerHTML = `
      <svg id="demo-cursor" viewBox="0 0 24 24"><path d="M3 2l7.5 19 2.6-7.4L20.5 11z" fill="white" stroke="black" stroke-width="1.4" stroke-linejoin="round"/></svg>
      <div id="demo-caption"></div>
      <div class="demo-card" id="demo-title"><h1></h1><p></p></div>
      <div class="demo-card" id="demo-end"><h1></h1><p></p><small></small></div>`;
    document.documentElement.appendChild(layer);

    const cursor = layer.querySelector<SVGElement>("#demo-cursor");
    const place = (x: number, y: number) => {
      if (cursor) cursor.style.left = `${x}px`;
      if (cursor) cursor.style.top = `${y}px`;
    };
    // Keep the cursor where it was before a page change.
    const last = sessionStorage.getItem("demo-cursor");
    if (last) {
      const [x, y] = last.split(",").map(Number);
      place(x ?? 0, y ?? 0);
    } else place(-50, -50);

    document.addEventListener(
      "mousemove",
      (e) => {
        place(e.clientX, e.clientY);
        sessionStorage.setItem("demo-cursor", `${e.clientX},${e.clientY}`);
      },
      true,
    );
    document.addEventListener(
      "mousedown",
      (e) => {
        cursor?.classList.add("down");
        const ripple = document.createElement("div");
        ripple.className = "demo-ripple";
        ripple.style.left = `${e.clientX}px`;
        ripple.style.top = `${e.clientY}px`;
        layer.appendChild(ripple);
        setTimeout(() => ripple.remove(), 700);
      },
      true,
    );
    document.addEventListener("mouseup", () => cursor?.classList.remove("down"), true);

    const card = (id: string, lines: string[], on: boolean) => {
      const el = layer.querySelector<HTMLElement>(id);
      if (!el) return;
      const parts = el.querySelectorAll("h1, p, small");
      lines.forEach((text, i) => {
        const part = parts[i];
        if (part) part.textContent = text;
      });
      el.classList.toggle("on", on);
    };

    Object.assign(window, {
      demo: {
        caption(text: string | null) {
          const el = layer.querySelector<HTMLElement>("#demo-caption");
          if (!el) return;
          if (text) el.textContent = text;
          el.classList.toggle("on", Boolean(text));
        },
        title(on: boolean, heading = "", subheading = "") {
          card("#demo-title", [heading, subheading], on);
        },
        end(on: boolean, heading = "", subheading = "", footer = "") {
          card("#demo-end", [heading, subheading, footer], on);
        },
        /** Zooms the app towards a point (0-1 of the window), or back with scale 1. */
        zoom(scale: number, originX = 0.5, originY = 0.5) {
          document.body.style.transformOrigin = `${originX * 100}% ${originY * 100}%`;
          document.body.style.transform = scale === 1 ? "" : `scale(${scale})`;
        },
      },
    });
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready);
  else ready();
}
