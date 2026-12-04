# Five-minute Phase 01 recording

Use the built app at `http://localhost:3000`. It opens in Indore. Internet is required for external map, weather, geocoding and routing services. Run through the recording once before presenting because public services may be slow. Do not claim that today's weather must contain rain.

| Time | Show | Say |
| --- | --- | --- |
| 0:00–0:35 | Map and area briefing | “JalRakshak's goal is street-level flood awareness and lower-risk evacuation planning. This build establishes the interface and connects real map, weather and driving data.” |
| 0:35–1:05 | Open **How to use**, then close | Explain the five actions: choose an area, select a journey, compare evidence, inspect weather, report an observation. |
| 1:05–2:00 | Search **Bombay Hospital Indore**, choose the correct result's **Set destination**, press **Compare routes** | “These paths come from an actual road network. They include distance, estimated time, directions and weather samples. We explicitly show that flood conditions are unknown.” |
| 2:00–2:35 | Select an alternative if returned; expand directions | Explain local report conflicts and sampled three-hour rain. Alternatives are provider-dependent; identical rainfall may reflect a shared forecast grid. |
| 2:35–3:10 | Weather timeline and details | “A genuine 0 mm forecast stays zero. It is not a flood-safety score. Missing data stays unknown.” |
| 3:10–3:45 | Select a map point and open the report form; cancel without creating a fictional incident | Show category, severity, description and consent. Reports are stored locally and start unreviewed. Explain the local review queue's limited authority. |
| 3:45–4:20 | Switch dark/light; show mobile bottom sheet; expand the map | Describe the map-first desktop layout, accessible mobile actions and reduced-motion support. |
| 4:20–5:00 | **System status** and **Demo controls** | “The next phases connect road-risk snapshots, confidence, a local graph router, official closures and deterministic offline scenarios. These are visibly marked as not connected, rather than simulated as live intelligence.” |

For the eventual full PRD presentation, replace the final section with actual engine-driven baseline → increased rainfall → 30/60/90-minute risks → road explanation → lower-risk route → incident → verification → official closure → reroute → deterministic reset. That sequence is a future acceptance gate, not currently available functionality.
