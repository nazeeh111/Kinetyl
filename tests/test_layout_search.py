"""Exhaustive small-layout oracle independent of the search implementation."""
from fractions import Fraction as F
from itertools import combinations, product
from random import Random
import unittest

from kinetyl import compile_scene, NoSolution, verify_plan
from test_core import scene


def best_static_layout(source):
    # Fixed markers allow independent spatial enumeration with no time slicing.
    gap = F(source["margin"])
    centers = [tuple(map(F, n["keyframes"][0][1:])) for n in source["nodes"]]
    viewport = (F(4 * source["export"]["width"], source["export"]["height"]), F(4))
    half = [(F(n["envelope"]["width"])/2, F(n["envelope"]["height"])/2) for n in source["nodes"]]
    radii = [F(n["radius"]) for n in source["nodes"]]
    neighbors = ((0,1), (0,-1), (1,0), (-1,0), (1,1), (-1,1), (1,-1), (-1,-1),
                 (0,2), (0,-2), (2,0), (-2,0))

    def visible(center, size):
        return all(abs(c) + h <= edge for c, h, edge in zip(center, size, viewport))

    def separate(first, size, second, other):
        return any(abs(a-b) >= h+k+gap for a, h, b, k in zip(first, size, second, other))

    for scale in map(F, source["camera_scales"]):
        dots = [((x*scale, y*scale), (r,r)) for (x,y),r in zip(centers, radii)]
        if not all(visible(*dot) for dot in dots):
            continue
        domains = []
        for (center, (radius,_)), size in zip(dots, half):
            domain = []
            for index, direction in enumerate(neighbors):
                offset = tuple(m*(h+radius+gap) for m,h in zip(direction,size))
                label = tuple(c+o for c,o in zip(center,offset))
                if visible(label,size) and all(separate(label,size,*dot) for dot in dots):
                    domain.append((index,offset,label))
            domains.append(domain)
        order = sorted(range(len(dots)), key=lambda i: len(domains[i]))
        candidates = []
        for choice in product(*domains):
            if all(separate(choice[i][2],half[i],choice[j][2],half[j])
                   for i,j in combinations(range(len(choice)), 2)):
                candidates.append((sum(k for k,_,_ in choice), tuple(choice[i][0] for i in order),
                                   [tuple(map(str, offset)) for _,offset,_ in choice]))
        if candidates:
            return str(scale), min(candidates)[2]
    return None


class LayoutSearchTests(unittest.TestCase):
    def test_first_scale_minimum_cost_and_stable_ties_match_full_enumeration(self):
        rng = Random(10321)
        seen = set()
        for case in range(16):
            source = scene(3, portrait=bool(case % 2))
            for i, node in enumerate(source["nodes"]):
                x,y = (rng.randint(-4,4), rng.randint(-4,4)) if case else (0,0)
                node["keyframes"] = [[0,x,y],[3,x,y]]
                if i == 2:
                    node["envelope"]["width"] = "13/5"
                if case == 15:
                    node["envelope"]["width"] = "15"
            expected = best_static_layout(source)
            with self.subTest(case=case):
                if expected is None:
                    seen.add(None)
                    with self.assertRaises(NoSolution):
                        compile_scene(source)
                else:
                    plan = compile_scene(source)
                    self.assertTrue(verify_plan(plan)["valid"])
                    layout = plan["layout"]
                    seen.add(layout["camera_scale"])
                    self.assertEqual((layout["camera_scale"], [(v["x"],v["y"]) for v in layout["offsets"]]),
                                     expected)
        self.assertIn(None, seen)
        self.assertIn("1", seen)
        self.assertGreaterEqual(len(seen), 3)
