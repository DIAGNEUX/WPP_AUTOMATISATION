import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import test from "node:test";
import ts from "typescript";
import * as XLSX from "xlsx";

function loadTypeScript(relativePath) {
  const filename = fileURLToPath(new URL(relativePath, import.meta.url));
  const compiled = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const loaded = new Module(filename);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(fileURLToPath(new URL("..", import.meta.url)));
  loaded.require = createRequire(filename);
  loaded._compile(compiled.outputText, filename);
  return loaded.exports;
}

const { parseHypercatExcel, getHypercatErrors } = loadTypeScript("../src/features/hypercat/logic/parser.ts");
const { generateHypercatXml } = loadTypeScript("../src/features/hypercat/logic/xmlGenerator.ts");
const desks = { name: "Bureaux et tables", page: "/bureaux-et-tables_C03.html" };
const paper = { name: "Papeterie", page: "/papeterie_C0118.html" };
const ink = { name: "Cartouches et toners", page: "/cartouches-d-encre-toner_C73.html" };

function parse(banners, { shared = true } = {}) {
  const rows = [["From:", "2026-10-01", "Until:", "2026-10-31"]];
  if (shared) {
    const sharedRows = Array.from({ length: 5 }, () => []);
    for (const [index, [name, image, link]] of [
      ["Boutique cadeaux", "https://raja.scene7.com/cadeau", "/boutique-cadeau.html"],
      ["Bons plans", "https://raja.scene7.com/bons-plans", "/bons-plans.html"],
    ].entries()) {
      const col = 12 + index * 6;
      sharedRows[0][col + 1] = name;
      sharedRows[1][col] = "Image Cadeau";
      sharedRows[2][col] = image;
      sharedRows[3][col] = "Redirection :";
      sharedRows[4][col] = link;
    }
    rows.push(...sharedRows);
  }
  for (let index = 0; index < banners.length; index += 2) {
    const block = Array.from({ length: 8 }, () => []);
    for (const [offset, banner] of banners.slice(index, index + 2).entries()) {
      const col = offset * 6;
      block[0][col] = `BANNER ${index + offset + 1} : ${banner.name}`;
      block[1][col + 1] = "Sur la page";
      block[2][col + 1] = banner.page;
      block[3][col + 1] = "Redirection :";
      block[4][col + 1] = `/promo-${index + offset}.html`;
      block[5][col + 1] = "Link or Name of images in scene7";
      block[6][col + 1] = `https://raja.scene7.com/image-${index + offset}`;
    }
    rows.push(...block);
  }
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), "Hypercat");
  return parseHypercatExcel(workbook);
}

test("category assignment does not depend on banner order", () => {
  for (const banners of [[desks, paper], [paper, desks], [desks]]) {
    const data = parse(banners);
    assert.deepEqual(getHypercatErrors(data), []);
    for (const banner of data.banners) {
      assert.match(banner.entryPoint, banner.name === paper.name ? /C0118-C01$/ : /^cmp_20261214_105859$/);
    }
  }
});

test("side-by-side blocks retain their own page, link and image", () => {
  const data = parse([desks, paper]);
  assert.equal(data.banners[1].page, paper.page);
  assert.equal(data.banners[1].link, "/promo-1.html");
  assert.equal(data.banners[1].image, "https://raja.scene7.com/image-1");
});

test("missing right-hand values never fall back to the left-hand block", () => {
  const data = parse([desks, { ...paper, page: "" }]);
  assert.equal(data.banners[1].page, "");
  assert.match(getHypercatErrors(data).join(), /ID catégorie introuvable/);
});

test("removing Papeterie never assigns its entry point to ink", () => {
  for (const banners of [[paper, ink], [ink]]) {
    const data = parse(banners);
    assert.equal(data.banners.at(-1).entryPoint, "");
    assert.match(getHypercatErrors(data).join(), /confirmer pour C73/);
  }
});

test("names are normalized but category mismatches are rejected", () => {
  assert.deepEqual(getHypercatErrors(parse([{ ...desks, name: " BUREAUX   ET TABLES " }])), []);
  assert.match(getHypercatErrors(parse([{ ...paper, page: desks.page }])).join(), /incohérent avec C03/);
});

test("unknown banners are marked ignored and excluded from export without blocking known banners", () => {
  const unknown = { name: "nouvelle banniere non connue", page: "/fauteuils-et-chaises-de-bureau_C02.html" };
  const data = parse([desks, unknown]);
  assert.equal(data.banners[1].ignored, true);
  assert.deepEqual(getHypercatErrors(data), []);

  const xml = generateHypercatXml(data);
  assert.equal((xml.match(/<pagelet-component /g) ?? []).length, 4);
  assert.match(xml, /Bureaux et tables/);
  assert.doesNotMatch(xml, /nouvelle banniere non connue/i);
});

test("unknown banners alone do not produce an empty export", () => {
  const data = parse([{ name: "Inconnue", page: "/inconnue_C999.html" }]);
  assert.equal(data.banners[0].ignored, true);
  assert.match(getHypercatErrors(data).join(), /Aucune bannière reconnue à exporter/);
});

test("empty files, unresolved known categories and duplicates are rejected", () => {
  assert.equal(getHypercatErrors(parse([])).length, 1);
  assert.match(getHypercatErrors(parse([ink])).join(), /confirmer pour C73/);
  assert.match(getHypercatErrors(parse([desks, desks])).join(), /plusieurs fois/);
});

test("shared Boutique cadeaux and Bons plans banners are read and required", () => {
  const data = parse([desks]);
  assert.deepEqual(
    data.sharedBanners.map((b) => [b.name, b.image, b.link]),
    [
      ["Boutique cadeaux", "https://raja.scene7.com/cadeau", "/boutique-cadeau.html"],
      ["Bons plans", "https://raja.scene7.com/bons-plans", "/bons-plans.html"],
    ]
  );
  assert.match(getHypercatErrors(parse([desks], { shared: false })).join(), /introuvables/);
});

test("cmp categories generate a container with ordered category, cadeaux and bons plans banners", () => {
  const xml = generateHypercatXml(parse([desks, paper]));
  assert.equal((xml.match(/<pagelet-component /g) ?? []).length, 5);
  assert.match(xml, /Push Marketing 01\/10 to 31\/10/);
  const children = [...xml.matchAll(/component\.rajasmart\.banner\.pagelet2-Component<\/definition-name>\s*<display-name[^>]*>([^<]+)</g)];
  assert.deepEqual(children.map((m) => m[1]), ["Bureaux et tables", "Boutique cadeaux", "Bons plans"]);
  assert.match(xml, /parent-pagelet-id="cmp_20261214_105859"[\s\S]*?<position>1<\/position>/);
  assert.match(xml, /<pagelet-pagelet-entry-point-assignment>[\s\S]*C0118-C01/);
});