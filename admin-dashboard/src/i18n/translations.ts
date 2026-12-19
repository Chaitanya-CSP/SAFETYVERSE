import type { Locale, ModuleReference } from '../types/domain';

export interface TranslationCatalog {
  appName: string;
  tagline: string;
  nav: {
    overview: string;
    workers: string;
    training: string;
    certificates: string;
    verify: string;
    analytics: string;
    auditLogs: string;
    settings: string;
    signOut: string;
    signIn: string;
  };
  status: {
    online: string;
    offline: string;
    apiConnected: string;
    apiUnreachable: string;
    pendingReview: string;
  };
  common: {
    skipToContent: string;
    search: string;
    filter: string;
    all: string;
    addWorker: string;
    exportCsv: string;
    cancel: string;
    save: string;
    close: string;
    refresh: string;
    noRecordsTitle: string;
    disclaimer: string;
    language: string;
  };
  overview: {
    title: string;
    subtitle: string;
    totalWorkers: string;
    activeWorkers: string;
    completedTraining: string;
    pendingTraining: string;
    passRate: string;
    expiringCerts: string;
    revokedCerts: string;
    trendTitle: string;
  };
}

export const TRANSLATIONS: Record<Locale, TranslationCatalog> = {
  en: {
    appName: 'SAFETYVERSE',
    tagline: 'Learn safely. Practise virtually. Work confidently.',
    nav: {
      overview: 'Overview',
      workers: 'Workers',
      training: 'Training Modules',
      certificates: 'Certificates',
      verify: 'QR Verifier',
      analytics: 'Analytics',
      auditLogs: 'Audit Logs',
      settings: 'Settings',
      signOut: 'Sign Out',
      signIn: 'Admin Sign In',
    },
    status: {
      online: 'Network Online',
      offline: 'Network Offline',
      apiConnected: 'API Connected',
      apiUnreachable: 'API Not Connected',
      pendingReview: 'Pending Review',
    },
    common: {
      skipToContent: 'Skip to main content',
      search: 'Search',
      filter: 'Filter',
      all: 'All',
      addWorker: 'Add Worker',
      exportCsv: 'Export CSV',
      cancel: 'Cancel',
      save: 'Save Record',
      close: 'Close',
      refresh: 'Refresh',
      noRecordsTitle: 'No live records available',
      disclaimer:
        'Virtual training supplements occupational safety education. It does not replace mandatory physical training, workplace authorization, competent supervision, or legally required certification.',
      language: 'Language',
    },
    overview: {
      title: 'Workforce Safety Overview',
      subtitle: 'Live compliance status derived strictly from database records.',
      totalWorkers: 'Total Workers',
      activeWorkers: 'Active Workers',
      completedTraining: 'Completed Training',
      pendingTraining: 'Pending Training',
      passRate: 'Pass Rate',
      expiringCerts: 'Expiring Certificates',
      revokedCerts: 'Revoked / Invalid',
      trendTitle: 'Monthly Training Completion Trends',
    },
  },
  hi: {
    appName: 'SAFETYVERSE',
    tagline: 'सुरक्षित रूप से सीखें। आभासी अभ्यास करें। विश्वास के साथ काम करें।',
    nav: {
      overview: 'सारांश',
      workers: 'कामगार',
      training: 'प्रशिक्षण मॉड्यूल',
      certificates: 'प्रमाण पत्र',
      verify: 'QR सत्यापन',
      analytics: 'विश्लेषण',
      auditLogs: 'ऑडिट लॉग',
      settings: 'सेटिंग्स',
      signOut: 'लॉग आउट',
      signIn: 'एडमिन लॉग इन',
    },
    status: {
      online: 'नेटवर्क ऑनलाइन',
      offline: 'नेटवर्क ऑफलाइन',
      apiConnected: 'API जुड़ा है',
      apiUnreachable: 'API उपलब्ध नहीं',
      pendingReview: 'समीक्षा लंबित',
    },
    common: {
      skipToContent: 'मुख्य सामग्री पर जाएं',
      search: 'खोजें',
      filter: 'फ़िल्टर',
      all: 'सभी',
      addWorker: 'कामगार जोड़ें',
      exportCsv: 'CSV निर्यात',
      cancel: 'रद्द करें',
      save: 'सहेजें',
      close: 'बंद करें',
      refresh: 'ताज़ा करें',
      noRecordsTitle: 'कोई लाइव रिकॉर्ड उपलब्ध नहीं है',
      disclaimer:
        'यह आभासी प्रशिक्षण केवल सुरक्षा शिक्षा का पूरक है। यह अनिवार्य भौतिक प्रशिक्षण, कार्यस्थल अनुमति, सक्षम पर्यवेक्षण या कानूनी रूप से आवश्यक प्रमाणन का विकल्प नहीं है।',
      language: 'भाषा',
    },
    overview: {
      title: 'कार्यबल सुरक्षा सारांश',
      subtitle: 'सीधे डेटाबेस रिकॉर्ड से प्राप्त वास्तविक अनुपालन स्थिति।',
      totalWorkers: 'कुल कामगार',
      activeWorkers: 'सक्रिय कामगार',
      completedTraining: 'पूर्ण प्रशिक्षण',
      pendingTraining: 'लंबित प्रशिक्षण',
      passRate: 'उत्तीर्ण दर',
      expiringCerts: 'समाप्त होने वाले प्रमाण पत्र',
      revokedCerts: 'निरस्त / अमान्य',
      trendTitle: 'मासिक प्रशिक्षण पूर्णता रुझान',
    },
  },
  sat: {
    appName: 'SAFETYVERSE',
    tagline: 'ᱨᱩᱠᱷᱤᱭᱟᱹ ᱛᱮ ᱪᱮᱫᱚᱜ ᱢᱮ᱾ ᱵᱷᱟᱨᱪᱩᱣᱟᱞ ᱦᱮᱣᱟ ᱢᱮ᱾',
    nav: {
      overview: 'ᱢᱩᱬ ᱧᱮᱞ',
      workers: 'ᱠᱟᱹᱢᱤᱭᱟᱹ ᱠᱚ',
      training: 'ᱥᱮᱪᱮᱫ ᱢᱚᱰᱭᱩᱞ',
      certificates: 'ᱥᱟᱨᱴᱤᱯᱷᱤᱠᱮᱴ',
      verify: 'QR ᱛᱚᱞᱟᱥ',
      analytics: 'ᱵᱤᱥᱞᱮᱥᱚᱱ',
      auditLogs: 'ᱚᱰᱤᱴ ᱞᱚᱜᱽ',
      settings: 'ᱥᱮᱴᱤᱝᱥ',
      signOut: 'ᱚᱰᱚᱠ',
      signIn: 'ᱮᱰᱢᱤᱱ ᱞᱚᱜᱽ ᱤᱱ',
    },
    status: {
      online: 'ᱱᱮᱴᱣᱚᱨᱠ ᱚᱱᱞᱟᱭᱤᱱ',
      offline: 'ᱱᱮᱴᱣᱚᱨᱠ ᱚᱯᱷᱞᱟᱭᱤᱱ',
      apiConnected: 'API ᱡᱚᱲᱟᱣ ᱢᱮᱱᱟᱜᱼᱟ',
      apiUnreachable: 'API ᱵᱟᱝ ᱡᱚᱲᱟᱣ ᱟᱠᱟᱱᱟ',
      pendingReview: 'ᱧᱮᱞ ᱵᱟᱹᱠᱤ',
    },
    common: {
      skipToContent: 'ᱢᱩᱬ ᱚᱱᱚᱞ ᱛᱮ ᱪᱟᱞᱟᱜ ᱢᱮ',
      search: 'ᱥᱮᱸᱫᱽᱨᱟ',
      filter: 'ᱯᱷᱤᱞᱴᱟᱨ',
      all: 'ᱡᱚᱛᱚ',
      addWorker: 'ᱠᱟᱹᱢᱤᱭᱟᱹ ᱡᱚᱲᱟᱣ',
      exportCsv: 'CSV ᱚᱰᱚᱠ',
      cancel: 'ᱵᱟᱹᱛᱤᱞ',
      save: 'ᱥᱟᱧᱪᱟᱣ',
      close: 'ᱵᱚᱸᱫᱽ',
      refresh: 'ᱱᱟᱣᱟ ᱛᱮ',
      noRecordsTitle: 'ᱱᱤᱛᱚᱜ ᱡᱟᱦᱟᱱ ᱨᱮᱠᱚᱨᱰ ᱵᱟᱹᱱᱩᱜᱼᱟ',
      disclaimer:
        'Virtual safety training supplements physical training; it does not replace mandatory site authorization or legally required certification. (Santali text pending certified reviewer approval.)',
      language: 'ᱯᱟᱹᱨᱥᱤ',
    },
    overview: {
      title: 'ᱠᱟᱹᱢᱤᱭᱟᱹ ᱨᱩᱠᱷᱤᱭᱟᱹ ᱧᱮᱞ',
      subtitle: 'Live database records only — Santali Ol Chiki labels pending linguistic & safety sign-off.',
      totalWorkers: 'ᱡᱚᱛᱚ ᱠᱟᱹᱢᱤᱭᱟᱹ',
      activeWorkers: 'ᱠᱟᱹᱢᱤ ᱨᱮ ᱢᱮᱱᱟᱜ ᱠᱚ',
      completedTraining: 'ᱯᱩᱨᱟᱹᱣ ᱥᱮᱪᱮᱫ',
      pendingTraining: 'ᱵᱟᱹᱠᱤ ᱥᱮᱪᱮᱫ',
      passRate: 'ᱯᱟᱥ ᱦᱟᱨ',
      expiringCerts: 'ᱢᱩᱪᱟᱹᱫᱚᱜ ᱠᱟᱱ ᱥᱟᱨᱴᱤᱯᱷᱤᱠᱮᱴ',
      revokedCerts: 'ᱵᱟᱹᱛᱤᱞ ᱥᱟᱨᱴᱤᱯᱷᱤᱠᱮᱴ',
      trendTitle: 'ᱪᱟᱸᱫᱚ ᱯᱤᱪᱷᱤ ᱥᱮᱪᱮᱫ ᱦᱟᱨ',
    },
  },
};

export const LOCALE_OPTIONS: Array<{ code: Locale; nativeLabel: string; note: string }> = [
  { code: 'en', nativeLabel: 'English', note: 'Inter · Primary' },
  { code: 'hi', nativeLabel: 'हिन्दी (Hindi)', note: 'Noto Sans Devanagari · Pending review' },
  { code: 'sat', nativeLabel: 'ᱥᱟᱱᱛᱟᱲᱤ (Santali)', note: 'Noto Sans Ol Chiki · Pending review' },
];

/**
 * Authoritative structural module metadata matching backend/migrations/0002_seed_reference_data.sql.
 * Contains ZERO fake worker stats or fabricated completion percentages.
 */
export const MANDATORY_MODULES: ModuleReference[] = [
  {
    code: 'FIRE_SAFETY_01',
    moduleNumber: 1,
    slug: 'fire-safety-evacuation',
    estimatedMinutes: 25,
    difficulty: 'standard',
    passingScorePct: 80,
    validityDays: 365,
    status: 'under_review',
    title: {
      en: 'Fire Safety & Emergency Evacuation',
      hi: 'अग्नि सुरक्षा एवं आपातकालीन निकासी',
      sat: 'ᱥᱮᱸᱜᱮᱞ ᱨᱩᱠᱷᱤᱭᱟᱹ ᱟᱨ ᱟᱯᱟᱛᱠᱟᱞ ᱚᱰᱚᱠ',
    },
    summary: {
      en: 'Hazard recognition, alarm activation, extinguisher class awareness (controlled training only), safe PPE selection, and emergency evacuation to assembly point.',
      hi: 'खतरे की पहचान, अलार्म सक्रिय करना, अग्निशामक वर्गों की समझ, उपयुक्त PPE चयन और सुरक्षित निकासी मार्ग।',
      sat: 'Pending certified Santali translation review before field release.',
    },
    objectives: [
      'Spot overloaded electrical points, flammable storage risks, and blocked exits.',
      'Locate manual call point, sound alarm, and initiate emergency reporting first.',
      'Match extinguisher categories safely without approaching uncontrolled fires.',
      'Follow marked evacuation routes (never lifts) to the assembly point.',
    ],
    criticalSafetyRules: [
      'Evacuation, alarm activation, and emergency reporting are always the primary actions.',
      'Never instruct or encourage workers to approach active or spreading fires.',
    ],
    translationGate: [
      { locale: 'en', scriptName: 'Latin', fontName: 'Inter', status: 'pending_review' },
      { locale: 'hi', scriptName: 'Devanagari', fontName: 'Noto Sans Devanagari', status: 'pending_review' },
      { locale: 'sat', scriptName: 'Ol Chiki', fontName: 'Noto Sans Ol Chiki', status: 'pending_review' },
    ],
  },
  {
    code: 'GAS_CONFINED_02',
    moduleNumber: 2,
    slug: 'gas-leak-confined-space',
    estimatedMinutes: 30,
    difficulty: 'advanced',
    passingScorePct: 80,
    validityDays: 365,
    status: 'under_review',
    title: {
      en: 'Gas Leak & Confined Space Safety',
      hi: 'गैस रिसाव एवं सीमित स्थान सुरक्षा',
      sat: 'ᱜᱮᱥ ᱞᱤᱠ ᱟᱨ ᱥᱤᱢᱤᱛ ᱡᱟᱭᱜᱟ ᱨᱩᱠᱷᱤᱭᱟᱹ',
    },
    summary: {
      en: 'Recognize warning indicators, interpret simulated 4-gas detector readings, enforce permit-to-work & LOTO isolation, and execute emergency reporting without untrained entry.',
      hi: 'चेतावनी संकेत, गैस डिटेक्टर रीडिंग की समझ, परमिट-टू-वर्क और आइसोलेशन नियम, तथा सुरक्षित आपातकालीन प्रतिक्रिया।',
      sat: 'Pending certified Santali translation review before field release.',
    },
    objectives: [
      'Identify confined-space hazards, signage, and odorless toxic gas risks.',
      'Interpret simulated O2 (19.5–23.5%), LEL (<10%), H2S, and CO detector alarms.',
      'Distinguish proper respiratory/retrieval equipment from inadequate dust masks.',
      'Verify permit-to-work, isolation (LOTO), ventilation, and professional rescue callout.',
    ],
    criticalSafetyRules: [
      'No permit, no calibrated atmospheric test, no entry.',
      'Never enter an unsafe confined space or attempt an untrained rescue.',
    ],
    translationGate: [
      { locale: 'en', scriptName: 'Latin', fontName: 'Inter', status: 'pending_review' },
      { locale: 'hi', scriptName: 'Devanagari', fontName: 'Noto Sans Devanagari', status: 'pending_review' },
      { locale: 'sat', scriptName: 'Ol Chiki', fontName: 'Noto Sans Ol Chiki', status: 'pending_review' },
    ],
  },
];
