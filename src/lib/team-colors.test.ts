import { describe, expect, test } from "bun:test";

import {
  colorDistance,
  matchupColors,
  MIN_COLOR_DISTANCE,
  squaresColors,
} from "./team-colors";

// ESPN's color and alternateColor for every team, 2026-12-21
const TEAMS = [
  ["ARI", "a40227", "ffffff"],
  ["ATL", "a71930", "000000"],
  ["BAL", "29126f", "000000"],
  ["BUF", "00338d", "d50a0a"],
  ["CAR", "0085ca", "000000"],
  ["CHI", "0b1c3a", "e64100"],
  ["CIN", "fb4f14", "000000"],
  ["CLE", "472a08", "ff3c00"],
  ["DAL", "002a5c", "b0b7bc"],
  ["DEN", "0a2343", "fc4c02"],
  ["DET", "0076b6", "bbbbbb"],
  ["GB", "204e32", "ffb612"],
  ["HOU", "021018", "eb0028"],
  ["IND", "003b75", "ffffff"],
  ["JAX", "007487", "d7a22a"],
  ["KC", "e31837", "ffb612"],
  ["LV", "000000", "a5acaf"],
  ["LAC", "0080c6", "ffc20e"],
  ["LAR", "003594", "ffd100"],
  ["MIA", "008e97", "fc4c02"],
  ["MIN", "4f2683", "ffc62f"],
  ["NE", "002a5c", "c60c30"],
  ["NO", "d3bc8d", "000000"],
  ["NYG", "003c7f", "c9243f"],
  ["NYJ", "115740", "ffffff"],
  ["PHI", "06424d", "000000"],
  ["PIT", "000000", "ffb612"],
  ["SF", "aa0000", "b3995d"],
  ["SEA", "002a5c", "69be28"],
  ["TB", "bd1c36", "3e3a35"],
  ["TEN", "4495d2", "001532"],
  ["WSH", "5a1414", "ffb612"],
].map(([abbreviation, color, alternateColor]) => ({
  abbreviation,
  color,
  alternateColor,
}));
const team = (name: string) => TEAMS.find(t => t.abbreviation === name)!;

describe("team colors", () => {
  test("no NFL matchup ever gets two similar colors", () => {
    for (const pick of [matchupColors, squaresColors]) {
      for (const away of TEAMS) {
        for (const home of TEAMS) {
          if (away === home) continue;
          const colors = pick(away, home);
          expect(
            colorDistance(colors.away!, colors.home!),
          ).toBeGreaterThanOrEqual(MIN_COLOR_DISTANCE);
        }
      }
    }
  });

  test("the Patriots are red, but navy against the Chiefs", () => {
    expect(squaresColors(team("NE"), team("MIA")).away).toBe("c60c30");
    expect(squaresColors(team("NE"), team("KC"))).toEqual({
      away: "002a5c",
      home: "e31837",
    });
    expect(squaresColors(team("KC"), team("NE")).away).not.toBe("e31837");
  });

  test("teams that already look different keep their main colors", () => {
    expect(matchupColors(team("KC"), team("BUF"))).toEqual({
      away: "e31837",
      home: "00338d",
    });
  });

  test("identical teams without a usable alternate still differ", () => {
    for (const color of ["003b75", "000000", "ffffff", "64748b", "e2b33c"]) {
      const same = { color, alternateColor: "ffffff" };
      const colors = matchupColors(same, { color });
      expect(colorDistance(colors.away!, colors.home!)).toBeGreaterThanOrEqual(
        MIN_COLOR_DISTANCE,
      );
    }
  });

  test("missing colors stay missing", () => {
    expect(matchupColors({}, team("KC"))).toEqual({
      away: undefined,
      home: "e31837",
    });
  });
});
