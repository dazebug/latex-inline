// Run with `node --test tests/`; `claude plugin test` runs the *.test.ts files.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'

import { findFontFile, ghosttyCell, parseGhosttyConfig, parseRexPreferences, readFontMetrics, terminalCell } from '../bin/font-metrics.mjs'

const FIRA_CODE = { unitsPerEm: 1950, ascent: 1800, descent: -600, lineGap: 0, maxAsciiAdvance: 1200 }
const JETBRAINS_MONO = { unitsPerEm: 1000, ascent: 1020, descent: -300, lineGap: 0, maxAsciiAdvance: 600 }

test('Ghostty cells are the rounded line height over the rounded widest ASCII advance', () => {
  // Fira Code at 12pt on a 2x display: a 15 x 30 px cell, baseline 7 px from the bottom.
  assert.deepEqual(ghosttyCell(FIRA_CODE, 12, 2), { cell_aspect: 2, baseline: 23 / 30, line_height: 30 / 24 })
  // JetBrains Mono at 13pt on a 2x display: a 16 x 34 px cell, baseline 8 px from the bottom.
  assert.deepEqual(ghosttyCell(JETBRAINS_MONO, 13, 2), { cell_aspect: 34 / 16, baseline: 26 / 34, line_height: 34 / 26 })
})

test('the first non-empty font-family is the primary font, and the last font-size wins', () => {
  const config = [
    '# comment',
    'font-family = "Fira Code"',
    'font-family = D2Coding',
    'font-size = 12',
    'font-size = 14.5',
  ].join('\n')
  assert.deepEqual(parseGhosttyConfig(config), { fontFamily: 'Fira Code', fontSize: 14.5 })
  assert.deepEqual(parseGhosttyConfig('font-family = A\nfont-family =\nfont-family = B'), { fontFamily: 'B', fontSize: undefined })
  assert.deepEqual(parseGhosttyConfig('theme = dark'), { fontFamily: undefined, fontSize: undefined })
})

const firaFile = [path.join(os.homedir(), 'Library/Fonts/FiraCode-Regular.ttf'), '/usr/share/fonts/truetype/firacode/FiraCode-Regular.ttf'].find(file => fs.existsSync(file))

test('a font file yields the metrics Ghostty reads', { skip: firaFile === undefined && 'Fira Code is not installed' }, () => {
  assert.deepEqual(readFontMetrics(firaFile), FIRA_CODE)
})

test('a family name finds its regular face among the font folders', { skip: firaFile === undefined && 'Fira Code is not installed' }, () => {
  assert.equal(findFontFile('Fira Code', [path.dirname(firaFile)]), firaFile)
  assert.equal(findFontFile('No Such Font', [path.dirname(firaFile)]), undefined)
})

test('Rex preferences give the trimmed font family and point size', () => {
  assert.deepEqual(parseRexPreferences({
    'Workspace.terminalFontName': ' Example Mono\n',
    'Workspace.terminalFontPointSize': '13.5\n',
  }), { fontFamily: 'Example Mono', fontSize: 13.5 })
  assert.deepEqual(parseRexPreferences({}), { fontFamily: undefined, fontSize: undefined })
  assert.deepEqual(parseRexPreferences({
    'Workspace.terminalFontName': ' \n',
    'Workspace.terminalFontPointSize': '0\n',
  }), { fontFamily: undefined, fontSize: undefined })
})

test('Rex uses Ghostty cell geometry at 12pt or the configured size', { skip: firaFile === undefined && 'Fira Code is not installed' }, () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'latex-inline-'))
  try {
    const fonts = path.join(home, 'Library/Fonts')
    fs.mkdirSync(fonts, { recursive: true })
    const file = path.join(fonts, path.basename(firaFile))
    fs.copyFileSync(firaFile, file)
    for (const pointSize of [undefined, '14\n']) {
      const preferences = {
        'Workspace.terminalFontName': 'Fira Code\n',
        'Workspace.terminalFontPointSize': pointSize,
      }
      const size = pointSize === undefined ? 12 : 14
      assert.deepEqual(terminalCell({ terminal: 'rex', platform: 'darwin', home, readPreference: key => preferences[key] }), {
        ok: true, family: 'Fira Code', file, size, ...ghosttyCell(FIRA_CODE, size, 2),
      })
    }
  } finally {
    fs.rmSync(home, { recursive: true, force: true })
  }
})

test('Rex uses Menlo at 12pt when no font preferences are set', { skip: process.platform !== 'darwin' && 'Menlo comes with macOS' }, () => {
  const answer = terminalCell({ terminal: 'rex', platform: 'darwin', readPreference: () => undefined })
  assert.equal(answer.ok, true, answer.reason)
  assert.equal(answer.family, 'Menlo')
  assert.equal(answer.size, 12)
  assert.deepEqual({
    cell_aspect: answer.cell_aspect, baseline: answer.baseline, line_height: answer.line_height,
  }, ghosttyCell(readFontMetrics(answer.file, 'Menlo'), 12, 2))
})

test('Rex explains why the terminal font cannot be read', () => {
  const darwin = { terminal: 'rex', platform: 'darwin' }
  assert.deepEqual(terminalCell({ ...darwin, readPreference: key => key === 'Workspace.terminalFontName' ? 'Example Missing Mono\n' : undefined }), {
    ok: false, reason: 'font "Example Missing Mono" not found in the font folders',
  })
  const linux = terminalCell({
    terminal: 'rex', platform: 'linux', readPreference: () => assert.fail('readPreference called on Linux'),
  })
  assert.equal(linux.ok, false)
  assert.match(linux.reason, /preferences of the Mac it runs on.*can't be read on this system/)
})
