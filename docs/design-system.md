# Design system

The console's visual language. The components live in `ui/src/components/` and are shown, in every
state and both themes, in Storybook (`cd ui && npm run storybook`).

## Principles

1. **Data first.** Surfaces are neutral; color appears only when it carries meaning.
2. **One skeleton for every service.** Whoever learned one screen can use the others.
3. **State always visible.** Healthy, warning and error show as color, icon and text, never color
   alone.
4. **Proportional actions.** Common actions are direct; destructive ones are explicit and say what
   will happen.
5. **Local and fast.** Nothing from the internet; no decorative motion; `prefers-reduced-motion`
   is honored.

## Color

Tokens are CSS variables in OKLCH (`ui/src/styles/tokens.css`), one role per variable, light on
`:root` and dark on `.dark`, mapped into Tailwind with `@theme inline`.

| Role | Light | Dark | Used for |
|---|---|---|---|
| `background` / `surface` / `surface-muted` | `#fbfbfc` / `#ffffff` / `#f0f0f3` | `#111113` / `#18191b` / `#212225` | Page, cards, wells |
| `border` / `border-strong` | `#d9d9e0` / `#7c7f89` | `#363a3f` / `#696e77` | Dividers / controls that must be seen |
| `text` / `text-muted` | `#1c2024` / `#60646c` | `#edeef0` / `#b0b4ba` | Body / secondary text |
| `accent` | `#4f46e5` | `#6366f1` | Focus ring, selection, indicators |
| `accent-solid` + `accent-foreground` | `#4f46e5` + white | `#4f46e5` + white | Primary buttons |
| `accent-text` | `#4f46e5` | `#a5b4fc` | Links |
| `success` on `success-bg` | `#166534` on `#dcfce7` | `#86efac` on `#052e16` | Ready, healthy |
| `warning` on `warning-bg` | `#92400e` on `#fef3c7` | `#fbbf24` on `#451a03` | Degraded |
| `danger` on `danger-bg` | `#991b1b` on `#fee2e2` | `#fca5a5` on `#450a0a` | Failed |
| `service` | set per service | set per service | Orientation only: rail marker, card edge |

**Indigo is action; the service color is where you are; green, amber and red are state;
everything else is neutral.** In dark mode, white text on `#6366f1` reaches only 4.47:1, so
buttons use `accent-solid` and links `accent-text`. `contrast-pairs.ts` lists every pair the UI
uses, and a test holds text to 4.5:1 and non-text to 3:1 in both themes.

## Type, space and shape

- Inter for the interface, JetBrains Mono for identifiers, payloads and endpoints; both bundled.
- Six sizes: 11, 12, 13 (base), 15, 18, 24 px.
- Spacing in multiples of 4 px; radius 6 px on controls, 10 px on cards.
- Two densities, comfortable (default) and compact, set on `<html data-density>`.

## Components

| Component | Purpose |
|---|---|
| `AppShell` | Skip link, rail and content region |
| `ServiceRail` | Overview first, one icon per service with its status dot, settings at the bottom (theme, language, density) |
| `StatusBadge` | A service status as icon and text |
| `ServiceCard` | A service on the overview: name, status, image, failure cause |
| `ConnectionBlock` | Connection details, each copyable, and the whole set as `.env`, `application.properties` or `application.yml` |
| `ActivityFeed` | What happened, translated, newest first |
| `EmptyState` / `ErrorState` | Why a place is empty or failed, and the way out |
| `CodeBlock` | Code to copy, with a live confirmation |

Primitives (`button`, `badge`, `card`, `tooltip`, `dropdown-menu`) are shadcn/ui on Radix,
copied into `ui/src/components/ui/` and fitted to the tokens. Interface icons come from Lucide.
Service marks come from the registry in `ui/src/brand/`; see its README for why they are
StackEmu's own.

## Accessibility and language

WCAG 2.2 AA: full keyboard use, visible focus, live regions for news, text alternatives for every
icon-only control. Every story runs through axe in CI. The UI speaks English (default, source of
the keys) and Brazilian Portuguese; themes follow the system or the user's choice.
