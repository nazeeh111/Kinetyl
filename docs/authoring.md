# Author a path and keep the exact source

Import a supported measured scene or verified plan in the studio. Enable **Edit paths**. Select an object/keyframe or segment/control in the point list, or select its handle in the world plot. Endpoints are shared by their adjacent segments; editing an endpoint changes that stored point only. No linked controls or times are inferred.

Drag on the disclosed 1/20 world-unit grid. Focus a handle and use arrow keys for exact 1/20 steps on one axis, retaining the other coordinate exactly. Exact x/y fields accept integers, decimals and fractions such as 7/3. Apply the point or press Enter; Cancel/Escape restores uncommitted fields or a pointer drag. Undo/Redo reverses committed path changes. Untouched rational coordinates, label envelopes and times are retained.

The world view is independent of the layout camera and remains fixed through edits and canvas changes. Extreme valid points can leave its visible bounds; use the point list and exact fields or **Fit draft to view**. Fit changes the view only. The plotted coordinates are approximate drawing values; saved coordinates and verification use exact rationals.

The JSON path source and visual controls share a draft. Pending JSON, including invalid/incomplete text, blocks visual edits. Choose **Apply JSON to draft** or **Discard JSON text** explicitly. Coordinate fields must likewise be applied/cancelled before compilation. No callback, imported code or external service executes.

**Compile draft paths** uses the existing bounded layout search and independent verification. Pending or failed edits disable both verified downloads. The previous verified document remains visible. **Return to last compiled edit** discards the pending draft and restores the latest verified paths and downloads, without another layout search. **Start over from the import → Restore imported original** returns to the imported source and clears path history. Save a failed draft before restoring if you want to retain it. NoSolution concerns the finite family; budget exhaustion is inconclusive. **Save source draft · unverified** exports valid, resolved draft data as `kinetyl-unverified-draft.scene.json`; it does not export a current verified layout or authenticate measurements. Invalid pending JSON/coordinates cannot be saved through this action. Reimporting a draft attempts compilation again under the same unchanged limits.

A frozen root-authored two-track/three-segment storyboard retained an untouched `9007199254740993/9007199254740992` control. The specified four-coordinate edit was structurally valid but exhausted the default 250000 work budget before a wide plan. That input was not tuned or retried with a larger budget. This is limiting evidence, not a successful independent authoring/export case. A separate positive example edits the shipped owned arch's first control y to 3/2; it is a supported illustration, not external demand.

Path editing deliberately changes authored motion. Do not move measured scientific data to avoid a presentation collision while claiming its meaning was preserved. Compilation itself continues to preserve the chosen source paths/timing and measured geometry, changing only supported label placement/framing. The editor supports endpoint and control changes plus exact subdivision. Text measurement, retiming, general camera motion and object construction stay outside the editor.


## Split a segment

Choose a control to split its segment. An interior keyframe selects the following segment. The final keyframe selects the preceding segment. If two handles coincide, choose the intended one from the point list first. The selected handle takes priority at the shared location. The chosen trajectory is drawn last with a heavier stroke and its own construction lines.

**Insert keyframe** uses the midpoint in **time**, independent of the playback cursor and zoom. This follows the [midpoint insertion workflow in Inkscape](https://inkscape-manuals.readthedocs.io/en/latest/node-operations.html) with exact motion timing. For a line the inserted position is the arithmetic mean of its endpoints. For a cubic with control polygon `A B C D`, average adjacent points recursively using rational arithmetic.

```text
E = (A+B)/2    F = (B+C)/2    G = (C+D)/2
H = (E+F)/2    J = (F+G)/2
K = (H+J)/2

first half     A E H K
second half    K J G D
```

[MIT’s de Casteljau construction](https://web.mit.edu/hyperbook/Patrikalakis-Maekawa-Cho/node13.html) and [Michigan Tech’s subdivision notes](https://pages.mtu.edu/~shene/COURSES/cs3621/NOTES/surface/bezier-sub.html) explain the two restricted polygons. The intervals use the same half of the original duration, so every point at every time stays fixed. Equal elapsed time need not imply equal distance traveled.

The new keyframe is selected for exact editing. Applying new coordinates changes the trajectory. Undo reverses a committed change in one step. The editor refuses an insertion if it would exceed 16 keyframes, the rational limits or the 4 MiB compact source limit. The original path and undo history remain intact. Apply or cancel pending coordinates or JSON first. A split creates a new source identity. Compile to refresh the placement and verification.
