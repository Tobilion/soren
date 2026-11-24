export type UnitCategory = 'length' | 'mass' | 'temperature' | 'data' | 'speed' | 'time' | 'currency';

export interface UnitDef {
  id: string;
  label: string;
  factorToBase: number;
  isCelsius?: boolean;
  isFahrenheit?: boolean;
  isKelvin?: boolean;
}

export const UNIT_CATEGORIES: Record<UnitCategory, { label: string; units: UnitDef[] }> = {
  length: {
    label: 'Length',
    units: [
      { id: 'm', label: 'Meter (m)', factorToBase: 1 },
      { id: 'km', label: 'Kilometer (km)', factorToBase: 1000 },
      { id: 'cm', label: 'Centimeter (cm)', factorToBase: 0.01 },
      { id: 'mi', label: 'Mile (mi)', factorToBase: 1609.344 },
      { id: 'ft', label: 'Foot (ft)', factorToBase: 0.3048 },
    ],
  },
  mass: {
    label: 'Mass',
    units: [
      { id: 'kg', label: 'Kilogram (kg)', factorToBase: 1 },
      { id: 'g', label: 'Gram (g)', factorToBase: 0.001 },
      { id: 'lb', label: 'Pound (lb)', factorToBase: 0.45359237 },
      { id: 'oz', label: 'Ounce (oz)', factorToBase: 0.0283495231 },
    ],
  },
  temperature: {
    label: 'Temperature',
    units: [
      { id: 'c', label: 'Celsius (°C)', factorToBase: 1, isCelsius: true },
      { id: 'f', label: 'Fahrenheit (°F)', factorToBase: 1, isFahrenheit: true },
      { id: 'k', label: 'Kelvin (K)', factorToBase: 1, isKelvin: true },
    ],
  },
  data: {
    label: 'Data (SI & IEC)',
    units: [
      { id: 'B', label: 'Byte (B)', factorToBase: 1 },
      { id: 'kB', label: 'Kilobyte SI (kB = 1000 B)', factorToBase: 1000 },
      { id: 'KiB', label: 'Kibibyte IEC (KiB = 1024 B)', factorToBase: 1024 },
      { id: 'MB', label: 'Megabyte SI (MB)', factorToBase: 1_000_000 },
      { id: 'MiB', label: 'Mebibyte IEC (MiB)', factorToBase: 1_048_576 },
      { id: 'GB', label: 'Gigabyte SI (GB)', factorToBase: 1_000_000_000 },
      { id: 'GiB', label: 'Gibibyte IEC (GiB)', factorToBase: 1_073_741_824 },
    ],
  },
  speed: {
    label: 'Speed',
    units: [
      { id: 'mps', label: 'm/s', factorToBase: 1 },
      { id: 'kmh', label: 'km/h', factorToBase: 1 / 3.6 },
      { id: 'mph', label: 'mph', factorToBase: 0.44704 },
    ],
  },
  time: {
    label: 'Time',
    units: [
      { id: 's', label: 'Seconds (s)', factorToBase: 1 },
      { id: 'min', label: 'Minutes (min)', factorToBase: 60 },
      { id: 'hr', label: 'Hours (hr)', factorToBase: 3600 },
      { id: 'day', label: 'Days (d)', factorToBase: 86400 },
    ],
  },
  currency: {
    label: 'Currency (Offline)',
    units: [
      { id: 'USD', label: 'USD ($)', factorToBase: 1 },
      { id: 'EUR', label: 'EUR (€)', factorToBase: 1.09 },
      { id: 'GBP', label: 'GBP (£)', factorToBase: 1.27 },
      { id: 'NGN', label: 'NGN (₦)', factorToBase: 1 / 1550 },
    ],
  },
};

export function convertUnit(category: UnitCategory, value: number, fromId: string, toId: string): number {
  const cat = UNIT_CATEGORIES[category];
  const from = cat.units.find((u) => u.id === fromId);
  const to = cat.units.find((u) => u.id === toId);
  if (!from || !to || !Number.isFinite(value)) return Number.NaN;

  if (category === 'temperature') {
    let c = value;
    if (from.isFahrenheit) c = (value - 32) * (5 / 9);
    else if (from.isKelvin) c = value - 273.15;

    let out = c;
    if (to.isFahrenheit) out = c * (9 / 5) + 32;
    else if (to.isKelvin) out = c + 273.15;
    return Number(out.toPrecision(10));
  }

  const base = value * from.factorToBase;
  return Number((base / to.factorToBase).toPrecision(10));
}
