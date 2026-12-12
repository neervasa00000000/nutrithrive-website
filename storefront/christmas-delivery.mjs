export const CHRISTMAS_CUTOFFS = [
  { region: "VIC", shortRegion: "Vic", date: "2026-12-21" },
  { region: "Metro NSW, ACT, QLD, SA & TAS", shortRegion: "metro NSW/ACT/Qld/SA/Tas", date: "2026-12-18" },
  { region: "WA", shortRegion: "WA", date: "2026-12-17" },
  { region: "NT", shortRegion: "NT", date: "2026-12-15" },
];
export const CHRISTMAS_NOTICE_FIRST_DAY = "2026-11-09";
export function christmasNoticeActive(day) {
  return day >= CHRISTMAS_NOTICE_FIRST_DAY && day <= CHRISTMAS_NOTICE_LAST_DAY;
}
export const CHRISTMAS_NOTICE_LAST_DAY = "2026-12-22";
// Midnight after the last display day, with Melbourne's December daylight-saving offset.
export const CHRISTMAS_NOTICE_HIDE_AT = "2026-12-23T00:00:00+11:00";
export function christmasCutoffLabel(cutoff) {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Melbourne", weekday: "short", day: "numeric", month: "short",
  }).format(new Date(`${cutoff.date}T12:00:00+11:00`)).replace(",", "");
}
export function christmasOrderByLine() {
  return `Christmas order-by: ${CHRISTMAS_CUTOFFS.map(row => `${row.shortRegion} ${christmasCutoffLabel(row)}`).join("; ")}.`;
}
