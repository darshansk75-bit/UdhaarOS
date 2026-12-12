---
name: intentional-ui
description: >
  Design and build clean, high-craft frontend layouts, components, typography,
  and responsive interfaces. Do NOT use for pure backend APIs/database logic
  (use pragmatic-code) or long-form copywriting (use clean-copy).
---

# Intentional, Design-Heavy UI Rules

## 1. Banned Generic AI Visual Tropes
Never generate default "AI SaaS" templates. Explicitly avoid:
- Purple, indigo, or cyan glow gradients on dark backgrounds (`bg-gradient-to-r from-purple-500 to-indigo-500`).
- Centered hero sections with a highlighted/gradient middle word in the headline (e.g., `Ship faster with <span>Intelligence</span>`).
- Generic 3-column symmetric feature grids with glowing borders and decorative floating pill badges above every heading.
- Gratuitous `animate-pulse`, bouncy hover scales, or decorative blobs that serve no functional purpose.

## 2. Design-Heavy Craft & Layout Hierarchy
- **Editorial & tactile structure:** Favor asymmetric splits, crisp Swiss/editorial grids, clear visual anchors, and functional density over empty marketing fluff.
- **Typography discipline:** Pair one clean geometric/grotesque sans-serif for UI/headings with a crisp monospace font for metrics, timestamps, tags, and technical metadata. Use tight display tracking (`-0.02em` to `-0.03em`) and strict size hierarchy.
- **Restrained color & surfaces:** Build on a neutral, high-contrast surface palette (warm paper/off-white or deep matte charcoal/ink) with **1 decisive accent color** reserved strictly for primary actions and active states. Define boundaries with crisp `1px` structural borders and subtle tonal surface shifts rather than heavy drop shadows.
- **Purposeful motion:** Keep transitions fast (`120ms–180ms`, `ease-out`) and tied strictly to user state changes (hover, focus, drawer open, active tab).

## 3. Frontend Engineering & Web Quality
- **Zero UI dead code:** When removing a UI element, delete its component file, state hooks, props, and unused CSS/assets completely.
- **No function comments:** Apply the same strict comment ban—components and event handlers must rely on clear naming, never `// Handle click` comments.
- **Real states & accessibility:** Always ship intentional empty, loading, and error states; use semantic HTML (`<main>`, `<nav>`, `<article>`, `<button>`), visible `:focus-visible` rings, explicit image dimensions (zero CLS), and mobile-first responsive grids.
