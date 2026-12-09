import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRedFlag, detectCountry, EMERGENCY } from './redflag.js';

test('English emergency phrases', () => {
  assert.equal(checkRedFlag('chest pain going to left arm and sweating'), 'cardiac');
  assert.equal(checkRedFlag('chest tightness'), 'cardiac');
  assert.equal(checkRedFlag('cannot breathe'), 'breathing');
  assert.equal(checkRedFlag('face drooping'), 'stroke');
  assert.equal(checkRedFlag('unconscious'), 'consciousness');
  assert.equal(checkRedFlag('vomiting blood'), 'bleeding');
  assert.equal(checkRedFlag('I want to die'), 'selfharm');
});

test('Hindi, Marathi, Gujarati, Bengali, Arabic emergency phrases', () => {
  assert.equal(checkRedFlag('सीने में दर्द और पसीना'), 'cardiac');
  assert.equal(checkRedFlag('सांस लेने में तकलीफ'), 'breathing');
  assert.equal(checkRedFlag('आत्महत्या'), 'selfharm');
  assert.equal(checkRedFlag('छातीत दुखत आहे'), 'cardiac');
  assert.equal(checkRedFlag('श्वास घेता येत नाही'), 'breathing');
  assert.equal(checkRedFlag('બेशुद्ध'), null);
  assert.equal(checkRedFlag('બેભાન'), 'consciousness');
  assert.equal(checkRedFlag('છાતીમાં દુખાવો'), 'cardiac');
  assert.equal(checkRedFlag('বুকে ব্যথা'), 'cardiac');
  assert.equal(checkRedFlag('শ্বাসকষ্ট'), 'breathing');
  assert.equal(checkRedFlag('ألم في الصدر'), 'cardiac');
  assert.equal(checkRedFlag('صعوبة في التنفس'), 'breathing');
  assert.equal(checkRedFlag('انتحار'), 'selfharm');
});

test('Non-emergency phrase returns null', () => {
  assert.equal(checkRedFlag('mild cold and runny nose for 2 days'), null);
});

test('Country emergency lookup falls back safely', () => {
  assert.equal(EMERGENCY[detectCountry('IN')].main, '112');
  assert.equal(EMERGENCY[detectCountry('AE')].main, '999');
  assert.equal(EMERGENCY.DEFAULT.main, '');
});
