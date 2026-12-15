import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDomain,
  getEmbedVideoUrl,
  getYoutubeId,
  sanitizeHttpUrl,
  sanitizeMediaUrl,
  validateUploadFile,
} from '../src/utils.ts';

test('sanitizeHttpUrl accepts http/https and rejects XSS protocols', () => {
  assert.equal(sanitizeHttpUrl('https://example.com/path?a=1'), 'https://example.com/path?a=1');
  assert.equal(sanitizeHttpUrl('http://localhost:3000/test'), 'http://localhost:3000/test');
  assert.equal(sanitizeHttpUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeHttpUrl('  JaVaScRiPt:alert(document.cookie)  '), null);
  assert.equal(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeHttpUrl('vbscript:msgbox(1)'), null);
  assert.equal(sanitizeHttpUrl('file:///C:/Windows/System32/cmd.exe'), null);
  assert.equal(sanitizeHttpUrl(''), null);
});

test('sanitizeMediaUrl permits safe uploads and blocks SVG/HTML data URIs and traversal', () => {
  assert.equal(sanitizeMediaUrl('/uploads/abc123_photo.png'), '/uploads/abc123_photo.png');
  assert.equal(sanitizeMediaUrl('/uploads/../server.js'), null);
  assert.equal(
    sanitizeMediaUrl('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=='),
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==',
  );
  assert.equal(sanitizeMediaUrl('data:image/svg+xml;base64,PHN2Zy8+'), null);
  assert.equal(sanitizeMediaUrl('data:text/html;base64,PHNjcmlwdD4='), null);
  assert.equal(sanitizeMediaUrl('javascript:alert(1)'), null);
});

test('validateUploadFile blocks dangerous types, empty files, and >25MB payloads', () => {
  const validPng = new File([new Uint8Array([137, 80, 78, 71])], 'pic.png', { type: 'image/png' });
  assert.deepEqual(validateUploadFile(validPng, 'image'), { ok: true, kind: 'image' });

  const svgFile = new File(['<svg onload=alert(1)>'], 'evil.svg', { type: 'image/svg+xml' });
  assert.equal(validateUploadFile(svgFile).ok, false);

  const htmlFile = new File(['<h1>x</h1>'], 'payload.html', { type: 'text/html' });
  assert.equal(validateUploadFile(htmlFile).ok, false);

  const emptyFile = new File([], 'empty.png', { type: 'image/png' });
  assert.equal(validateUploadFile(emptyFile).ok, false);

  const fakeBigFile = { name: 'huge.mp4', type: 'video/mp4', size: 26 * 1024 * 1024 };
  assert.equal(validateUploadFile(fakeBigFile).ok, false);

  const mismatch = validateUploadFile(validPng, 'audio');
  assert.equal(mismatch.ok, false);
});

test('YouTube and embed helpers ignore unsafe URLs and extract IDs properly', () => {
  assert.equal(getYoutubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(getYoutubeId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(getEmbedVideoUrl('https://vimeo.com/123456'), 'https://player.vimeo.com/video/123456');
  assert.equal(getEmbedVideoUrl('javascript:alert(1)'), null);
  assert.equal(getDomain('https://www.example.com/a/b'), 'example.com');
});
