import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build as esbuild } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const tmpBundlePath = path.join(rootDir, '.tmp-verify-logic.mjs');

try {
  // Bundle TypeScript modules cleanly via esbuild so extensionless TS imports resolve identically to Astro
  await esbuild({
    entryPoints: [path.join(rootDir, 'src/data/dinosaurs.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    outfile: path.join(rootDir, '.tmp-verify/dinosaurs.mjs'),
  });

  // Load compiled temporary bundle with single-file bundle for safariLogic
  await esbuild({
    entryPoints: [path.join(rootDir, 'src/data/safariLogic.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    outfile: tmpBundlePath,
  });

  // Bundle SpeechEngine to validate species -> roar clip mapping
  await esbuild({
    entryPoints: [path.join(rootDir, 'src/components/SpeechEngine.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    outfile: path.join(rootDir, '.tmp-verify/speechEngine.mjs'),
  });

  const { DINOSAURS } = await import(
    pathToFileURL(path.join(rootDir, '.tmp-verify/dinosaurs.mjs')).href
  );
  const { pickNextEncounter, parseSavedProgress, getExplorerRank } = await import(
    pathToFileURL(tmpBundlePath).href
  );
  const { getRoarClipForSpecies, ROAR_CLIP_IDS } = await import(
    pathToFileURL(path.join(rootDir, '.tmp-verify/speechEngine.mjs')).href
  );

  // 1. Validate all 148 dinosaurs
  assert.equal(DINOSAURS.length, 148, 'Expected exactly 148 dinosaur species');
  const ids = new Set();
  const groupCounts = {};
  const hexColorRe = /^#[0-9a-fA-F]{6}$/;

  for (const d of DINOSAURS) {
    assert.ok(d.id && !ids.has(d.id), `Duplicate or empty id: ${d.id}`);
    ids.add(d.id);
    assert.ok(d.name.length > 0, `Empty name for ${d.id}`);
    assert.ok(d.phonetic.length > 0, `Empty phonetic for ${d.id}`);
    assert.match(
      d.phonetic,
      /^[a-z ]+$/,
      `Phonetic must be space-separated lowercase words for TTS: ${d.id} -> ${d.phonetic}`
    );
    assert.equal(d.phonetic, d.phonetic.trim().replace(/\s+/g, ' '), `Phonetic has extra spacing: ${d.id}`);
    assert.ok(d.clue.length > 0, `Empty clue for ${d.id}`);
    assert.ok(d.fact.length > 0, `Empty fact for ${d.id}`);
    assert.match(d.visualConfig.primaryColor, hexColorRe, `Invalid primaryColor for ${d.id}`);
    assert.match(d.visualConfig.secondaryColor, hexColorRe, `Invalid secondaryColor for ${d.id}`);
    assert.match(d.visualConfig.accentColor, hexColorRe, `Invalid accentColor for ${d.id}`);
    assert.match(d.visualConfig.bellyColor, hexColorRe, `Invalid bellyColor for ${d.id}`);
    groupCounts[d.group] = (groupCounts[d.group] || 0) + 1;
  }

  assert.deepEqual(groupCounts, {
    carnivore: 36,
    sauropod: 24,
    ceratopsian: 24,
    armored: 26,
    hadrosaur: 20,
    bizarre: 18,
  });

  // 2. Simulate 500 Explorer Mode encounters & 500 Dino Master encounters
  for (let i = 0; i < 500; i++) {
    const exp = pickNextEncounter([], [], 'explorer');
    assert.equal(exp.choices.length, 4);
    assert.equal(new Set(exp.choices.map((c) => c.id)).size, 4);
    assert.ok(exp.choices.some((c) => c.id === exp.target.id));
    const distractorGroups = exp.choices
      .filter((c) => c.id !== exp.target.id)
      .map((c) => c.group);
    assert.ok(
      distractorGroups.every((g) => g !== exp.target.group),
      'Explorer mode must never pick same-group distractors'
    );
    assert.equal(
      new Set(distractorGroups).size,
      3,
      'Explorer mode distractors must come from 3 distinct groups'
    );

    const mas = pickNextEncounter([], [], 'master');
    assert.equal(mas.choices.length, 4);
    assert.equal(new Set(mas.choices.map((c) => c.id)).size, 4);
    assert.ok(mas.choices.some((c) => c.id === mas.target.id));
    const sameGroupCount = mas.choices.filter(
      (c) => c.id !== mas.target.id && c.group === mas.target.group
    ).length;
    assert.ok(
      sameGroupCount === 1 || sameGroupCount === 2,
      `Dino Master mode expected 1 or 2 same-group distractors, got ${sameGroupCount}`
    );
  }

  // 3. Persistence migration & sanitization tests
  const emptyParsed = parseSavedProgress(null);
  assert.deepEqual(emptyParsed.discovered, []);
  assert.deepEqual(emptyParsed.firstTryIds, []);
  assert.equal(emptyParsed.bestStreak, 0);
  assert.equal(emptyParsed.voiceURI, '');

  const legacyPayload = JSON.stringify({
    discovered: ['tyrannosaurus', 'invalid_id', 'tyrannosaurus'],
    encounters: { tyrannosaurus: 3, bogus: 99 },
    muted: true,
    difficulty: 'master',
    voiceURI: 'Microsoft William Online (Natural) - English (Australia)',
  });
  const migrated = parseSavedProgress(legacyPayload);
  assert.deepEqual(migrated.discovered, ['tyrannosaurus']);
  assert.deepEqual(migrated.encounters, { tyrannosaurus: 3 });
  assert.deepEqual(migrated.firstTryIds, []);
  assert.equal(migrated.bestStreak, 0);
  assert.equal(migrated.muted, true);
  assert.equal(migrated.difficulty, 'master');
  assert.equal(migrated.voiceURI, 'Microsoft William Online (Natural) - English (Australia)');

  const corruptParsed = parseSavedProgress('{not valid json');
  assert.deepEqual(corruptParsed.discovered, []);

  // 4. Explorer rank milestone boundaries (scaled to 148 species)
  assert.equal(getExplorerRank(0).title, 'Hatchling Spotter');
  assert.equal(getExplorerRank(15).title, 'Trail Tracker');
  assert.equal(getExplorerRank(40).title, 'Jungle Explorer');
  assert.equal(getExplorerRank(75).title, 'Fossil Hunter');
  assert.equal(getExplorerRank(115).title, 'Dino Legend');
  assert.equal(getExplorerRank(148).title, 'Apex Dino Master');
  assert.equal(getExplorerRank(148).progressPct, 100);

  // 5. Static build output, pre-rendered MP3 assets, & zero external URL check
  const builtHtmlPath = path.join(rootDir, 'dist/dino-safari/index.html');
  assert.ok(fs.existsSync(builtHtmlPath), 'dist/dino-safari/index.html must exist');
  const html = fs.readFileSync(builtHtmlPath, 'utf8');
  const htmlUrls = (html.match(/https?:\/\/[^\s"'<>]+/gi) || []).filter(
    (u) => !u.startsWith('http://www.w3.org/2000/svg')
  );
  assert.deepEqual(htmlUrls, [], 'Built HTML must contain zero external URLs');

  const uiClips = [
    'welcome',
    'rustle',
    'retry_1',
    'retry_2',
    'retry_3',
    'wrong_prefix',
    'wrong_suffix',
    'rank_up',
  ];
  for (const rootAudioBase of [
    path.join(rootDir, 'public/audio/dino-safari'),
    path.join(rootDir, 'dist/audio/dino-safari'),
  ]) {
    for (const d of DINOSAURS) {
      const nameMp3 = path.join(rootAudioBase, 'names', `${d.id}.mp3`);
      const factMp3 = path.join(rootAudioBase, 'facts', `${d.id}.mp3`);
      const clueMp3 = path.join(rootAudioBase, 'clues', `${d.id}.mp3`);
      assert.ok(fs.existsSync(nameMp3), `Missing MP3: ${nameMp3}`);
      assert.ok(fs.existsSync(factMp3), `Missing MP3: ${factMp3}`);
      assert.ok(fs.existsSync(clueMp3), `Missing MP3: ${clueMp3}`);
      assert.ok(fs.statSync(nameMp3).size > 2048, `MP3 too small: ${nameMp3}`);
      assert.ok(fs.statSync(factMp3).size > 2048, `MP3 too small: ${factMp3}`);
      assert.ok(fs.statSync(clueMp3).size > 2048, `MP3 too small: ${clueMp3}`);
    }
    for (const clip of uiClips) {
      const uiMp3 = path.join(rootAudioBase, 'ui', `${clip}.mp3`);
      assert.ok(fs.existsSync(uiMp3), `Missing UI MP3: ${uiMp3}`);
      assert.ok(fs.statSync(uiMp3).size > 2048, `UI MP3 too small: ${uiMp3}`);
    }
    for (const roarId of ROAR_CLIP_IDS) {
      const roarMp3 = path.join(rootAudioBase, 'roars', `${roarId}.mp3`);
      assert.ok(fs.existsSync(roarMp3), `Missing Roar MP3: ${roarMp3}`);
      assert.ok(fs.statSync(roarMp3).size > 4096, `Roar MP3 too small: ${roarMp3}`);
    }
  }

  // Validate every species maps cleanly to one of the 8 roar MP3s & all 8 are used
  const mappedRoars = new Set();
  for (const d of DINOSAURS) {
    const url = getRoarClipForSpecies(d);
    assert.match(url, /^\/audio\/dino-safari\/roars\/roar_[a-z]+\.mp3$/);
    const filename = path.basename(url, '.mp3');
    assert.ok(ROAR_CLIP_IDS.includes(filename), `Unexpected roar mapping for ${d.id}: ${url}`);
    mappedRoars.add(filename);
  }
  assert.equal(
    mappedRoars.size,
    ROAR_CLIP_IDS.length,
    'Every one of the 8 roar clips should be mapped to at least one dinosaur'
  );

  console.log('Dino Safari verification passed: 148 species, 1000 encounter simulations, 452 neural MP3 clips + 8 roar MP3s (public + dist), persistence migration, ranks, and static bundle checks OK.');
} finally {
  fs.rmSync(tmpBundlePath, { force: true });
  fs.rmSync(path.join(rootDir, '.tmp-verify'), { recursive: true, force: true });
}
