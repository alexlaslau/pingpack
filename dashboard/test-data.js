const now = Math.floor(Date.now() / 1000);

const crowds = [
  { zone: "scena", lat: 44.43171, lon: 26.1, people: 12 },
  { zone: "scena-stanga", lat: 44.43171, lon: 26.0996, people: 7 },
  { zone: "food", lat: 44.43, lon: 26.0972, people: 4 },
  { zone: "scena2", lat: 44.43029, lon: 26.1032, people: 4 },
  { zone: "camping", lat: 44.428, lon: 26.0964, people: 4 },
  { zone: "intrare", lat: 44.42743, lon: 26.1, people: 2 },
  { zone: "medical", lat: 44.4295, lon: 26.1009, people: 1 },
];

const crowdPositions = crowds.flatMap(({ zone, lat, lon, people }) =>
  Array.from({ length: people }, (_, index) => ({
    msgId: `test-${zone}-${index}`,
    jump_times: 5,
    type: "pos",
    id: `${zone}-${index}`,
    path: [`${zone}-${index}`, "MAC"],
    lat: lat + ((index % 3) - 1) * 0.00001,
    lon: lon + ((index % 4) - 1.5) * 0.00002,
    ts: now,
  })),
);

const walker = { jump_times: 5, type: "pos", id: "walker", path: ["walker", "MAC"], ts: now };

const sosFromA = {
  msgId: "test-sos-a",
  jump_times: 2,
  type: "sos",
  id: "A",
  path: ["A", "B", "C", "MAC"],
  lat: 44.43121,
  lon: 26.1014,
  ts: now - 45,
};

const sosFromB = {
  msgId: "test-sos-b",
  jump_times: 3,
  type: "sos",
  id: "B",
  path: ["B", "C", "MAC"],
  lat: 44.42964,
  lon: 26.0976,
  ts: now,
};

export const testMessages = [
  ...crowdPositions,
  { ...walker, msgId: "test-walker-camping", lat: 44.428, lon: 26.0964 },
  { ...walker, msgId: "test-walker-food", lat: 44.43, lon: 26.0972 },
  sosFromA,
  sosFromA,
  sosFromB,
];
