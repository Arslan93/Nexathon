# Nepal judge presentation — 60 seconds

Start with `npm start` and open http://localhost:3000. The **Nepal / Kathmandu Valley** pilot opens automatically. Use a desktop browser at 100% zoom and full screen. The coloured roads and mapped river are bundled, so this presentation view works after setup even if street-map tiles are slow.

1. **What it shows (0–15 seconds).** “These 634 road segments are actual OpenStreetMap geometry from a small area in Kathmandu Valley. The flood risk is clearly marked as a simulated scenario. Green, yellow, orange and red show road-level risk; grey means insufficient data.” Point to the area selector and the risk legend.
2. **Why forecasting matters (15–30 seconds).** Select **Explore +90 min**. “The backend recomputes risk at Now, +30, +60 and +90 minutes. In this scenario, more streets become high or severe, and unknown streets stay unknown.” Use the bottom time selector to show one more horizon.
3. **The difference from a normal map (30–50 seconds).** Click **Find a safer route**, then **Try Kathmandu pilot route**. “We route on the real mapped street graph. Severe, closed and unknown roads are excluded, while moderate and high risk add cost. This displays the chosen route and its exposure, not just A-to-B distance.” If useful, click **Simulate closure on this route** to show a recalculation.
4. **Scope (50–60 seconds).** “This is a bounded Nepal pilot with illustrative flood inputs, not a live prediction or emergency instruction. With measured drainage, elevation, rain and official closure feeds, the same backend flow can support a validated service.”

Use **India / Vijay Nagar** in the area selector to show the second pilot. **Live map** is a separate worldwide view with ordinary driving directions and weather; it does not claim flood-safe routing.
