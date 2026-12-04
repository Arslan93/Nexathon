# Phase 03 recording script — flood-aware routing

Run `npm run setup` to install the new NetworkX dependency, then `npm start`. Open http://localhost:3000. Use the default labelled scenario. Optional online street tiles are under Map layers; the graph itself works offline after setup.

1. **Introduce the difference.** “An ordinary map minimizes travel distance or time. Our backend removes severe, closed and unknown road segments, then penalizes moderate and high risk. These risk inputs are simulated on real OSM roads.”
2. **Plan a journey.** Select Find a safer route, then Try forecast detour. At Now, show the 1.75 km recommendation, its mean risk of 16 and the 1.71 km eligible alternative with mean risk 18.3. ETA is unavailable.
3. **Forecast ahead.** Select +90 minutes. The backend recomputes: 2.17 km, mean risk 34.5. The shorter eligible alternative is 1.92 km, mean risk 38. Open the explanation for the three severe segments excluded from the distance-only reference.
4. **Close a road.** Click Simulate closure on this route. Explain that it saves a local scenario closure, hides the old route and recomputes. Show the changed path and dotted closed-road stroke. Remove closure restores the original route. These are not official closure orders.
5. **Show the failure case.** Open a severe road in the road list and choose Destination here. The planner displays No safe route found rather than drawing a hazardous fallback. Use Edit start and destination → Try forecast detour to restore the example.
6. **Explain the implementation.** FastAPI owns the model and routing, NetworkX searches the directed road graph, and SQLite stores snapshots and simulated closures. The frontend displays the exact returned road geometry and validates its snapshot identity.
7. **State the scope.** “This is a bounded prototype. Live field data, validation, official closures and turn restrictions are still needed before real emergency use. Live map keeps ordinary provider routes separate.”

For a phone recording, Route opens the planner. The initial result collapses the sheet to show the map; reopen Route for the comparison. Fit selected route returns to the map. Keep DEMO visible throughout.
