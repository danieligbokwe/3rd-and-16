import assert from "node:assert/strict";
import { test } from "node:test";
import { pack, readList, search, unpack, type SearchFile, type SearchPlayer } from "./search.ts";

function team(code: string, name: string, nickname: string, also: string[] = []) {
  const slug = name.toLowerCase().replaceAll(" ", "-");
  return { team: code, slug, name, nickname, colors: [], division: "NFC West", also };
}

function player(name: string, id: number, code: string, more: Partial<SearchPlayer> = {}) {
  const slug = `${name.toLowerCase().replace(/['.]/g, "").replaceAll(" ", "-")}-${id}`;
  return pack({ slug, name, position: "WR", team: code, number: 1, ...more });
}

const file: SearchFile = {
  throughWeek: 15,
  positions: {},
  teams: [
    team("CIN", "Cincinnati Bengals", "Bengals"),
    team("DAL", "Dallas Cowboys", "Cowboys"),
    team("DET", "Detroit Lions", "Lions"),
    team("KC", "Kansas City Chiefs", "Chiefs"),
    team("NYG", "New York Giants", "Giants", ["NY"]),
    team("NYJ", "New York Jets", "Jets", ["NY"]),
    team("PIT", "Pittsburgh Steelers", "Steelers"),
    team("SEA", "Seattle Seahawks", "Seahawks"),
    team("SF", "San Francisco 49ers", "49ers", ["Niners"]),
  ],
  // Best known first
  players: [
    player("Patrick Mahomes", 33873, "KC"),
    player("Ja'Marr Chase", 36900, "CIN"),
    player("Chase Brown", 38597, "CIN"),
    player("Jahmyr Gibbs", 39139, "DET", { nickname: "Sonic" }),
    player("Amon-Ra St. Brown", 36963, "DET"),
    player("T.J. Watt", 33886, "PIT"),
    player("Brock Purdy", 37834, "SF"),
    player("Jaxon Smith-Njigba", 38543, "SEA", { nickname: "JSN" }),
    player("Jordan Watkins", 40000, "SF"),
    player("Dallas Turner", 39855, "DET"),
    player("Chris Fowler", 40001, "KC"),
    player("Kenny Clark", 40002, "KC"),
  ],
  best: [],
};
const list = readList(file);
const names = (query: string) =>
  search(list, query).results.map(({ player, team }) => player?.name ?? team.name);

test("the start of a last name comes first, then of a first name, then the rest", () => {
  assert.deepEqual(names("chase"), ["Ja'Marr Chase", "Chase Brown"]);
  assert.deepEqual(names("brown"), ["Chase Brown", "Amon-Ra St. Brown"]);
  assert.deepEqual(names("homes"), ["Patrick Mahomes"]);
});

test("the better known of two equal matches comes first", () => {
  assert.deepEqual(names("wat"), ["T.J. Watt", "Jordan Watkins"]);
});

test("capitals, accents, dots, apostrophes and hyphens do not matter", () => {
  for (const query of ["jamarr", "JA'MARR", "ja’marr c", "jámarr"]) {
    assert.deepEqual(names(query), ["Ja'Marr Chase"], query);
  }
  for (const query of ["tj watt", "t.j. watt", "tjwatt", "watt tj"]) {
    assert.deepEqual(names(query), ["T.J. Watt"], query);
  }
  for (const query of ["st brown", "St. Brown", "amon ra", "amonra", "amon brown"]) {
    assert.deepEqual(names(query), ["Amon-Ra St. Brown"], query);
  }
});

test("one typo is forgiven, and only when nothing fits as it was typed", () => {
  for (const query of ["mahommes", "mahoms", "mahones", "mahoems", "patrick mahommes"]) {
    const { results, isClose } = search(list, query);
    assert.deepEqual(
      [results.map(({ player }) => player?.name), isClose],
      [["Patrick Mahomes"], true],
    );
  }
  assert.deepEqual(names("cheifs"), ["Kansas City Chiefs"]);
  assert.equal(search(list, "mahomes").isClose, false);
  assert.deepEqual(names("mahmmmes"), []);
  assert.deepEqual(names("wut"), []);
});

test("nicknames, team codes and the short names of teams work", () => {
  assert.deepEqual(names("sonic"), ["Jahmyr Gibbs"]);
  assert.deepEqual(names("jsn"), ["Jaxon Smith-Njigba"]);
  assert.deepEqual(names("nin"), ["San Francisco 49ers"]);
  assert.deepEqual(names("ny"), ["New York Giants", "New York Jets", "Kenny Clark"]);
});

test("a team in full comes before everyone, and brings its players", () => {
  assert.deepEqual(names("sf"), ["San Francisco 49ers", "Brock Purdy", "Jordan Watkins"]);
  assert.deepEqual(names("49ers"), ["San Francisco 49ers", "Brock Purdy", "Jordan Watkins"]);
  assert.deepEqual(names("niners"), ["San Francisco 49ers", "Brock Purdy", "Jordan Watkins"]);
  assert.deepEqual(names("dallas"), ["Dallas Cowboys", "Dallas Turner"]);
  assert.deepEqual(names("brown lions"), ["Amon-Ra St. Brown"]);
});

test("at most eight, with room for the best two teams", () => {
  const crowd = Array.from({ length: 12 }, (_, n) => player(`Sam Se${"abcdefghijkl"[n]}`, n, "KC"));
  const { results } = search(readList({ ...file, players: crowd }), "se");
  assert.equal(results.length, 8);
  assert.equal(results.at(-1)!.team.name, "Seattle Seahawks");
});

test("the letters that were typed are marked in the name as it is written", () => {
  const marked = (query: string) => {
    const { player, team, marks } = search(list, query).results[0];
    const text = marks.other ? (player?.nickname ?? team.team) : (player?.name ?? team.name);
    return (marks.name ?? [marks.other!]).map(([from, to]) => text.slice(from, to));
  };
  assert.deepEqual(marked("jamarr"), ["Ja'Marr"]);
  assert.deepEqual(marked("st br"), ["St. Br"]);
  assert.deepEqual(marked("watt tj"), ["Watt", "T.J"]);
  assert.deepEqual(marked("mahommes"), ["Mahomes"]);
  assert.deepEqual(marked("son"), ["Son"]);
  assert.deepEqual(marked("sf"), ["SF"]);
  assert.deepEqual(marked("dallas"), ["Dallas"]);
});

test("nothing typed finds nothing", () => {
  for (const query of ["", "  ", "."]) assert.deepEqual(names(query), []);
});

test("a player comes out of the file as they went in", () => {
  const before: SearchPlayer = {
    slug: "amon-ra-st-brown-36963",
    name: "Amon-Ra St. Brown",
    position: "WR",
    team: "DET",
    number: 14,
    nickname: "Sun God",
  };
  assert.deepEqual(unpack(pack(before)), before);
});
