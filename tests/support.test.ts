import { expect, test } from 'claude-code/testing'

import { splitMarkdown } from '../hooks/parse'
import { cellWidth, inkFor, mathStyle, padCells, terminalOf, wrapWords } from '../hooks/support'

test('markdown longer than the element limit splits at blank lines', async () => {
  const text = ['a'.repeat(6), 'b'.repeat(6), 'c'.repeat(6)].join('\n\n')
  expect(splitMarkdown(text, 14)).toEqual(['aaaaaa\n\nbbbbbb', 'cccccc'])
  expect(splitMarkdown(text, 100)).toEqual([text])
})

test('a single block longer than the limit cannot be split', async () => {
  expect(splitMarkdown(`${'x'.repeat(20)}\n\nshort`, 10)).toBeNull()
})

test('pictures where the terminal shows kitty graphics, Unicode text elsewhere', async () => {
  const images = { CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '1' }
  expect(mathStyle({ ...images, TERM_PROGRAM: 'rex' }, 'auto')).toBe('pictures')
  expect(mathStyle({ ...images, TERM: 'xterm-rex' }, 'auto')).toBe('pictures')
  expect(mathStyle({ ...images, TERM_PROGRAM: 'rex', TMUX: '1' }, 'auto')).toBe('text')
  expect(mathStyle({ TERM_PROGRAM: 'rex' }, 'auto')).toBe('text')
  expect(mathStyle({ TERM_PROGRAM: 'rex', CLAUDE_CODE_FORCE_TERMINAL_IMAGES: 'true' }, 'auto')).toBe('text')
  expect(mathStyle({ TERM_PROGRAM: 'rex', CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '0' }, 'auto')).toBe('text')
  expect(mathStyle({ TERM_PROGRAM: 'rex', TERM: 'xterm-ghostty' }, 'auto')).toBe('text')
  expect(mathStyle({ TERM_PROGRAM: 'rex' }, 'on')).toBe('pictures')
  expect(mathStyle({ TERM_PROGRAM: 'ghostty' }, 'auto')).toBe('pictures')
  expect(mathStyle({ TERM: 'xterm-kitty' }, 'auto')).toBe('pictures')
  expect(mathStyle({ KITTY_WINDOW_ID: '1' }, 'auto')).toBe('pictures')
  expect(mathStyle({ TERM_PROGRAM: 'ghostty', TMUX: '/tmp/tmux-501/default,1,0' }, 'auto')).toBe('text')
  expect(mathStyle({ TERM_PROGRAM: 'iTerm.app' }, 'auto')).toBe('text')
  expect(mathStyle({}, 'auto')).toBe('text')
  expect(mathStyle({ TERM_PROGRAM: 'iTerm.app' }, 'on')).toBe('pictures')
  expect(mathStyle({ TERM_PROGRAM: 'ghostty' }, 'text')).toBe('text')
  expect(mathStyle({ TERM_PROGRAM: 'ghostty' }, 'off')).toBe('off')
})

test('terminalOf recognizes Rex, Ghostty and kitty in order', async () => {
  expect(terminalOf({ TERM_PROGRAM: 'rex', KITTY_WINDOW_ID: '1' })).toBe('rex')
  expect(terminalOf({ TERM_PROGRAM: 'rex', TERM: 'xterm-ghostty' })).toBe('rex')
  expect(terminalOf({ TERM_PROGRAM: 'ghostty', TERM: 'xterm-kitty' })).toBe('ghostty')
  expect(terminalOf({ TERM: 'xterm-ghostty' })).toBe('ghostty')
  expect(terminalOf({ TERM: 'xterm-kitty' })).toBe('kitty')
  expect(terminalOf({ KITTY_WINDOW_ID: '1' })).toBe('kitty')
  expect(terminalOf({})).toBeUndefined()
})

test('terminal cells: wide scripts take two, combining marks none', async () => {
  expect(cellWidth('abc')).toBe(3)
  expect(cellWidth('합은')).toBe(4)
  expect(cellWidth('y\u0302')).toBe(1)
  expect(cellWidth('A\u0305B\u0305')).toBe(2)
})

test('ink follows the theme unless a color is set', async () => {
  expect(inkFor('dark', 'auto').math).toBe('#e8e8e8')
  expect(inkFor(undefined, 'auto').math).toBe('#e8e8e8')
  expect(inkFor('light-daltonized', 'auto').math).toBe('#24292f')
  expect(inkFor('light', '#123456').math).toBe('#123456')
})

test('words wrap in cells, Hangul taking two, and a word longer than a line is cut', async () => {
  expect(wrapWords('모든 표본의 합', 9)).toEqual(['모든', '표본의 합'])
  expect(wrapWords('a  b\nc', 3)).toEqual(['a b', 'c'])
  expect(wrapWords('abcdefgh ij', 3)).toEqual(['abc', 'def', 'gh', 'ij'])
  expect(wrapWords('', 3)).toEqual([])
})

test('padding fills cells, Hangul taking two', async () => {
  expect(padCells('질량', 6)).toBe('질량  ')
  expect(padCells('longer', 3)).toBe('longer')
})
