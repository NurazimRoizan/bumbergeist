import { describe, expect, it } from 'vitest';
import { compile, presetBrain, presetById } from '../../core/darwin';
import { blocksIn, checkImport, exportText, fileNameFor, nameFromFile, programInfo } from './libraryModel';
import { choiceKey, parseChoiceKey } from './setupModel';

describe('checkImport', () => {
  it('accepts a program that assembles, named by its .name or by the name given', () => {
    expect(checkImport('.name Sneaky\nNOP', 'file')).toEqual({ ok: true, name: 'Sneaky', text: '.name Sneaky\nNOP' });
    expect(checkImport('NOP', '  my   file ')).toMatchObject({ ok: true, name: 'my file' });
    expect(checkImport('NOP', '')).toMatchObject({ ok: true, name: 'Imported program' });
  });

  it('accepts a program too big for 1,000 cells but fine for the original size (the setup checks the rest)', () => {
    expect(checkImport(Array.from({ length: 150 }, () => 'NOP').join('\n'), 'big').ok).toBe(true);
  });

  it('refuses empty text, huge text, binary files and programs with problems, saying why', () => {
    expect(checkImport('  \n ', 'x')).toEqual({ ok: false, problems: ['There is no program text.'] });
    expect(checkImport('x'.repeat(20_001), 'x')).toMatchObject({ ok: false });
    expect(checkImport('NOP\u0000\u0001', 'x')).toEqual({ ok: false, problems: ['This does not look like a text file.'] });
    const broken = checkImport('NOP\nMVO 1, 2', 'x');
    expect(broken).toEqual({ ok: false, problems: ["Line 2: Unknown instruction 'MVO'. Did you mean MOV?"] });
    const many = checkImport(Array.from({ length: 9 }, () => 'XYZ').join('\n'), 'x');
    // Nine unknown instructions, then "The program is empty.": ten problems, five shown.
    expect(!many.ok && many.problems.at(-1)).toBe('... and 5 more.');
  });

  it('round-trips an exported preset', () => {
    const text = presetById('hunter').source(20);
    expect(checkImport(text, 'whatever')).toMatchObject({ ok: true, name: 'Adaptive Hunter' });
  });
});

describe('file names and program lines', () => {
  it('makes safe file names, and names from file names', () => {
    expect(fileNameFor('My Hunter (v2)!')).toBe('My-Hunter-v2.txt');
    expect(fileNameFor('???')).toBe('program.txt');
    expect(nameFromFile('my_hunter-v2.txt')).toBe('my hunter v2');
    expect(nameFromFile('.txt')).toBe('Imported program');
  });

  it('describes a program against the current setup', () => {
    expect(programInfo('.protect 0\nNOP\nNOP', 1000, 20)).toBe('2 words, 1 protected.');
    expect(programInfo('.entry go\nNOP\ngo: NOP', 1000, 20)).toBe('2 words, entry 1, 0 protected.');
    expect(programInfo(presetById('hunter').source(20), 400, 20)).toMatch(/^Does not play with the current setup: line \d+, The program has 59 words/);
  });
});

describe('setup pickers', () => {
  it('turn a choice into a key and back', () => {
    expect(choiceKey({ kind: 'preset', id: 'virus' })).toBe('preset:virus');
    expect(parseChoiceKey('preset:virus')).toEqual({ kind: 'preset', id: 'virus' });
    expect(parseChoiceKey('program:p1:x')).toEqual({ kind: 'program', id: 'p1:x' });
    expect(parseChoiceKey('preset:dragon')).toBeNull();
    expect(parseChoiceKey('program:')).toBeNull();
    expect(parseChoiceKey('nothing')).toBeNull();
  });
});

describe('exporting and importing a creature with its blocks', () => {
  it('round-trips the blocks through a comment line, and the file still assembles', () => {
    const brain = presetBrain('hunter');
    const compiled = compile(brain, { protectedLimit: 20, sizeCap: 100 });
    if (!compiled.ok) throw new Error('hunter');
    const file = exportText(compiled.text, brain);
    expect(blocksIn(file)).toEqual(brain);
    const imported = checkImport(file, 'x');
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.brain).toEqual(brain);
      expect(imported.name).toBe('Adaptive Hunter');
    }
    expect(exportText('NOP\n', undefined)).toBe('NOP\n');
    expect(blocksIn('NOP\n; blocks: {broken')).toBeUndefined();
  });
});
