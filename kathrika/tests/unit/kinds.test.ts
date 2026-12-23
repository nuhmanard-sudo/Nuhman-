import { describe, expect, it } from 'vitest';
import { kindOf, kindWithin } from '@/engine/media/assets';

/** The first bytes of a file, filled up to a length that every kind can be told from. */
const file = (first: (number | string)[], type = '') => {
  const bytes = first.flatMap((x) => (typeof x === 'number' ? [x] : [...x].map((c) => c.charCodeAt(0))));
  return new Blob([new Uint8Array([...bytes, ...new Array<number>(Math.max(0, 64 - bytes.length)).fill(0)])], { type });
};

describe('what a file is, when its name and its kind say nothing', () => {
  it('goes by the name and the kind where they tell', () => {
    expect(kindOf(file([]), 'VID_2024.MP4')).toBe('video');
    expect(kindOf(file([], 'image/jpeg'), '1000012345')).toBe('image');
    expect(kindOf(file([]), '1000012345')).toBeNull();
  });

  it('knows videos by their first bytes', async () => {
    expect(await kindWithin(file([0, 0, 0, 0x18, 'ftypmp42']))).toEqual(['video', 'video/mp4']);
    expect(await kindWithin(file([0, 0, 0, 0x20, 'ftypisom']))).toEqual(['video', 'video/mp4']);
    expect(await kindWithin(file([0, 0, 0, 0x14, 'ftypqt  ']))).toEqual(['video', 'video/quicktime']);
    expect(await kindWithin(file([0, 0, 0, 0x18, 'ftyp3gp4']))).toEqual(['video', 'video/3gpp']);
    expect(await kindWithin(file([0x1a, 0x45, 0xdf, 0xa3]))).toEqual(['video', 'video/webm']);
    expect(await kindWithin(file(['RIFF', 0, 0, 0, 0, 'AVI ']))).toEqual(['video', 'video/x-msvideo']);
  });

  it('knows photos by their first bytes, also those of iPhones', async () => {
    expect(await kindWithin(file([0xff, 0xd8, 0xff, 0xe0]))).toEqual(['image', 'image/jpeg']);
    expect(await kindWithin(file([0x89, 'PNG\r\n', 0x1a, '\n']))).toEqual(['image', 'image/png']);
    expect(await kindWithin(file(['GIF89a']))).toEqual(['image', 'image/gif']);
    expect(await kindWithin(file(['RIFF', 0, 0, 0, 0, 'WEBP']))).toEqual(['image', 'image/webp']);
    expect(await kindWithin(file([0, 0, 0, 0x18, 'ftypheic']))).toEqual(['image', 'image/heic']);
    expect(await kindWithin(file([0, 0, 0, 0x18, 'ftypmif1']))).toEqual(['image', 'image/heic']);
    expect(await kindWithin(file([0, 0, 0, 0x1c, 'ftypavif']))).toEqual(['image', 'image/avif']);
  });

  it('knows sounds by their first bytes', async () => {
    expect(await kindWithin(file(['ID3', 3, 0]))).toEqual(['audio', 'audio/mpeg']);
    expect(await kindWithin(file([0xff, 0xfb, 0x90, 0x64]))).toEqual(['audio', 'audio/mpeg']);
    expect(await kindWithin(file([0xff, 0xf1, 0x50, 0x80]))).toEqual(['audio', 'audio/aac']);
    expect(await kindWithin(file([0, 0, 0, 0x18, 'ftypM4A ']))).toEqual(['audio', 'audio/mp4']);
    expect(await kindWithin(file(['RIFF', 0, 0, 0, 0, 'WAVE']))).toEqual(['audio', 'audio/wav']);
    expect(await kindWithin(file(['OggS']))).toEqual(['audio', 'audio/ogg']);
    expect(await kindWithin(file(['fLaC']))).toEqual(['audio', 'audio/flac']);
    expect(await kindWithin(file(['#!AMR\n']))).toEqual(['audio', 'audio/amr']);
  });

  it('says nothing about what it does not know, and about a file that is too short to tell', async () => {
    expect(await kindWithin(file(['%PDF-1.7']))).toBeNull();
    expect(await kindWithin(file(['PK', 3, 4]))).toBeNull();
    expect(await kindWithin(file(['RIFF', 0, 0, 0, 0, 'ACON']))).toBeNull();
    expect(await kindWithin(file(['{"kathrika":1}']))).toBeNull();
    expect(await kindWithin(new Blob([new Uint8Array([0xff, 0xd8, 0xff])]))).toBeNull();
    expect(await kindWithin(new Blob([]))).toBeNull();
  });
});
