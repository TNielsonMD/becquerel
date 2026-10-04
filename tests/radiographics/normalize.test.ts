import test from "node:test";
import assert from "node:assert/strict";
import { articleIdentity, canonicalConceptKey, normalizeDoi, normalizeRsnaUrl, normalizeSubspecialty, stableHash } from "../../lib/radiographics/normalize";

test("normalizes DOI and canonical URLs", () => {
  assert.equal(normalizeDoi("https://doi.org/10.1148/RG.1234."), "10.1148/rg.1234");
  assert.equal(normalizeRsnaUrl("http://pubs.rsna.org/doi/full/10.1148/rg.1234?utm_source=x#part"), "https://pubs.rsna.org/doi/10.1148/rg.1234");
});
test("normalizes clinical synonyms and source categories", () => {
  assert.equal(canonicalConceptKey("HCC"), "hepatocellular_carcinoma");
  assert.equal(canonicalConceptKey("pancreatic adenocarcinoma"), "pancreatic_ductal_adenocarcinoma");
  assert.equal(normalizeSubspecialty("GI"), "GI");
  assert.equal(normalizeSubspecialty("Gastrointestinal"), "Abdominal Imaging");
});
test("hashes normalized objects deterministically", () => assert.equal(stableHash({ b: 2, a: 1 }), stableHash({ a: 1, b: 2 })));
test("prefers DOI for article identity", () => assert.equal(articleIdentity({ doi: "10.1148/rg.1", rsnaUrl: "https://x", title: "x", publicationYear: 2020 }), "doi:10.1148/rg.1"));
