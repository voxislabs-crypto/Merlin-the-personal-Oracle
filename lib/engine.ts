// lib/engine.ts
import "server-only";
import {
  PlanetPosition,
  BirthChartData,
  ProgressedChart,
  ElectionalWindow,
  LunarPhase,
  Transit,
  AspectPattern,
  Midpoint,
  FixedStar,
  KarmicIndicator,
  HousePosition,
} from "@/types/astrology";
import { getCurrentTransits } from "./astrology/transits";
import { createPlacidusHouses } from "./astrology/calculate";
import {
  calculateDignities,
  detectPatterns,
  calculateMidpoints,
  getFixedStarAspects,
  getKarmicIndicators,
  getProgressed,
  getElectionalWindows,
  calculateLunarPhase,
} from "./astrology/advanced";
import { EphemerisUnavailableError, swissChartMetadata } from "@/lib/chart-provenance";
import { getSweph } from "@/lib/sweph-runtime";
import { getMajorNatalAspect } from "@/lib/astrology/chart-evidence-validation";

export const normalizeAngle = (deg: number): number =>
  ((deg % 360) + 360) % 360;

const getZodiacPosition = (lon: number) => {
  const signs = [
    "Aries",
    "Taurus",
    "Gemini",
    "Cancer",
    "Leo",
    "Virgo",
    "Libra",
    "Scorpio",
    "Sagittarius",
    "Capricorn",
    "Aquarius",
    "Pisces",
  ];
  const normalized = normalizeAngle(lon);
  const signIndex = Math.floor(normalized / 30);
  const degreeInSign = normalized % 30;
  const degree = Math.floor(degreeInSign);
  const minute = Math.floor((degreeInSign - degree) * 60);
  return {
    sign: signs[signIndex],
    degree,
    minute,
  };
};

function calculateChironPosition(jd: number): PlanetPosition | null {
  const sweph = getSweph();
  if (!sweph || typeof sweph.constants.SE_CHIRON !== 'number') return null;

  try {
    const flags = (sweph.constants.SEFLG_SWIEPH || 2) | (sweph.constants.SEFLG_SPEED || 256);
    const result = sweph.calc_ut(jd, sweph.constants.SE_CHIRON, flags);
    if (result.flag < 1 || !Number.isFinite(result.data?.[0])) return null;

    const longitude = normalizeAngle(result.data[0]);
    const speed = typeof result.data[3] === 'number' ? result.data[3] : 0;
    return {
      name: 'Chiron',
      longitude,
      latitude: result.data[1],
      distance: result.data[2],
      speed,
      retrograde: speed < 0,
      ...getZodiacPosition(longitude),
    };
  } catch (error) {
    console.warn('[engine] Chiron ephemeris unavailable; omitting Chiron from this chart.', error);
    return null;
  }
}

function appendSouthNode(positions: PlanetPosition[]): PlanetPosition[] {
  const northNode = positions.find((position) => position.name === 'North Node');
  if (!northNode || positions.some((position) => position.name === 'South Node')) return positions;

  const longitude = normalizeAngle(northNode.longitude + 180);
  return [
    ...positions,
    {
      ...northNode,
      name: 'South Node',
      longitude,
      latitude: -northNode.latitude,
      ...getZodiacPosition(longitude),
    },
  ];
}

interface Aspect {
  planet1: { name: string; longitude: number };
  planet2: { name: string; longitude: number };
  type: string;
  orb: number;
  exact: boolean;
}

const calculateHouses = (jd: number, lat: number, lon: number) => {
  const sweph = getSweph();
  if (!sweph) {
    console.warn("[engine.calculateHouses] sweph not available, using fallback");
    return {
      houses: [],
      ascendant: { longitude: 0, sign: "Aries", degree: 0, minute: 0 },
      mc: { longitude: 0, sign: "Aries", degree: 0, minute: 0 },
    };
  }
  const hsys = "P"; // Placidus
  if (typeof sweph.houses_ex !== 'function') {
    console.warn("[engine.calculateHouses] houses_ex unavailable, using fallback");
    return {
      houses: [],
      ascendant: { longitude: 0, sign: "Aries", degree: 0, minute: 0 },
      mc: { longitude: 0, sign: "Aries", degree: 0, minute: 0 },
    };
  }
  const houseResult = sweph.houses_ex(jd, 0, lat, lon, "P");

  const houses = (houseResult as any).data?.houses || (houseResult as any).house || [];
  const points = (houseResult as any).data?.points || (houseResult as any).points || [];

  const housePositions: HousePosition[] = [];
  for (let i = 0; i < 12; i++) {
    const pos = normalizeAngle(Number(houses[i]));
    const zodiac = getZodiacPosition(pos);
    housePositions.push({
      house: i + 1,
      position: pos,
      ...zodiac,
      longitude: pos,
    });
  }

  const ascendant = normalizeAngle(Number(points[0])); // First point is usually Ascendant
  const mc = normalizeAngle(Number(points[1])); // Second point is usually MC

  return {
    houses: housePositions,
    ascendant: { longitude: ascendant, ...getZodiacPosition(ascendant) },
    mc: { longitude: mc, ...getZodiacPosition(mc) },
  };
};

const assignHousesToPlanets = (
  planets: PlanetPosition[],
  houses: HousePosition[]
) => {
  return planets.map((planet) => {
    const normalized = normalizeAngle(planet.longitude);
    let houseNum = 1;
    for (let i = 0; i < 12; i++) {
      const current = houses[i]?.position ?? 0;
      let next = houses[(i + 1) % 12]?.position ?? 0;
      if (next < current) next += 360; // Handle wrap
      if (normalized >= current && normalized < next) {
        houseNum = houses[i]?.house ?? 1;
        break;
      }
    }
    return { ...planet, house: houseNum };
  });
};

const calculateAspects = (planets: PlanetPosition[]): Aspect[] => {
  const aspects: Aspect[] = [];

  for (let i = 0; i < planets.length; i++) {
    for (let j = i + 1; j < planets.length; j++) {
      const p1 = planets[i];
      const p2 = planets[j];
      const aspect = getMajorNatalAspect(p1.longitude, p2.longitude);
      if (aspect) {
        aspects.push({
          planet1: { name: p1.name, longitude: p1.longitude },
          planet2: { name: p2.name, longitude: p2.longitude },
          type: aspect.type,
          orb: aspect.orb,
          exact: aspect.orb < 1,
        });
      }
    }
  }
  return aspects;
};

export const calculateNatalPositions = (
  birthDate: string,
  birthTime: string = "12:00"
) => {
  const sweph = getSweph();
  if (!sweph) {
    console.warn("[engine.calculateNatalPositions] sweph not available, using fallback");
    return { jd: 0, positions: [] };
  }

  try {
    const [year, month, day] = birthDate.split("-").map(Number);
    const [hour, minute] = birthTime.split(":").map(Number);

    console.log("[engine.calculateNatalPositions] parsed date:", { year, month, day, hour, minute });

    const jdResult = sweph.utc_to_jd(
      year,
      month,
      day,
      hour,
      minute,
      0,
      sweph.constants.SE_GREG_CAL
    );
    console.log("[engine.calculateNatalPositions] jdResult:", { flag: jdResult.flag, OK: sweph.constants.OK });
    if (jdResult.flag !== sweph.constants.OK) {
      console.error("[engine] JD calculation failed with flag:", jdResult.flag, "error:", jdResult.error);
      throw new Error(`JD calculation failed (flag: ${jdResult.flag})`);
    }

    const jd = jdResult.data[0];
    console.log("[engine.calculateNatalPositions] JD computed:", jd);

  const planets = [
    { id: sweph.constants.SE_SUN, name: "Sun" },
    { id: sweph.constants.SE_MOON, name: "Moon" },
    { id: sweph.constants.SE_MERCURY, name: "Mercury" },
    { id: sweph.constants.SE_VENUS, name: "Venus" },
    { id: sweph.constants.SE_MARS, name: "Mars" },
    { id: sweph.constants.SE_JUPITER, name: "Jupiter" },
    { id: sweph.constants.SE_SATURN, name: "Saturn" },
    { id: sweph.constants.SE_URANUS, name: "Uranus" },
    { id: sweph.constants.SE_NEPTUNE, name: "Neptune" },
    { id: sweph.constants.SE_PLUTO, name: "Pluto" },
    { id: sweph.constants.SE_MEAN_NODE, name: "North Node" },
  ];

  const positions = planets.map((planet) => {
    try {
      const flags = (sweph.constants.SEFLG_SWIEPH || 2) | (sweph.constants.SEFLG_SPEED || 256);
      const result = sweph.calc_ut(jd, planet.id, flags);
      console.log(`[engine] calc_ut for ${planet.name}: flag=${result.flag}, longitude=${result.data?.[0]}`);
      if (result.flag < 1) {
        console.error(`[engine] calc_ut failed for ${planet.name}: flag=${result.flag}`);
        throw new Error(`Failed ${planet.name} (flag: ${result.flag})`);
      }

      const longitude = result.data[0];
      const latitude = result.data[1];
      const distance = result.data[2];
      const speed = typeof result.data[3] === 'number' ? result.data[3] : 0;
      const normalized = normalizeAngle(longitude);
      const zodiac = getZodiacPosition(normalized);

      return {
        name: planet.name,
        longitude: normalized,
        latitude,
        distance,
        speed,
        retrograde: speed < 0,
        ...zodiac,
      };
    } catch (planetError) {
      console.error(`[engine] Error calculating ${planet.name}:`, planetError);
      throw planetError;
    }
  });

  const chiron = calculateChironPosition(jd);
  return { jd, positions: appendSouthNode(chiron ? [...positions, chiron] : positions) };
  } catch (error) {
    console.error("[engine.calculateNatalPositions] Error:", error);
    throw error;
  }
};

const calculatePlanets = (jd: number): PlanetPosition[] => {
  const sweph = getSweph();
  if (!sweph) {
    console.warn("[engine.calculatePlanets] sweph not available, returning empty array");
    return [];
  }

  const planets = [
    { id: sweph.constants.SE_SUN, name: "Sun" },
    { id: sweph.constants.SE_MOON, name: "Moon" },
    { id: sweph.constants.SE_MERCURY, name: "Mercury" },
    { id: sweph.constants.SE_VENUS, name: "Venus" },
    { id: sweph.constants.SE_MARS, name: "Mars" },
    { id: sweph.constants.SE_JUPITER, name: "Jupiter" },
    { id: sweph.constants.SE_SATURN, name: "Saturn" },
    { id: sweph.constants.SE_URANUS, name: "Uranus" },
    { id: sweph.constants.SE_NEPTUNE, name: "Neptune" },
    { id: sweph.constants.SE_PLUTO, name: "Pluto" },
    { id: sweph.constants.SE_MEAN_NODE, name: "North Node" },
  ];

  return planets.map((planet) => {
    const flags = (sweph.constants.SEFLG_SWIEPH || 2) | (sweph.constants.SEFLG_SPEED || 256);
    const result = sweph.calc_ut(jd, planet.id, flags);
    if (result.flag < 1) throw new Error(`Failed ${planet.name}`);

    const longitude = result.data[0];
    const latitude = result.data[1];
    const distance = result.data[2];
    const speed = typeof result.data[3] === 'number' ? result.data[3] : 0;
    const normalized = normalizeAngle(longitude);
    const zodiac = getZodiacPosition(normalized);

    return {
      name: planet.name,
      longitude: normalized,
      latitude,
      distance,
      speed,
      retrograde: speed < 0,
      ...zodiac,
    };
  });
};

export const calculateTransits = (natalPositions: PlanetPosition[]) => {
  return getCurrentTransits(natalPositions);
};

export const calculateBirthChart = (
  birthDate: string,
  birthTime?: string,
  lat?: number,
  lon?: number,
  options?: {
    includePatterns?: boolean;
    includeMidpoints?: boolean;
    includeFixedStars?: boolean;
    includeKarmic?: boolean;
    includeProgressed?: boolean;
    includeElectional?: boolean;
    includeTransits?: boolean;
    progressedYears?: number;
  }
): BirthChartData => {
  const sweph = getSweph();
  
  if (!sweph) {
    console.warn("[engine.calculateBirthChart] sweph not available");
    throw new EphemerisUnavailableError();
  }

  console.log("[engine.calculateBirthChart] starting with:", { birthDate, birthTime, lat, lon });

  try {
    // Parse birth date and time
    const date = new Date(birthDate);
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() + 1;
    const day = date.getUTCDate();
    let hour = 0,
      minute = 0,
      second = 0;

    if (birthTime) {
      const [h, m, s] = birthTime.split(":").map(Number);
      hour = h || 0;
      minute = m || 0;
      second = s || 0;
    }

    console.log("[engine.calculateBirthChart] parsed:", { year, month, day, hour, minute, second });

    // Convert to Julian Day
    const jdResult = sweph.utc_to_jd(
      year,
      month,
      day,
      hour,
      minute,
      second,
      sweph.constants.SE_GREG_CAL
    );
    console.log("[engine.calculateBirthChart] jdResult:", { flag: jdResult.flag, data: jdResult.data?.[0] });
    const jd = jdResult.data[0];

    // Calculate natal positions
    const positions = calculateNatalPositions(
      date.toISOString().split("T")[0],
      birthTime
    );
    console.log("[engine.calculateBirthChart] calculateNatalPositions returned:", { jd: positions.jd, positionCount: positions.positions.length });
    let planetsWithDignities = calculateDignities(positions.positions);

  // Calculate houses if location provided
  let houses: HousePosition[] = [];
  let ascendant = { longitude: 0, sign: "Aries", degree: 0, minute: 0 };
  let mc = { longitude: 0, sign: "Aries", degree: 0, minute: 0 };
  let houseSystemData = null;

  if (lat !== undefined && lon !== undefined) {
    // Create Placidus house system for additional data
    houseSystemData = createPlacidusHouses(jd, lat, lon);

    if (typeof sweph.houses_ex === 'function') {
      const houseResult = sweph.houses_ex(jd, 0, lat, lon, "P" as any);
      const houseLongitudes = (houseResult as any).data?.houses || (houseResult as any).house || [];
      // data.points[0] = Ascendant, data.points[1] = MC
      const housePoints = (houseResult as any).data?.points || (houseResult as any).points || [];

      houses = houseLongitudes.map((cusp: any, i: number) => {
        const { sign, degree, minute } = getZodiacPosition(Number(cusp));
        return {
          house: i + 1,
          position: Number(cusp),
          sign,
          degree,
          minute,
          longitude: Number(cusp),
        };
      });

      // Add house positions to planets
      const planetsWithHouses = planetsWithDignities.map((planet) => {
        const house = houses.find((h) => {
          const nextHouse = houses[(houses.indexOf(h) + 1) % 12];
          return (
            planet.longitude >= (h.position ?? 0) &&
            planet.longitude < (nextHouse?.position ?? 360)
          );
        });
        return { ...planet, house: house?.house || 1 };
      });
      // Update reference to include house assignments
      planetsWithDignities = planetsWithHouses;

      // Derive Ascendant and MC from houses_ex points (avoids invalid calc_ut usage)
      const ascLong = normalizeAngle(Number(housePoints[0]) || 0);
      const mcLong = normalizeAngle(Number(housePoints[1]) || 0);

      ascendant = { longitude: ascLong, ...getZodiacPosition(ascLong) };
      mc = { longitude: mcLong, ...getZodiacPosition(mcLong) };
    }
  }

  // Calculate aspects
  const aspects = calculateAspects(planetsWithDignities);

  // Initialize advanced features
  let aspectPatterns: AspectPattern[] = [];
  let midpoints: Midpoint[] = [];
  let fixedStars: FixedStar[] = [];
  let karmic: KarmicIndicator[] = [];
  let progressed: ProgressedChart | undefined;
  let electional: ElectionalWindow[] = [];
  let moonPhase: LunarPhase | undefined;
  let transits: Transit[] = [];

  // Calculate advanced features based on options
  if (options?.includePatterns !== false) {
    aspectPatterns = detectPatterns(planetsWithDignities, aspects);
  }

  if (options?.includeMidpoints !== false) {
    midpoints = calculateMidpoints(planetsWithDignities);
  }

  if (options?.includeFixedStars !== false) {
    fixedStars = getFixedStarAspects(planetsWithDignities);
  }

  if (options?.includeKarmic !== false) {
    karmic = getKarmicIndicators(planetsWithDignities, aspects);
  }

  if (options?.includeProgressed !== false) {
    progressed = getProgressed(
      planetsWithDignities,
      options?.progressedYears || 42,
      birthDate
    );
  }

  if (options?.includeElectional !== false) {
    electional = getElectionalWindows();
  }

  // Always include moon phase
  moonPhase = calculateLunarPhase(jd);

  if (options?.includeTransits !== false) {
    const transitData = getCurrentTransits(planetsWithDignities);
    transits = transitData.map((t) => ({
      transitingPlanet: t.transitingPlanet,
      natalPlanet: t.natalPlanet,
      aspect: t.aspect,
      orb: t.orb,
      exact: t.exact,
      applying: t.orb < 1, // Simplified
      separating: t.orb > 2, // Simplified
      currentPosition: 0, // Would need actual transiting position
      natalPosition: 0, // Would need natal position
      starts: new Date().toISOString(), // Simplified
      peaks: new Date().toISOString(),
      ends: new Date().toISOString(),
      intensity: t.exact ? "strong" : t.orb < 2 ? "moderate" : "weak",
      theme: `${t.transitingPlanet} ${t.aspect} ${t.natalPlanet}`,
    }));
  }

  return {
    jd,
    planets: planetsWithDignities,  // BirthChartData uses 'planets' not 'positions'
    positions: planetsWithDignities,
    houses,
    ascendant,
    mc,
    aspects,
    aspectPatterns,
    midpoints,
    fixedStars,
    karmic,
    progressed: progressed || {
      date: new Date().toISOString(),
      positions: [],
      aspects: [],
      solarReturn: false,
      lunarReturn: false,
      progressedMoon: { phase: "Unknown", sign: "Unknown", house: 1 },
      progressedSun: { sign: "Unknown", house: 1 },
    },
    electional,
    moonPhase: moonPhase || {
      type: "New Moon",
      phase: "Unknown",
      illumination: 0,
      angle: 0,
      nextNewMoon: "",
      nextFullMoon: "",
    },
    transits,
    houseSystem: houseSystemData
      ? {
          cusps: houseSystemData.cusps,
          ascendant: houseSystemData.ascendant,
          mc: houseSystemData.mc,
          vertex: houseSystemData.vertex,
        }
      : undefined,
    birthData: {
      birthDate,
      birthTime,
      coordinates:
        lat !== undefined && lon !== undefined ? { lat, lon } : undefined,
    },
    metadata: swissChartMetadata(),
  };
  } catch (error) {
    console.error("[engine.calculateBirthChart] Fatal error:", error);
    console.error("[engine.calculateBirthChart] Stack:", error instanceof Error ? error.stack : "no stack");
    throw error;
  }
};
