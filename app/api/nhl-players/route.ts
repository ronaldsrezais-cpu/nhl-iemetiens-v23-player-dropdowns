import { NextResponse } from "next/server";

type PlayerOption = {
  value: string;
  label: string;
  fullName: string;
  team: string;
  goals: number;
  assists: number;
  points: number;
  injured: boolean;
  injuryNote?: string;
  source?: string;
};

type AnyObj = Record<string, any>;

const TEAM_ABBREVIATIONS: Record<string, string> = {
  "anaheim ducks": "ANA",
  "boston bruins": "BOS",
  "buffalo sabres": "BUF",
  "calgary flames": "CGY",
  "carolina hurricanes": "CAR",
  "chicago blackhawks": "CHI",
  "colorado avalanche": "COL",
  "columbus blue jackets": "CBJ",
  "dallas stars": "DAL",
  "detroit red wings": "DET",
  "edmonton oilers": "EDM",
  "florida panthers": "FLA",
  "los angeles kings": "LAK",
  "minnesota wild": "MIN",
  "montreal canadiens": "MTL",
  "nashville predators": "NSH",
  "new jersey devils": "NJD",
  "new york islanders": "NYI",
  "new york rangers": "NYR",
  "ottawa senators": "OTT",
  "philadelphia flyers": "PHI",
  "pittsburgh penguins": "PIT",
  "san jose sharks": "SJS",
  "seattle kraken": "SEA",
  "st. louis blues": "STL",
  "st louis blues": "STL",
  "tampa bay lightning": "TBL",
  "toronto maple leafs": "TOR",
  "utah mammoth": "UTA",
  "utah hockey club": "UTA",
  "vancouver canucks": "VAN",
  "vegas golden knights": "VGK",
  "washington capitals": "WSH",
  "winnipeg jets": "WPG"
};

const FALLBACK_PLAYERS: Record<string, string[]> = {
  BUF: ["T.Thompson", "A.Tuch", "R.Dahlin", "J.Peterka", "D.Cozens"],
  BOS: ["D.Pastrnak", "B.Marchand", "C.McAvoy", "P.Zacha", "C.Coyle"],
  CAR: ["S.Aho", "S.Jarvis", "A.Svechnikov", "S.Gostisbehere", "J.Staal"],
  COL: ["N.MacKinnon", "C.Makar", "A.Lehkonen", "M.Necas", "G.Landeskog"],
  DAL: ["M.Rantanen", "J.Robertson", "W.Johnston", "M.Heiskanen", "M.Duchene"],
  EDM: ["C.McDavid", "L.Draisaitl", "R.Nugent-Hopkins", "Z.Hyman", "E.Bouchard"],
  FLA: ["S.Reinhart", "M.Tkachuk", "A.Barkov", "C.Verhaeghe", "C.Bobrovsky"],
  LAK: ["A.Kopitar", "A.Kempe", "K.Fiala", "Q.Byfield", "D.Doughty"],
  MIN: ["K.Kaprizov", "M.Boldy", "J.Eriksson Ek", "M.Zuccarello", "B.Faber"],
  MTL: ["N.Suzuki", "C.Caufield", "J.Slafkovsky", "L.Hutson", "P.Laine"],
  OTT: ["B.Tkachuk", "T.Stutzle", "D.Batherson", "C.Giroux", "J.Sanderson"],
  PHI: ["M.Michkov", "T.Konecny", "O.Tippett", "S.Couturier", "R.Ristolainen"],
  PIT: ["S.Crosby", "E.Malkin", "K.Letang", "R.Rakell", "B.Rust"],
  TBL: ["N.Kucherov", "J.Guentzel", "B.Point", "B.Hagel", "V.Hedman"],
  UTA: ["C.Keller", "D.Guenther", "L.Cooley", "M.Sergachev", "N.Schmaltz"],
  VGK: ["J.Eichel", "M.Stone", "P.Dorofeyev", "M.Marner", "N.Hague"],
  TOR: ["A.Matthews", "M.Marner", "W.Nylander", "J.Tavares", "M.Rielly"],
  WPG: ["K.Connor", "M.Scheifele", "G.Vilardi", "N.Ehlers", "J.Morrissey"],
  ANA: ["T.Zegras", "L.Carlsson", "M.McTavish", "T.Terry", "C.Gauthier"]
};

function normalizeText(value: string) {
  return String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
}

function teamAbbrev(name: string) {
  const key = normalizeText(name).replace(/[^a-z0-9]/g, "");
  const matched = Object.entries(TEAM_ABBREVIATIONS).find(([full]) => normalizeText(full) === key);
  return matched?.[1] || String(name || "").trim().toUpperCase().slice(0, 3);
}

function textValue(value: any) {
  return typeof value === "object" ? value?.default || value?.cs || "" : value || "";
}

function shortName(first: string, last: string) {
  if (!first || !last) return "";
  return `${first.charAt(0)}.${last}`;
}

function playerNames(player: any) {
  const full = textValue(player?.name) || textValue(player?.playerName) || "";
  const first = textValue(player?.firstName) || String(full).split(" ")[0] || "";
  const last = textValue(player?.lastName) || String(full).split(" ").slice(-1)[0] || "";
  return { first: String(first), last: String(last), fullName: `${first} ${last}`.trim(), value: shortName(String(first), String(last)) };
}

async function fetchJson(url: string) {
  const response = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-store" });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

async function rosterPlayers(abbrev: string) {
  try {
    const data = await fetchJson(`https://api-web.nhle.com/v1/roster/${abbrev}/current`);
    const groups = [data?.forwards, data?.defensemen, data?.goalies].filter(Array.isArray).flat();
    return groups.map((player: any) => {
      const names = playerNames(player);
      return { id: String(player?.id || player?.playerId || names.value), ...names };
    }).filter((player: any) => player.value);
  } catch {
    return [];
  }
}

function collectStatRows(value: any, out: any[] = []) {
  if (!value) return out;
  if (Array.isArray(value)) {
    value.forEach((item) => collectStatRows(item, out));
    return out;
  }
  if (typeof value === "object") {
    const goals = Number(value?.goals ?? value?.G);
    const assists = Number(value?.assists ?? value?.A);
    const names = playerNames(value);
    const playerId = String(value?.playerId || value?.id || "");
    if (names.value && Number.isFinite(goals) && Number.isFinite(assists) && ("goals" in value || "assists" in value || "G" in value || "A" in value)) {
      out.push({ playerId, ...names, goals, assists, points: goals + assists });
    }
    Object.values(value).forEach((child) => collectStatRows(child, out));
  }
  return out;
}

async function statMap(abbrev: string) {
  const season = "20252026";
  const urls = [
    `https://api-web.nhle.com/v1/club-stats/${abbrev}/${season}/3`,
    `https://api-web.nhle.com/v1/club-stats/${abbrev}/now`
  ];
  for (const url of urls) {
    try {
      const data = await fetchJson(url);
      const rows = collectStatRows(data);
      if (rows.length) {
        const map = new Map<string, any>();
        rows.forEach((row) => {
          if (row.playerId) map.set(`id:${row.playerId}`, row);
          map.set(`name:${normalizeText(row.value)}`, row);
          map.set(`full:${normalizeText(row.fullName)}`, row);
        });
        return map;
      }
    } catch {
      // Try the next stats endpoint format.
    }
  }
  return new Map<string, any>();
}

async function injuryHtml() {
  const urls = [
    "https://www.dailyfaceoff.com/hockey-player-news/injuries",
    "https://www.dailyfaceoff.com/hockey-player-news/injuries/1"
  ];
  for (const url of urls) {
    try {
      const response = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, cache: "no-store" });
      if (response.ok) return (await response.text()).toLowerCase();
    } catch {
      // Keep going.
    }
  }
  return "";
}

function injuryFor(player: { last: string; fullName: string }, html: string) {
  if (!html || !player.last) return { injured: false };
  const last = player.last.toLowerCase();
  const index = html.indexOf(last);
  if (index < 0) return { injured: false };
  const snippet = html.slice(Math.max(0, index - 250), index + 500);
  const looksInjuryRelated = /injur|out|day-to-day|questionable|upper body|lower body|illness|week-to-week/.test(snippet);
  return looksInjuryRelated ? { injured: true, injuryNote: "injury list" } : { injured: false };
}

function fallbackPlayers(abbrev: string) {
  return (FALLBACK_PLAYERS[abbrev] || []).map((value) => {
    const [, last = value] = value.split(".");
    return { id: value, first: value.charAt(0), last, fullName: value, value };
  });
}

async function buildTeamPlayers(teamName: string, injurySource: string) {
  const abbrev = teamAbbrev(teamName);
  const roster = await rosterPlayers(abbrev);
  const stats = await statMap(abbrev);
  const basePlayers = roster.length ? roster : fallbackPlayers(abbrev);
  return basePlayers.map((player: any): PlayerOption => {
    const byId = stats.get(`id:${player.id}`);
    const byName = stats.get(`name:${normalizeText(player.value)}`) || stats.get(`full:${normalizeText(player.fullName)}`);
    const stat = byId || byName || {};
    const goals = Number(stat.goals || 0);
    const assists = Number(stat.assists || 0);
    const injury = injuryFor(player, injurySource);
    const points = goals + assists;
    return {
      value: player.value,
      fullName: player.fullName || player.value,
      team: teamName,
      goals,
      assists,
      points,
      injured: injury.injured,
      injuryNote: injury.injuryNote,
      source: roster.length ? "NHL roster" : "fallback",
      label: `${player.value} — ${points} pts (${goals}G + ${assists}A) · ${teamName}${injury.injured ? " · injured" : ""}`
    };
  });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const awayTeam = searchParams.get("awayTeam") || "";
  const homeTeam = searchParams.get("homeTeam") || "";
  if (!awayTeam || !homeTeam) {
    return NextResponse.json({ players: [], warning: "Missing awayTeam or homeTeam." }, { status: 200 });
  }

  try {
    const injuries = await injuryHtml();
    const [awayPlayers, homePlayers] = await Promise.all([
      buildTeamPlayers(awayTeam, injuries),
      buildTeamPlayers(homeTeam, injuries)
    ]);
    const players = [...awayPlayers, ...homePlayers]
      .filter((player, index, arr) => arr.findIndex((other) => normalizeText(other.value) === normalizeText(player.value) && normalizeText(other.team) === normalizeText(player.team)) === index)
      .sort((a, b) => (b.points - a.points) || (b.goals - a.goals) || a.team.localeCompare(b.team) || a.value.localeCompare(b.value));

    return NextResponse.json({ players, source: "NHL roster/stats with DailyFaceoff injury attempt" }, { status: 200 });
  } catch {
    return NextResponse.json({ players: [], warning: "Could not load player data." }, { status: 200 });
  }
}
