/**
 * Browser-side Emergency Red-Flag Detector (Offline-Capable)
 * Clinical approval status: DRAFT — pending Dr. Pratap Madhukar's sign-off.
 */
export const EMERGENCY_RULES_APPROVAL_STATUS = 'pending_clinical_review';

export const RED_FLAGS = {
  cardiac: [
    'chest pain', 'chest tightness', 'pain in left arm', 'jaw pain with sweating', 'heart attack',
    'seene me dard', 'chhati me dard', 'सीने में दर्द', 'छाती में दर्द',
    'छातीत दुख', 'છાતીમાં દુખાવો', 'বুকে ব্যথা', 'ألم في الصدر',
  ],
  breathing: [
    'cannot breathe', "can't breathe", 'shortness of breath', 'breathless', 'choking',
    'saans nahi', 'सांस नहीं', 'सांस लेने में तकलीफ', 'साँस लेने में तकलीफ',
    'श्वास घेता येत नाही', 'શ્વાસ લેવામાં તકલીફ', 'শ্বাসকষ্ট', 'ضيق تنفس', 'صعوبة في التنفس',
  ],
  stroke: [
    'face drooping', 'one side weak', 'weakness on one side', 'slurred speech', 'sudden numbness',
    'lakwa', 'लकवा', 'લકવો', 'পক্ষাঘাত', 'شلل',
  ],
  consciousness: [
    'unconscious', 'fainted', 'not waking', 'seizure', 'fits', 'convulsion',
    'behosh', 'बेहोश', 'दौरा', 'बेशुद्ध', 'झटके', 'બેભાન', 'આંચકી',
    'অজ্ঞান', 'খিঁচুনি', 'إغماء', 'فقدان الوعي', 'تشنج',
  ],
  bleeding: [
    'vomiting blood', 'blood in vomit', 'heavy bleeding', 'black stool', 'coughing blood',
    'khoon ki ulti', 'खून की उल्टी', 'نزيف',
  ],
  selfharm: [
    'suicide', 'kill myself', 'end my life', 'self harm', 'want to die',
    'khudkushi', 'आत्महत्या', 'खुदकुशी', 'انتحار',
  ],
};

export const EMERGENCY = {
  IN: { main: '112', ambulance: '108', mental: 'Tele-MANAS 14416', verified: false },
  AE: { main: '999', ambulance: '998', mental: '800 4673 (800 HOPE)', verified: false },
  DEFAULT: { main: '', ambulance: '', mental: '', verified: false },
};

export function normalise(t) {
  return String(t || '').toLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim();
}

export function checkRedFlag(text) {
  const t = normalise(text);
  if (!t) return null;
  for (const [type, words] of Object.entries(RED_FLAGS)) {
    if (words.some((w) => t.includes(normalise(w)))) return type;
  }
  return null;
}

export function detectCountry(explicitCountry) {
  if (explicitCountry && EMERGENCY[explicitCountry]) return explicitCountry;
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz.startsWith('Asia/Kolkata') || tz.startsWith('Asia/Calcutta')) return 'IN';
    if (tz.startsWith('Asia/Dubai')) return 'AE';
    const lang = (typeof navigator !== 'undefined' && navigator.language) || '';
    if (lang.endsWith('-IN')) return 'IN';
    if (lang.endsWith('-AE')) return 'AE';
  } catch {
    // ignore
  }
  return 'DEFAULT';
}
