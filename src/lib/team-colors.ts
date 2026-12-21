export interface TeamColors {
  abbreviation?: string;
  color?: string;
  alternateColor?: string;
}

/** Smallest OKLab distance at which two team colors still read as different. */
export const MIN_COLOR_DISTANCE = 0.15;

/** Used for the away team when no pair of real team colors is distinct. */
const FALLBACK_COLORS = ["64748b", "0f172a", "e2b33c"];

const parse = (color: string) =>
  [0, 2, 4].map(i => parseInt(color.slice(i, i + 2), 16));

const clean = (color?: string) => {
  const hex = color?.replace("#", "").toLowerCase() ?? "";
  return /^[0-9a-f]{6}$/.test(hex) ? hex : undefined;
};

/** Dark mode blends team colors 40% towards white so they stay visible. */
export function lightenForDarkMode(color: string) {
  return parse(color)
    .map(channel => Math.round(channel + (255 - channel) * 0.4))
    .map(channel => channel.toString(16).padStart(2, "0"))
    .join("");
}

function oklab(color: string) {
  const [r, g, b] = parse(color).map(channel => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const distance = (a: string, b: string) => {
  const [x, y] = [oklab(a), oklab(b)];
  return Math.hypot(...x.map((value, i) => value - y[i]));
};

/** How different two colors look, in whichever theme they are closest. */
export const colorDistance = (a: string, b: string) =>
  Math.min(
    distance(a, b),
    distance(lightenForDarkMode(a), lightenForDarkMode(b)),
  );

/** Near-white team names and headers would vanish on the light theme. */
const isUsable = (color: string) => oklab(color)[0] < 0.93;

/**
 * Colors for two teams playing each other that never look alike. Both teams
 * keep their main color if they can; otherwise the away team changes first.
 */
export function matchupColors(away: TeamColors, home: TeamColors) {
  const awayColor = clean(away.color);
  const homeColor = clean(home.color);
  if (!awayColor || !homeColor) return { away: awayColor, home: homeColor };

  const alternate = (team: TeamColors) => {
    const color = clean(team.alternateColor);
    return color && isUsable(color) ? [color] : [];
  };
  for (const h of [homeColor, ...alternate(home)]) {
    for (const a of [awayColor, ...alternate(away)]) {
      if (colorDistance(a, h) >= MIN_COLOR_DISTANCE)
        return { away: a, home: h };
    }
  }
  const [fallback] = [...FALLBACK_COLORS].sort(
    (a, b) => colorDistance(b, homeColor) - colorDistance(a, homeColor),
  );
  return { away: fallback, home: homeColor };
}

/** Squares shows the Patriots in red unless that clashes with the opponent. */
export function squaresColors(away: TeamColors = {}, home: TeamColors = {}) {
  const preferRed = (team: TeamColors) =>
    team.abbreviation?.toLowerCase() === "ne" && team.alternateColor
      ? { color: team.alternateColor, alternateColor: team.color }
      : team;
  return matchupColors(preferRed(away), preferRed(home));
}
