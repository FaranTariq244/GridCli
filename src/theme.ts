/** Palette lifted from the Claude Design prototype (design/project/Grid CLI.dc.html). */
export const T = {
  bg: "#14161a",
  bgTitlebar: "#101216",
  bgPanel: "#16191e",
  bgPane: "#0f1115",
  bgRaised: "#191d22",
  bgPopover: "#1f242a",
  bgHover: "#20242a",
  bgActive: "#22272e",
  border: "#23272e",
  borderMid: "#2b3037",
  borderPop: "#2f353d",
  txt: "#b9bfc9",
  txtBright: "#e4e8ee",
  txtHead: "#cfd4dc",
  txtMuted: "#a8aeb8",
  dim: "#5f666f",
  dimmer: "#6b7280",
  faint: "#565d66",
  acc: "#56b6c2",
  accHover: "#69c8d3",
  accInk: "#0e1417",
  ok: "#7fb37a",
  okBright: "#93c98c",
  err: "#d1706b",
  errBright: "#ffa9a3",
  warn: "#d1a355",
  warnBright: "#e0b565",
  mag: "#a68fd1",
  badgeInk: "#12161a",
};

/** Pane label swatches. */
export const SW = ["#56b6c2", "#7fb37a", "#d1a355", "#d1706b", "#a68fd1", "#8b929c"];

export const MONO = `"JetBrains Mono", ui-monospace, monospace`;
export const SANS = `"IBM Plex Sans", system-ui, sans-serif`;

export const rgba = (hex: string, a: number): string => {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((x) => x + x).join("") : h;
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
