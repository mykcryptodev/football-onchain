import { useTheme } from "next-themes";

import { lightenForDarkMode } from "@/lib/team-colors";

/**
 * Formats a team color and adjusts it for dark mode if needed.
 * In dark mode, colors are lightened to improve visibility.
 *
 * @param color - The team color (may or may not have # prefix)
 * @param isDarkMode - Whether dark mode is active
 * @returns Formatted color with # prefix, lightened if in dark mode
 */
function formatTeamColor(
  color: string | undefined,
  isDarkMode: boolean,
): string | undefined {
  if (!color) return undefined;

  // Ensure color has # prefix
  const hex = color.startsWith("#") ? color.slice(1) : color;
  if (hex.length !== 6) return `#${hex}`; // Invalid hex, return as-is

  return `#${isDarkMode ? lightenForDarkMode(hex) : hex}`;
}

/**
 * Hook to format team colors with dark mode support.
 * Returns a function that formats colors and adjusts them for dark mode.
 *
 * @example
 * ```tsx
 * const formatTeamColor = useTeamColors();
 * const homeColor = formatTeamColor(gameScore?.homeTeamColor);
 * ```
 */
export function useTeamColors() {
  const { resolvedTheme } = useTheme();
  const isDarkMode = resolvedTheme === "dark";

  return (color: string | undefined) => formatTeamColor(color, isDarkMode);
}
