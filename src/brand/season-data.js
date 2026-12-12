/* Typical Nigerian cocoa calendar (south-west belt, Ondo/Osun/Ekiti).
   Volumes are an illustrative share of the year's biggest month, not hub records. */
export const PHASES = {
  main: { label: 'Main crop', color: '#9A4F24' },
  light: { label: 'Light crop', color: '#4A78B0' },
  low: { label: 'Tapering / lean', color: '#B98A2E' },
};
export const MONTHS = [
  ['Jan', 85, 'main', 'Main crop still strong. Harmattan dries beans fast.'],
  ['Feb', 55, 'low', 'Main crop tapering. Fewer pods each week.'],
  ['Mar', 35, 'low', 'Main crop ending. Last of the dry-season beans.'],
  ['Apr', 25, 'low', 'Lean month. Rains start, little to harvest.'],
  ['May', 35, 'light', 'Light crop begins. Wet weather, drying is slow.'],
  ['Jun', 40, 'light', 'Light crop peak. Smaller beans, watch moisture.'],
  ['Jul', 35, 'light', 'Light crop continues in heavy rains.'],
  ['Aug', 15, 'low', 'Lean. The "August break" — almost nothing in.'],
  ['Sep', 20, 'low', 'Lean. Farms gearing up for the main crop.'],
  ['Oct', 70, 'main', 'Main crop opens. Volumes climb fast.'],
  ['Nov', 100, 'main', 'Main crop peak. The busiest weeks of the year.'],
  ['Dec', 100, 'main', 'Main crop peak. Best beans of the year.'],
];
export const START = { main: 9, light: 4 }; // month index where each crop opens

export function headline(m) {
  const [, , phase] = MONTHS[m];
  if (phase === 'main' && m !== 9 && m !== 0) return ['In season: main crop at its peak', 'The main crop runs October to March. Volumes start falling from February.'];
  if (m === 9) return ['In season: the main crop has just opened', 'Volumes climb through October and peak in November and December.'];
  if (m === 0) return ['In season: main crop, past its peak', 'Still strong this month. Expect it to taper from February.'];
  if (m === 1 || m === 2) return ['Almost out of season: main crop tapering', 'The main crop ends in March. The smaller light crop starts around May.'];
  if (m === 3) return ['Out of season: lean month', 'Little cocoa until the light crop starts in May.'];
  if (phase === 'light') return ['In season: light crop', 'The light (mid) crop runs May to July. Smaller volumes and smaller beans than the main crop.'];
  return ['Almost out of season: lean months', 'Very little cocoa until the main crop opens in October.'];
}

export function nextChange(m) {
  const cands = [[START.main, 'Main crop opens'], [START.light, 'Light crop opens'], [1, 'Main crop starts tapering'], [7, 'Lean months start']];
  let best = null;
  for (const [i, what] of cands) { const d = (i - m + 12) % 12 || 12; if (!best || d < best[0]) best = [d, what, i]; }
  return `${best[1]} in ${MONTHS[best[2]][0]}${best[0] === 1 ? ' (next month)' : ` (in about ${best[0]} months)`}`;
}

export const TIPS = {
  farmer: (p) => p === 'main' ? 'Dry beans for 6–7 sunny days and bring them in under 8% moisture. Harmattan helps; keep them off bare ground.'
    : p === 'light' ? 'Rainy weeks make drying slow. Use raised mats and cover beans at night so they don’t mould.'
      : 'Little to harvest now. A good time to prune, clear weeds and treat for black pod before the next crop.',
  client: (p) => p === 'main' ? 'Most cocoa is available now. Place orders early so containers fill fast.'
    : p === 'light' ? 'Light-crop beans are smaller. Orders fill more slowly; allow extra weeks.'
      : 'Supply is thin. Large orders may wait for the next crop — plan around October.',
  hub: (p) => p === 'main' ? 'Peak intake. Expect long queues at receiving and keep enough graders on shift.'
    : p === 'light' ? 'Wet season: test moisture on every lot and expect more holds.'
      : 'Quiet weeks. Good time for scale calibration, store cleaning and fumigation.',
  driver: (p) => p === 'main' ? 'Busiest trucking season. Expect more trips.'
    : p === 'light' ? 'Rainy season: roads are slower, check tarpaulins on every trip.'
      : 'Fewer trips until the next crop.',
};
export const tipFor = (role) => role === 'farmer' ? TIPS.farmer : role === 'client' ? TIPS.client : role === 'driver' ? TIPS.driver : role === 'field_officer' ? TIPS.farmer : TIPS.hub;

