# JalRakshak design foundation

## Identity

`frontend/public/brand/jalrakshak-logo.png` is the logo supplied by the project owner. The running interface displays that exact wordmark. `icon.svg` presents the shield portion of the same artwork for the favicon and small app states; it embeds the source pixels without redrawing them. `wordmark.svg` is a wrapper around the PNG for places that require SVG. The header applies a theme filter in dark mode so the dark lettering stays legible.

Use the icon for application/favicons and the full lockup for documents. Preserve clear space around the mark and its proportions. The brand component exposes the product name to screen readers.

## Tokens and typography

The source of truth is `frontend/src/styles/tokens.css`. It defines semantic backgrounds, surfaces, text, muted text, borders, actions, risk classifications, spacing, radii, font stacks, easing and motion duration. Components consume tokens instead of hard-coding a second theme.

- **Manrope:** headings and brand.
- **Inter:** interface labels and prose.
- **IBM Plex Mono:** coordinates, quantities and timestamps, using tabular numerals.
- Font files are bundled locally; no Google Fonts request is necessary.
- OFL notices are included in `frontend/public/licenses/`.

Risk colours represent low/moderate/high/severe only when risk data exists. Blue means selection/action, not safe roads. Local observations use neutral markers and text status. An unknown flood assessment is never green.

## Reusable components

| Component | Rules |
| --- | --- |
| Button / IconButton | Primary, secondary and quiet variants; explicit disabled state; icon controls carry accessible names |
| PanelHeading | Optional section label, clear title and optional action |
| Empty / Notice | Explain missing data and recovery; no fake values or loading percentages |
| Modal | Native dialog focus containment, Escape and explicit close button |
| RainChart / Forecast | Actual hourly source values; precise selectable hour; zero, trace and missing values remain distinct |
| MapCanvas | Persistent Leaflet map; independent route, endpoint, observation, hospital and radar layers |
| Mobile sheet | Touch drag handle plus accessible expand/collapse button; independently scrolling content |

Keyboard focus is visible. Important mobile controls are at least 44px. Compact chart labels, brand descriptors and attribution remain smaller than body copy; a full WCAG audit remains a Phase 06 gate.

## Current motion

Use short opacity/transform transitions for panels, selected routes and notifications. Theme/surface changes are subtle. The map does not rebuild on metric updates. `prefers-reduced-motion` disables CSS motion. Interactive controls respond immediately.

Current route reveal is a fade of actual returned geometry. Stroke-progressive drawing, risk colour morphing, reroute storytelling, contribution bars and scenario playback require later phases and are not claimed as implemented. The mobile sheet supports directional drag and a button; a spring-physics engine is not yet implemented.

## Responsive composition

- 1280–1920px: area briefing and contextual inspector alongside a dominant map.
- 768–1100px: briefing yields space to the inspector; compact navigation.
- 360–430px: full map with collapsed or expanded bottom sheet and thumb-accessible navigation.
- 320px: practical compact layout; suppress secondary brand/legend detail rather than overflow.

Critical actions remain anchored beneath the desktop briefing while its data scrolls. Route fitting includes panel offsets. Search supports explicit start/destination choices as an alternative to clicking the map.
