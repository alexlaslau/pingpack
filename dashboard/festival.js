import { distanceMeters } from "./queues.js";

export const MAP_WIDTH = 1000;
const MAP_HEIGHT = 840;
const FESTIVAL_BOUNDS = { north: 44.433, south: 44.427, west: 26.095, east: 26.105 };

export function project(lat, lon) {
  const { north, south, west, east } = FESTIVAL_BOUNDS;
  if (lat > north || lat <= south || lon < west || lon >= east) return null;
  return {
    x: ((lon - west) / (east - west)) * MAP_WIDTH,
    y: ((north - lat) / (north - south)) * MAP_HEIGHT,
  };
}

export const METERS_PER_PIXEL = distanceMeters(unproject(0, 0), unproject(1, 0));

export function unproject(x, y) {
  const { north, south, west, east } = FESTIVAL_BOUNDS;
  return {
    lat: north - (y / MAP_HEIGHT) * (north - south),
    lon: west + (x / MAP_WIDTH) * (east - west),
  };
}

const METERS_PER_DEGREE = 111_320;
const { north, south, west, east } = FESTIVAL_BOUNDS;
const MAP_WIDTH_METERS = (east - west) * METERS_PER_DEGREE * Math.cos((((north + south) / 2) * Math.PI) / 180);
const MAP_HEIGHT_METERS = (north - south) * METERS_PER_DEGREE;
export const SQUARE_METERS_PER_PIXEL = (MAP_WIDTH_METERS / MAP_WIDTH) * (MAP_HEIGHT_METERS / MAP_HEIGHT);

export const NAMED_ZONES = [
  { name: "Fața scenei principale", x: 380, y: 120, width: 240, height: 60 },
  { name: "Public scena principală", x: 290, y: 180, width: 420, height: 120 },
  { name: "Scena 2", x: 760, y: 300, width: 110, height: 180 },
  { name: "Food court", x: 120, y: 360, width: 200, height: 140 },
  { name: "Camping", x: 50, y: 600, width: 330, height: 200 },
  { name: "WC", x: 700, y: 640, width: 90, height: 50 },
  { name: "Punct medical", x: 560, y: 460, width: 70, height: 60 },
  { name: "Intrare principală", x: 455, y: 760, width: 90, height: 60 },
  { name: "Intrare vest", x: 20, y: 395, width: 65, height: 70 },
];
