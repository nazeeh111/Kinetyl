# Validation scope

Before publication, the source is checked with independent rational critical-time oracles, Python/JavaScript normalization and plan parity, malformed and forged plan controls, resource-budget refusals, no-clobber output checks and an installed-wheel journey. Browser controls exercise edits, recovery, imports, aspect changes and downloads.

The eigenvalue example was measured with ManimGX 0.1.1 and Noto Sans. Native wide (960×540) and portrait (540×960) runs each inspected 145 object-ID frames and produced 145 normal-color pixel callbacks at 24 fps. Each dual pass charged 150,336,000 pixels. Wide uses scale 4/5; portrait uses 3/5. World trajectories and event times remain unchanged. Each receipt contains per-frame boxes, source identity, video hash and a four-pixel native correspondence tolerance. These are bounded observed results, not continuous raster or comprehension guarantees.

The source examples include five keyframes for each of three objects. Eigenvalues are exact affine branches; determinant values are exact only at their five samples and linearly interpolated between them. Native GPU checks are separate from hosted dependency-free tests. Hosted CI does not certify a GPU backend or replay the native rendering automatically.

No universal reverse engineering, new mathematical theory, speedup over another renderer, outside adoption or security advisory credit is claimed.


## Cubic motion, 0.2

The new curved-crossing example is an authored illustration of two paths sharing an arch, with a stationary reference. Version 2 stores explicit cubic controls and linear segment time. Wide and portrait retain identical source motion, times, fonts, outlines and envelope sizes; camera scales are 1 and 4/5. Actual ManimGX outputs each passed 145 ID-frame checks and 145 normal-frame callbacks at 24 fps, 960×540 and 540×960. Both charge 150336000 pixels across the two passes and decode as H.264. Native rendering required access to the Mac graphics adapter outside the restricted shell; a restricted attempt produced no video.

The polynomial test oracle uses the separately known generating roots for 700 factored cases. Additional cases cover irrational roots, repeated roots, strict tangency, viewport excursions, subframe stress, mismatched boundaries, malformed/tampered controls and arithmetic/work limits. Browser/Python normalization and complete plans agree; all retained version 1 examples recompile to their original plan values. Native positions use de Casteljau evaluation, separately compared with power-basis geometry. These checks establish only their stated cases and declared model.

The first attempted three-moving-stream portrait example had no solution in the finite constant-offset family. This limitation remains; the shipped illustration is not a claim that any curved scene can be laid out. No competitor runtime benchmark or outside adoption is claimed.


## Refining the crossing

Run `node --test tests/refinement.test.mjs` from a checkout with Python 3.11+ and Node 24. Each track in the bundled curved crossing is split into two, four and eight equal-time pieces. Splitting the first seven of those gives 15 pieces and reaches the existing 16-keyframe cap. For each piece, an independent Python test evaluates the Bernstein formula at four distinct rational times. Since the coordinate difference is at most cubic, exact agreement at four points proves identity across that piece.

The original search at `5eedc566b37ea429580afdaa80805f99499b6fb3` exhausted its default 250,000 units on this refinement. The revised Python search used 79,210 units including independent verification. Both engines now return the same complete plan. The unchanged single-segment case went from 69,918 to 18,910 units with identical plan output. These counts measure charged operations. They do not predict playback speed or elapsed time.

The solver still tries camera scales in declared order. After eliminating impossible single-label choices it searches the smallest remaining domains first. Pairwise conflicts are tested on demand and memoized within a scale. The sum of the cheapest remaining slots is a lower bound even if those slots conflict. Because each domain is cost-ordered, once the running cost plus that bound reaches the incumbent, every later choice at the same depth can be skipped. Keeping the first tie preserves deterministic results. See [Poole and Mackworth on branch and bound](https://artint.info/2e/html2e/ArtInt2e.Ch3.S8.SS1.html). The independent verifier still rechecks every constraint. `tests/test_layout_search.py` enumerates complete stationary assignments independently to check scales, costs, ties and infeasibility.

The hosted Linux Python 3.14 job opens the installed export in Chrome, exercises a keyboard insertion, undo, redo, compilation and plan download, verifies the saved JSON with the installed CLI and reopens it in portrait. It checks page width, handle size and tagged axe rules at 320, 390, 768 and 1440 pixels. Review synthetic images in the seven-day `kinetyl-studio` artifact. These checks cannot establish assistive technology behavior or native rendering.


The browser and Python kernels evaluate negative then positive inequalities in the same order. Both charge cubic work in the polynomial kernel. The cross-engine budget test measures the Python cost and checks that the browser returns the same full plan at that limit and becomes inconclusive one unit below. It covers both the original crossing and eight 15-piece tracks that require a smaller camera scale. The studio also exercises a full 4 MiB draft and a refused insertion with an unchanged saved source.
