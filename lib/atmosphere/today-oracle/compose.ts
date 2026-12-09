import { addCalendarDays } from '@/lib/datetime/local-calendar';
import { isSkyEventActiveOnDate } from '@/lib/atmosphere/global-pressure';
import { normalizePredictiveIntensity } from '@/lib/atmosphere/normalize';
import { sanitizeCopyText } from '@/lib/safety/copy-safety';
import type {
  AtmospherePredictiveEventInput,
  AtmosphereStormInput,
  LifeRiskDomain,
  LifeRiskPacket,
  AtmospherePacket,
} from '@/lib/atmosphere/types';
import type {
  AdaptedAtmosphereSources,
  AtmospherePersonalityLayer,
  AtmosphereTransitFact,
} from '@/lib/atmosphere/adapters';
import type {
  TodayMoveMemory,
  TodayOracleBrief,
  TodayOracleEvidence,
  TodayOracleEvidenceKind,
  TodayOracleIntervention,
  TodayOraclePolarity,
  TodayOracleThemeId,
} from '@/lib/atmosphere/today-oracle/types';

interface ThemeSpec {
  id: TodayOracleThemeId;
  label: string;
  supportMove: string;
  frictionMove: string;
}

const THEMES: Record<TodayOracleThemeId, ThemeSpec> = {
  'emotional-restraint': {
    id: 'emotional-restraint',
    label: 'Emotional restraint',
    supportMove: 'Ask for one concrete need and keep the conversation small.',
    frictionMove: 'Delay a character-level conclusion until the pressure settles.',
  },
  'emotional-heat': {
    id: 'emotional-heat',
    label: 'Emotional heat',
    supportMove: 'Name one feeling clearly before responding.',
    frictionMove: 'Wait before sending a heated reply; keep it to one point.',
  },
  'communication-friction': {
    id: 'communication-friction',
    label: 'Communication friction',
    supportMove: 'Ask one clarifying question before replying.',
    frictionMove: 'Send the shorter, fact-only version of the reply.',
  },
  'communication-opening': {
    id: 'communication-opening',
    label: 'Communication opening',
    supportMove: 'Send one useful, low-stakes message.',
    frictionMove: 'Keep the message specific and avoid broad conclusions.',
  },
  'identity-pressure': {
    id: 'identity-pressure',
    label: 'Identity pressure',
    supportMove: 'State one clear preference without overexplaining it.',
    frictionMove: 'Delay an identity-level decision; make only a reversible choice.',
  },
  'relationship-value': {
    id: 'relationship-value',
    label: 'Values and bonds',
    supportMove: 'Name one preference without turning it into a larger commitment.',
    frictionMove: 'Keep a relationship or money decision small and reversible.',
  },
  'action-block': {
    id: 'action-block',
    label: 'Blocked drive',
    supportMove: 'Use the available energy to finish one task already open.',
    frictionMove: 'Work one small piece of the blocker; do not force a breakthrough.',
  },
  'action-surge': {
    id: 'action-surge',
    label: 'Drive is up',
    supportMove: 'Spend one focused block finishing something already underway.',
    frictionMove: 'Finish one open task before starting another.',
  },
  'structure-duty': {
    id: 'structure-duty',
    label: 'Duty and structure',
    supportMove: 'Put one real deadline on the calendar.',
    frictionMove: 'Meet one concrete obligation; do not turn it into a verdict on yourself.',
  },
  'expansion-opening': {
    id: 'expansion-opening',
    label: 'Expansion and limits',
    supportMove: 'Take one bounded opportunity and defer the larger commitment.',
    frictionMove: 'Write down one cost before agreeing to more.',
  },
  'sudden-shift': {
    id: 'sudden-shift',
    label: 'Sudden shift',
    supportMove: 'Test one small change before committing to a full reset.',
    frictionMove: 'Treat the urge to change course as a signal to test, not a verdict.',
  },
  'fog-clarity': {
    id: 'fog-clarity',
    label: 'Clarity is thin',
    supportMove: 'Verify one key detail before acting on the story.',
    frictionMove: 'Verify one key fact before signing, promising, or spending.',
  },
  'power-dynamics': {
    id: 'power-dynamics',
    label: 'Power dynamics',
    supportMove: 'Name the boundary plainly and leave the extra leverage out.',
    frictionMove: 'Say the specific point once; avoid turning it into a full purge.',
  },
  'home-mood': {
    id: 'home-mood',
    label: 'Home and mood',
    supportMove: 'Tend one home-base need before taking on another.',
    frictionMove: 'Check the body and reduce one avoidable demand.',
  },
  'general-signal': {
    id: 'general-signal',
    label: 'General signal',
    supportMove: 'Use one reversible step that is directly supported by the evidence.',
    frictionMove: 'Keep the response small until the signal is clearer.',
  },
  neutral: {
    id: 'neutral',
    label: 'Unscored',
    supportMove: 'No action is justified without a current evidence signal.',
    frictionMove: 'No action is justified without a current evidence signal.',
  },
};

const DOMAIN_LABELS: Record<LifeRiskDomain, string> = {
  love: 'relationships',
  career: 'work',
  money: 'money',
  family: 'home',
  health: 'body and energy',
  self: 'identity and pace',
};

const PLANET_DOMAINS: Record<string, LifeRiskDomain[]> = {
  moon: ['family', 'self'],
  sun: ['self'],
  mercury: ['career', 'self'],
  venus: ['love', 'money'],
  mars: ['career', 'health'],
  jupiter: ['career', 'money'],
  saturn: ['career', 'health'],
  uranus: ['self', 'family'],
  neptune: ['love', 'health'],
  pluto: ['self', 'love'],
};

const HARD_ASPECTS = new Set(['square', 'opposition', 'quincunx', 'inconjunct']);
const SOFT_ASPECTS = new Set(['trine', 'sextile']);

interface ThemeScore {
  id: TodayOracleThemeId;
  score: number;
  facts: TodayOracleEvidence[];
}

function normalizeAspect(aspect: string): string {
  const value = aspect.trim().toLowerCase();
  if (value === 'oppose' || value === 'opposed') return 'opposition';
  if (value === 'conjunct') return 'conjunction';
  if (value === 'inconjunct') return 'quincunx';
  return value;
}

function factKey(transiting: string, aspect: string, natal: string): string {
  return `${transiting.trim().toLowerCase()} ${normalizeAspect(aspect)} ${natal.trim().toLowerCase()}`;
}

function parseTransitLabel(label: string): { transiting: string; aspect: string; natal: string } | null {
  const match = label.trim().match(
    /^(.+?)\s+(conjunction|conjunct|opposition|oppose[sd]?|square|trine|sextile|quincunx|inconjunct)\s+(.+)$/i,
  );
  if (!match) return null;
  return { transiting: match[1], aspect: normalizeAspect(match[2]), natal: match[3] };
}

function titlePlanet(value: string): string {
  return value
    .trim()
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function displayAspect(aspect: string): string {
  const verbs: Record<string, string> = {
    square: 'square',
    opposition: 'opposition',
    conjunction: 'conjunction',
    trine: 'trine',
    sextile: 'sextile',
    quincunx: 'quincunx',
  };
  return verbs[normalizeAspect(aspect)] || aspect.toLowerCase();
}

function aspectBand(aspect: string): 'hard' | 'soft' | 'merge' {
  const normalized = normalizeAspect(aspect);
  if (HARD_ASPECTS.has(normalized)) return 'hard';
  if (SOFT_ASPECTS.has(normalized)) return 'soft';
  return 'merge';
}

function themeFor(transiting: string, natal: string, aspect: string): TodayOracleThemeId {
  const t = transiting.toLowerCase();
  const n = natal.toLowerCase();
  const involves = (planet: string) => t === planet || n === planet;
  const pair = (a: string, b: string) =>
    (t === a && n === b) || (t === b && n === a);
  const soft = aspectBand(aspect) === 'soft';

  if (pair('moon', 'saturn')) return 'emotional-restraint';
  if (pair('moon', 'mars') || pair('moon', 'pluto')) return 'emotional-heat';
  if (pair('mars', 'saturn')) return 'action-block';
  if (involves('neptune')) return 'fog-clarity';
  if (involves('pluto')) return 'power-dynamics';
  if (involves('uranus')) return 'sudden-shift';
  if (involves('mercury')) return soft ? 'communication-opening' : 'communication-friction';
  if (involves('venus')) return 'relationship-value';
  if (involves('jupiter')) return 'expansion-opening';
  if (involves('saturn')) return 'structure-duty';
  if (involves('mars')) return soft ? 'action-surge' : 'action-block';
  if (involves('sun')) return 'identity-pressure';
  if (involves('moon')) return aspectBand(aspect) === 'hard' ? 'emotional-heat' : 'home-mood';
  return 'general-signal';
}

function matchingEvent(
  transit: Pick<AtmosphereTransitFact, 'transitingPlanet' | 'aspect' | 'natalPlanet'>,
  events: AtmospherePredictiveEventInput[],
  date: string,
): AtmospherePredictiveEventInput | undefined {
  const key = factKey(transit.transitingPlanet, transit.aspect, transit.natalPlanet);
  return events.find(
    (event) =>
      event.transit &&
      factKey(
        event.transit.transitingPlanet || '',
        event.transit.aspect || '',
        event.transit.natalPlanet || '',
      ) === key &&
      isSkyEventActiveOnDate(event, date),
  );
}

function matchingRiskWindow(
  label: string,
  risk: LifeRiskPacket,
): LifeRiskPacket['frictionWindows'][number] | undefined {
  const parsed = parseTransitLabel(label);
  if (!parsed) return undefined;
  const key = factKey(parsed.transiting, parsed.aspect, parsed.natal);
  return [...risk.frictionWindows, ...risk.supportWindows].find((window) => {
    const windowParsed = parseTransitLabel(window.label);
    return (
      windowParsed &&
      factKey(windowParsed.transiting, windowParsed.aspect, windowParsed.natal) === key
    );
  });
}

function matchingDriver(
  label: string,
  risk: LifeRiskPacket,
): LifeRiskPacket['topDrivers'][number] | undefined {
  const parsed = parseTransitLabel(label);
  if (!parsed) return undefined;
  const key = factKey(parsed.transiting, parsed.aspect, parsed.natal);
  return risk.topDrivers.find((driver) => {
    const driverParsed = parseTransitLabel(driver.label);
    return (
      driverParsed &&
      factKey(driverParsed.transiting, driverParsed.aspect, driverParsed.natal) === key
    );
  });
}

function domainsFromEvent(event?: AtmospherePredictiveEventInput): LifeRiskDomain[] {
  const domains = (event?.domains || [])
    .map((domain) => domain.name)
    .filter((name): name is LifeRiskDomain =>
      name === 'love' ||
      name === 'career' ||
      name === 'money' ||
      name === 'family' ||
      name === 'health' ||
      name === 'self',
    );
  return Array.from(new Set(domains));
}

function evidenceKind(
  aspect: string,
  event?: AtmospherePredictiveEventInput,
  driver?: LifeRiskPacket['topDrivers'][number],
  window?: LifeRiskPacket['frictionWindows'][number],
): TodayOracleEvidenceKind {
  let hasSupport = false;
  let hasFriction = false;
  for (const domain of event?.domains || []) {
    if (typeof domain.valence !== 'number') continue;
    if (domain.valence > 0) hasSupport = true;
    if (domain.valence < 0) hasFriction = true;
  }
  if (hasSupport && hasFriction) return 'mixed';
  if (driver?.kind === 'mixed' || window?.kind === 'mixed') return 'mixed';
  if (window?.kind === 'support' || driver?.kind === 'support') return 'support';
  if (window?.kind === 'friction' || driver?.kind === 'friction') return 'friction';
  if (hasSupport) return 'support';
  if (hasFriction) return 'friction';
  if (SOFT_ASPECTS.has(normalizeAspect(aspect))) return 'support';
  if (HARD_ASPECTS.has(normalizeAspect(aspect))) return 'friction';
  return 'mixed';
}

function scoreEvidence(
  transit: AtmosphereTransitFact,
  event?: AtmospherePredictiveEventInput,
  driver?: LifeRiskPacket['topDrivers'][number],
  window?: LifeRiskPacket['frictionWindows'][number],
): number {
  const predictive = normalizePredictiveIntensity(event?.scores?.intensity);
  if (predictive !== null) return predictive;
  const riskScore =
    window?.kind === 'support'
      ? window.ease
      : window?.friction ?? driver?.friction;
  if (typeof riskScore === 'number' && Number.isFinite(riskScore) && riskScore > 0) {
    return Math.max(0, Math.min(100, Math.round(riskScore)));
  }
  if (!Number.isFinite(transit.orb)) return 24;
  return Math.max(24, Math.min(96, Math.round(100 - Math.max(0, transit.orb) * 8)));
}

function makeEvidence(
  transit: AtmosphereTransitFact,
  packet: AtmospherePacket,
  event?: AtmospherePredictiveEventInput,
): TodayOracleEvidence {
  const display = `${titlePlanet(transit.transitingPlanet)} ${displayAspect(transit.aspect)} ${titlePlanet(transit.natalPlanet)}`;
  const driver = matchingDriver(display, packet.risk);
  const window = matchingRiskWindow(display, packet.risk);
  const domains = Array.from(
    new Set([
      ...domainsFromEvent(event),
      ...(driver?.domains || []),
      ...(window?.domains || []),
    ]),
  );
  const fallbackDomains = Array.from(
    new Set([
      ...(PLANET_DOMAINS[transit.transitingPlanet.toLowerCase()] || []),
      ...(PLANET_DOMAINS[transit.natalPlanet.toLowerCase()] || []),
    ]),
  );

  return {
    key: factKey(transit.transitingPlanet, transit.aspect, transit.natalPlanet),
    display,
    transiting: transit.transitingPlanet.toLowerCase(),
    aspect: normalizeAspect(transit.aspect),
    natal: transit.natalPlanet.toLowerCase(),
    orbDeg: Number.isFinite(transit.orb) ? Math.max(0, transit.orb) : null,
    score: scoreEvidence(transit, event, driver, window),
    kind: evidenceKind(transit.aspect, event, driver, window),
    phase: event?.timing?.phase || driver?.phase,
    daysToPeak: event?.timing?.daysToPeak,
    domains: domains.length ? domains : fallbackDomains,
  };
}

function makeCurrentStormEvidence(
  storm: AtmosphereStormInput,
  packet: AtmospherePacket,
): TodayOracleEvidence | null {
  if (
    storm.date !== packet.date ||
    !storm.transitingPlanet ||
    !storm.aspect ||
    !storm.natalPlanet
  ) {
    return null;
  }

  const display = `${titlePlanet(storm.transitingPlanet)} ${displayAspect(storm.aspect)} ${titlePlanet(storm.natalPlanet)}`;
  const key = factKey(storm.transitingPlanet, storm.aspect, storm.natalPlanet);
  const window = packet.risk.frictionWindows.find((candidate) => {
    const candidateKey = parseTransitLabel(candidate.label);
    return (
      candidate.source === 'storm' &&
      candidate.startsAt?.slice(0, 10) === packet.date &&
      (candidate.label === storm.title ||
        (candidateKey &&
          factKey(candidateKey.transiting, candidateKey.aspect, candidateKey.natal) === key))
    );
  });
  if (!window) return null;

  const fallbackDomains = Array.from(
    new Set([
      ...(PLANET_DOMAINS[storm.transitingPlanet.toLowerCase()] || []),
      ...(PLANET_DOMAINS[storm.natalPlanet.toLowerCase()] || []),
    ]),
  );
  return {
    key,
    display,
    transiting: storm.transitingPlanet.toLowerCase(),
    aspect: normalizeAspect(storm.aspect),
    natal: storm.natalPlanet.toLowerCase(),
    orbDeg: null,
    score: Math.max(0, Math.min(100, Math.round(window.friction))),
    kind: 'friction',
    phase: window.phase,
    daysToPeak: window.daysToPeak,
    domains: window.domains.length ? window.domains : fallbackDomains,
  };
}

function evidenceFor(
  packet: AtmospherePacket,
  sources: AdaptedAtmosphereSources,
): TodayOracleEvidence[] {
  const events = sources.input.predictive?.events || [];
  const facts = new Map<string, TodayOracleEvidence>();
  const currentTransits = sources.context.currentTransits;

  currentTransits.forEach((transit) => {
    if (
      !transit.transitingPlanet ||
      !transit.natalPlanet ||
      !transit.aspect ||
      !Number.isFinite(transit.orb) ||
      transit.orb < 0
    ) return;
    const event = matchingEvent(transit, events, packet.date);
    const evidence = makeEvidence(transit, packet, event);
    facts.set(evidence.key, evidence);
  });

  events.forEach((event) => {
    const transit = event.transit;
    if (!transit?.transitingPlanet || !transit.natalPlanet || !transit.aspect) return;
    if (!isSkyEventActiveOnDate(event, packet.date)) return;
    const key = factKey(transit.transitingPlanet, transit.aspect, transit.natalPlanet);
    if (facts.has(key)) return;
    facts.set(
      key,
      makeEvidence(
        {
          transitingPlanet: transit.transitingPlanet,
          transitingSign: '',
          natalPlanet: transit.natalPlanet,
          aspect: transit.aspect,
          orb: Number.POSITIVE_INFINITY,
          exact: false,
        },
        packet,
        event,
      ),
    );
  });

  (sources.input.storms?.storms || []).forEach((storm) => {
    const evidence = makeCurrentStormEvidence(storm, packet);
    if (evidence && !facts.has(evidence.key)) facts.set(evidence.key, evidence);
  });

  return Array.from(facts.values()).sort((left, right) => right.score - left.score);
}

function themeWeight(kind: TodayOracleEvidenceKind, polarity: TodayOraclePolarity): number {
  if (polarity === 'supportive') {
    return kind === 'support' ? 1 : kind === 'mixed' ? 0.5 : 0.15;
  }
  if (polarity === 'challenging') {
    return kind === 'friction' ? 1 : kind === 'mixed' ? 0.5 : 0.15;
  }
  return 1;
}

function rankThemes(
  facts: TodayOracleEvidence[],
  polarity: TodayOraclePolarity,
): ThemeScore[] {
  const grouped = new Map<TodayOracleThemeId, TodayOracleEvidence[]>();
  facts.forEach((fact) => {
    const id = themeFor(fact.transiting, fact.natal, fact.aspect);
    const current = grouped.get(id) || [];
    current.push(fact);
    grouped.set(id, current);
  });

  return Array.from(grouped.entries())
    .map(([id, themeFacts]) => ({
      id,
      score: themeFacts.reduce((sum, fact) => sum + fact.score * themeWeight(fact.kind, polarity), 0),
      facts: [...themeFacts].sort(
        (left, right) =>
          right.score * themeWeight(right.kind, polarity) -
          left.score * themeWeight(left.kind, polarity),
      ),
    }))
    .filter((theme) => theme.score > 0)
    .sort((left, right) => right.score - left.score);
}

function resolveTheme(
  themes: ThemeScore[],
  facts: TodayOracleEvidence[],
  memory: TodayMoveMemory | null | undefined,
  date: string,
): { theme: ThemeScore; carriedOver: boolean } | null {
  if (!themes.length) return null;
  const winner = themes[0];
  if (!memory || ![date, addCalendarDays(date, -1)].includes(memory.date)) {
    return { theme: winner, carriedOver: false };
  }
  if (!facts.some((fact) => fact.key === memory.factKey)) {
    return { theme: winner, carriedOver: false };
  }
  const previous = themes.find((theme) => theme.id === memory.themeId);
  if (!previous || previous.score < winner.score * 0.72) {
    return { theme: winner, carriedOver: false };
  }
  return {
    theme: previous,
    carriedOver: memory.date !== date,
  };
}

function resolvePolarity(facts: TodayOracleEvidence[]): TodayOraclePolarity {
  if (!facts.length) return 'neutral';
  let support = 0;
  let friction = 0;
  facts.filter((fact) => fact.score >= 45).forEach((fact) => {
    if (fact.kind === 'support') support += fact.score;
    else if (fact.kind === 'friction') friction += fact.score;
    else {
      support += fact.score / 2;
      friction += fact.score / 2;
    }
  });
  if (support > 0 && friction > 0 && Math.min(support, friction) >= Math.max(support, friction) * 0.45) {
    return 'mixed';
  }
  if (support > friction && support >= 45) return 'supportive';
  if (friction > support && friction >= 45) return 'challenging';
  return 'neutral';
}

function domainLabel(domain: LifeRiskDomain): string {
  return DOMAIN_LABELS[domain];
}

function joinDomains(domains: LifeRiskDomain[]): string {
  const labels = domains.slice(0, 3).map(domainLabel);
  if (!labels.length) return 'the affected area';
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
  return `${labels[0]}, ${labels[1]}, and ${labels[2]}`;
}

function resolveDomains(
  theme: ThemeScore | null,
  polarity: TodayOraclePolarity,
  packet: AtmospherePacket,
): LifeRiskDomain[] {
  const rows = packet.risk.domains;
  const ranked = [...rows]
    .filter((row) =>
      polarity === 'supportive'
        ? row.support >= 40
        : polarity === 'challenging'
          ? row.friction >= 40
          : Math.max(row.support, row.friction) >= 40,
    )
    .sort((left, right) => {
      const leftScore = polarity === 'supportive' ? left.support : left.friction;
      const rightScore = polarity === 'supportive' ? right.support : right.friction;
      return rightScore - leftScore;
    })
    .map((row) => row.name);
  const fromTheme = theme?.facts.flatMap((fact) => fact.domains) || [];
  return Array.from(new Set([...ranked, ...fromTheme])).slice(0, 3);
}

function hasValidMbti(type?: string | null): boolean {
  return typeof type === 'string' && /^[IE][NS][TF][JP]$/i.test(type);
}

function coreLens(core?: AtmospherePersonalityLayer | null): string {
  if (!core || !hasValidMbti(core.mbtiType)) return '';
  const type = core.mbtiType.toUpperCase();
  if (type[2] === 'T') return 'Your Core is likely to look for the rule or criterion first.';
  if (type[1] === 'N') return 'Your Core is likely to look for the larger meaning first.';
  return 'Your Core is likely to register the immediate human impact first.';
}

function maskLens(mask?: AtmospherePersonalityLayer | null): string {
  if (!mask || !hasValidMbti(mask.mbtiType)) return '';
  const type = mask.mbtiType.toUpperCase();
  if (type[3] === 'J') return 'Your Mask may reach for a clean conclusion quickly.';
  if (type[2] === 'T') return 'Your Mask may try to solve the signal before naming its impact.';
  return 'Your Mask may keep the response open until the feeling settles.';
}

function personalizeWhy(
  core?: AtmospherePersonalityLayer | null,
  mask?: AtmospherePersonalityLayer | null,
): string {
  const coreLine = coreLens(core);
  const maskLine = maskLens(mask);
  if (coreLine && maskLine && core?.mbtiType !== mask?.mbtiType) {
    return `${coreLine} ${maskLine} Keep those as response lenses; they do not change the transit or risk score.`;
  }
  return coreLine || maskLine;
}

function resolveIntervention(
  facts: TodayOracleEvidence[],
  polarity: TodayOraclePolarity,
  lead: TodayOracleEvidence | null,
): TodayOracleIntervention {
  if (!lead || polarity === 'neutral' || lead.score < 48) return 'none';
  if (lead.phase === 'releasing' && lead.score < 62) return 'none';
  if (lead.orbDeg !== null && lead.orbDeg >= 6 && lead.score < 58) return 'none';
  const strongest = Math.max(...facts.map((fact) => fact.score));
  if (strongest < 60) return 'none';
  return strongest >= 78 ? 'active' : 'small';
}

function shapeAction(sentence: string, core?: AtmospherePersonalityLayer | null, mask?: AtmospherePersonalityLayer | null): string {
  const type = (hasValidMbti(mask?.mbtiType) ? mask?.mbtiType : core?.mbtiType)?.toUpperCase();
  if (!type) return sentence;
  if (type[2] === 'T' && type[3] === 'J') return `Priority: ${sentence}`;
  if (type[3] === 'J') return `First: ${sentence}`;
  if (type[2] === 'T') return `So far, ${sentence}`;
  return `Keep it gentle: ${sentence}`;
}

function whatSlot(
  facts: TodayOracleEvidence[],
  lead: TodayOracleEvidence | null,
  polarity: TodayOraclePolarity,
  domains: LifeRiskDomain[],
  carriedOver: boolean,
): string {
  if (!lead) {
    return 'No current transit evidence is available for today; that is unscored, not proof of clear conditions.';
  }
  const affected = joinDomains(domains.length ? domains : lead.domains);
  const carry = carriedOver ? 'The same transit window remains active from yesterday. ' : '';
  if (polarity === 'supportive') {
    return `${carry}${lead.display} is active, with supportive signals around ${affected}. This is an opening, not a promise.`;
  }
  if (polarity === 'mixed') {
    const other = facts.find((fact) => fact.kind !== lead.kind && fact.key !== lead.key);
    const alongside = other ? ` ${other.display} is also active.` : '';
    return `${carry}${lead.display} is active alongside mixed support and friction across ${affected}.${alongside}`;
  }
  if (polarity === 'challenging') {
    return `${carry}${lead.display} is active, with friction signals around ${affected}. This is pressure, not a prediction of an event.`;
  }
  return `${carry}${lead.display} is present, but the available scores do not establish a clear opening or friction pattern.`;
}

function whySlot(
  lead: TodayOracleEvidence | null,
  domains: LifeRiskDomain[],
  context: AdaptedAtmosphereSources['context'],
): string {
  if (!lead) {
    return 'No current hit to a natal placement is established from the available facts. Core and Mask cannot supply missing sky evidence.';
  }
  const placement = context.chart?.positions.find(
    (planet) => planet.name.toLowerCase() === lead.natal,
  );
  const natal = `${titlePlanet(lead.natal)}${placement?.sign ? ` in ${placement.sign}` : ''}`;
  if (!domains.length && !lead.domains.length) {
    return `This transit targets your natal ${natal}; the available packet does not identify a specific life domain.`;
  }
  const domainText = joinDomains(domains.length ? domains : lead.domains);
  const layers = personalizeWhy(context.core, context.mask);
  return [
    `This transit targets your natal ${natal}; the scored impacts cluster in ${domainText}.`,
    layers,
  ].filter(Boolean).join(' ');
}

function rideSlot(polarity: TodayOraclePolarity, intervention: TodayOracleIntervention): string {
  if (polarity === 'neutral') {
    return 'Do not treat missing or weak evidence as a green light or a warning; keep your usual judgment in charge.';
  }
  if (intervention === 'none') {
    return 'The signal is too weak for a new assignment. Keep the response proportionate and avoid escalating it.';
  }
  if (polarity === 'supportive') {
    return 'Use the opening without turning it into a promise or a larger project.';
  }
  if (polarity === 'mixed') {
    return 'Let the opening and friction coexist; choose only a reversible response supported by the evidence.';
  }
  return 'Slow the irreversible response. Pressure describes timing, not a guaranteed outcome.';
}

function moveSlot(
  theme: ThemeSpec,
  polarity: TodayOraclePolarity,
  intervention: TodayOracleIntervention,
  carriedOver: boolean,
  memory?: TodayMoveMemory | null,
  core?: AtmospherePersonalityLayer | null,
  mask?: AtmospherePersonalityLayer | null,
): string {
  if (polarity === 'neutral' || intervention === 'none') {
    return "No intervention is justified by today's evidence; continue your existing plan.";
  }
  if (carriedOver) {
    return memory?.move
      ? `Continue the same step: ${memory.move}`
      : 'Keep the same small step while this transit window remains active; do not escalate it.';
  }
  if (polarity === 'mixed') {
    return shapeAction('Take the reversible part of the opening; defer a permanent commitment.', core, mask);
  }
  return shapeAction(
    polarity === 'supportive' ? theme.supportMove : theme.frictionMove,
    core,
    mask,
  );
}

function confidenceScore(facts: TodayOracleEvidence[], packet: AtmospherePacket): number {
  if (!facts.length) return 20;
  const average = facts.reduce((sum, fact) => sum + fact.score, 0) / facts.length;
  const riskConfidence = Number.isFinite(packet.risk.confidence) ? packet.risk.confidence : 0;
  return Math.max(20, Math.min(95, Math.round(average * 0.55 + riskConfidence * 0.45)));
}

export function composeTodayOracle(options: {
  packet: AtmospherePacket;
  sources: AdaptedAtmosphereSources;
  memory?: TodayMoveMemory | null;
}): TodayOracleBrief {
  const { packet, sources } = options;
  const evidence = evidenceFor(packet, sources);
  const polarity = resolvePolarity(evidence);
  const themes = rankThemes(evidence, polarity);
  const selection = resolveTheme(themes, evidence, options.memory, packet.date);
  const theme = selection?.theme || null;
  const carriedOver = selection?.carriedOver || false;
  const themeId = theme?.id || 'neutral';
  const spec = THEMES[themeId];
  const domains = resolveDomains(theme, polarity, packet);
  const lead = theme?.facts[0] || evidence[0] || null;
  const intervention = resolveIntervention(theme?.facts || [], polarity, lead);

  return {
    date: packet.date,
    whatHappening: sanitizeCopyText(whatSlot(evidence, lead, polarity, domains, carriedOver)),
    whyItMatters: sanitizeCopyText(whySlot(lead, domains, sources.context)),
    howToRide: sanitizeCopyText(rideSlot(polarity, intervention)),
    move: sanitizeCopyText(moveSlot(
      spec,
      polarity,
      intervention,
      carriedOver,
      selection?.carriedOver ? options.memory : null,
      sources.context.core,
      sources.context.mask,
    )),
    themeId,
    themeLabel: spec.label,
    leadFactKey: lead?.key || null,
    polarity,
    domains,
    evidence,
    confidence: confidenceScore(evidence, packet),
    intervention,
    carriedOver,
  };
}
