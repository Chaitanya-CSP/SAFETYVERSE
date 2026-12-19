import type { Locale } from '../types/domain';

export type QuestionType =
  | 'multiple_choice'
  | 'image_hazard_identification'
  | 'scenario_decision'
  | 'ppe_selection'
  | 'procedure_ordering'
  | 'true_false';

export type Competency = 'hazard_recognition' | 'ppe_selection' | 'procedure_sequencing';

export interface AssessmentQuestion {
  questionCode: string;
  competency: Competency;
  questionType: QuestionType;
  prompt: Record<Locale, string>;
  options: Array<{ id: string; text: Record<Locale, string> }>;
  correctOptionId?: string;
  correctOptionIds?: string[];
  correctOrderedIds?: string[];
  explanation: Record<Locale, string>;
}

export interface ModuleAssessmentBank {
  moduleCode: 'FIRE_SAFETY_01' | 'GAS_CONFINED_02';
  passingScorePct: number;
  questions: AssessmentQuestion[];
}

export const ASSESSMENT_BANKS: Record<'FIRE_SAFETY_01' | 'GAS_CONFINED_02', ModuleAssessmentBank> = {
  FIRE_SAFETY_01: {
    moduleCode: 'FIRE_SAFETY_01',
    passingScorePct: 80,
    questions: [
      {
        questionCode: 'FS_Q1_HAZARD_IMG',
        competency: 'hazard_recognition',
        questionType: 'image_hazard_identification',
        prompt: {
          en: 'Which condition in the workshop bay creates an immediate fire egress hazard?',
          hi: 'कार्यशाला में कौन-सी स्थिति तत्काल आग निकासी खतरा पैदा करती है?',
          sat: 'ᱠᱟᱹᱢᱤ ᱡᱟᱭᱜᱟ ᱨᱮ ᱚᱠᱟ ᱦᱟᱞᱚᱛ ᱛᱮ ᱥᱮᱸᱜᱮᱞ ᱚᱰᱚᱠ ᱰᱟᱦᱟᱨ ᱨᱮ ᱵᱤᱯᱚᱫᱽ ᱦᱩᱭᱩᱜᱼᱟ?',
        },
        options: [
          {
            id: 'opt_blocked_exit',
            text: {
              en: 'Pallets stacked in front of the illuminated emergency exit door',
              hi: 'आपातकालीन निकास द्वार के सामने रखे हुए पैलेट',
              sat: 'ᱚᱰᱚᱠ ᱫᱩᱣᱟᱹᱨ ᱥᱟᱢᱟᱝ ᱨᱮ ᱫᱚᱦᱚ ᱟᱠᱟᱱ ᱥᱟᱢᱟᱱ',
            },
          },
          {
            id: 'opt_clear_aisle',
            text: {
              en: 'Marked yellow walkway kept clear of tools',
              hi: 'औजारों से मुक्त पीला पैदल मार्ग',
              sat: 'ᱥᱟᱯᱷᱟ ᱛᱟᱲᱟᱢ ᱰᱟᱦᱟᱨ',
            },
          },
          {
            id: 'opt_mounted_ext',
            text: {
              en: 'Wall-mounted CO2 extinguisher with intact seal',
              hi: 'दीवार पर लगा सील सुरक्षित CO2 अग्निशामक',
              sat: 'ᱵᱷᱤᱛ ᱨᱮ ᱞᱟᱜᱟᱣ ᱟᱠᱟᱱ CO2 ᱥᱤᱞᱤᱱᱰᱟᱨ',
            },
          },
        ],
        correctOptionId: 'opt_blocked_exit',
        explanation: {
          en: 'Emergency exits and routes must remain unobstructed at all times so workers can evacuate rapidly.',
          hi: 'आपातकालीन निकास और मार्ग हमेशा अवरोध-मुक्त रहने चाहिए ताकि सभी सुरक्षित निकल सकें।',
          sat: 'ᱚᱰᱚᱠ ᱫᱩᱣᱟᱹᱨ ᱫᱚ ᱡᱟᱣᱜᱮ ᱥᱟᱯᱷᱟ ᱛᱟᱦᱮᱸᱱ ᱞᱟᱹᱠᱛᱤ ᱠᱟᱱᱟ᱾',
        },
      },
      {
        questionCode: 'FS_Q2_PPE_SELECT',
        competency: 'ppe_selection',
        questionType: 'ppe_selection',
        prompt: {
          en: 'Select ALL standard PPE items appropriate for safe workplace evacuation readiness (do NOT select ineffective items):',
          hi: 'सुरक्षित निकासी तैयारी के लिए उपयुक्त सभी मानक PPE चुनें (अप्रभावी वस्तुएं न चुनें):',
          sat: 'ᱨᱩᱠᱷᱤᱭᱟᱹ ᱚᱰᱚᱠ ᱞᱟᱹᱜᱤᱫ ᱡᱚᱛᱚ ᱥᱟᱹᱦᱤ PPE ᱵᱟᱪᱷᱟᱣ ᱢᱮ:',
        },
        options: [
          { id: 'ppe_helmet', text: { en: 'Safety Helmet', hi: 'सुरक्षा हेलमेट', sat: 'ᱥᱮᱯᱷᱴᱤ ᱦᱮᱞᱢᱮᱴ' } },
          { id: 'ppe_shoes', text: { en: 'Safety Shoes', hi: 'सुरक्षा जूते', sat: 'ᱥᱮᱯᱷᱴᱤ ᱡᱩᱛᱟᱹ' } },
          { id: 'ppe_high_vis', text: { en: 'High-Visibility Vest', hi: 'हाई-विज़ जैकेट', sat: 'ᱦᱟᱭ-ᱵᱷᱤᱡᱽ ᱡᱮᱠᱮᱴ' } },
          { id: 'ppe_dust_mask', text: { en: 'Paper Dust Mask (for smoke)', hi: 'कागज का धूल मास्क', sat: 'ᱫᱷᱩᱲᱤ ᱢᱟᱥᱠ' } },
        ],
        correctOptionIds: ['ppe_helmet', 'ppe_shoes', 'ppe_high_vis'],
        explanation: {
          en: 'A paper dust mask does not filter toxic fire gases or smoke; wear helmet, safety shoes, and high-visibility vest and evacuate immediately.',
          hi: 'कागज का धूल मास्क जहरीले धुएं से नहीं बचाता; हेलमेट, सुरक्षा जूते और हाई-विज़ जैकेट पहनकर तुरंत बाहर निकलें।',
          sat: 'ᱫᱷᱩᱲᱤ ᱢᱟᱥᱠ ᱫᱚ ᱥᱮᱸᱜᱮᱞ ᱫᱷᱩᱸᱣᱟᱹ ᱠᱷᱚᱱ ᱵᱟᱭ ᱵᱟᱧᱪᱟᱣᱟ᱾',
        },
      },
      {
        questionCode: 'FS_Q3_EXTINGUISHER_MCQ',
        competency: 'hazard_recognition',
        questionType: 'multiple_choice',
        prompt: {
          en: 'Which extinguisher should NEVER be used on a live electrical panel fire?',
          hi: 'जीवित बिजली पैनल की आग पर किस अग्निशामक का उपयोग कभी नहीं करना चाहिए?',
          sat: 'ᱵᱤᱡᱽᱞᱤ ᱯᱮᱱᱮᱞ ᱥᱮᱸᱜᱮᱞ ᱨᱮ ᱚᱠᱟ ᱤᱬᱤᱡ ᱡᱤᱱᱤᱥ ᱵᱟᱝ ᱵᱮᱵᱷᱟᱨᱚᱜᱼᱟ?',
        },
        options: [
          { id: 'ext_water', text: { en: 'Water extinguisher (Class A)', hi: 'पानी वाला अग्निशामक (Class A)', sat: 'ᱫᱟᱜ ᱤᱬᱤᱡ (Class A)' } },
          { id: 'ext_co2', text: { en: 'CO2 extinguisher', hi: 'CO2 अग्निशामक', sat: 'CO2 ᱤᱬᱤᱡ' } },
          { id: 'ext_dcp', text: { en: 'ABC Dry Chemical Powder', hi: 'ABC ड्राई केमिकल पाउडर', sat: 'ABC ᱯᱟᱣᱰᱟᱨ' } },
        ],
        correctOptionId: 'ext_water',
        explanation: {
          en: 'Water conducts electricity and can electrocute the operator. Isolate power if safe and use CO2 or ABC powder only on small controlled fires.',
          hi: 'पानी बिजली का सुचालक है और करंट लग सकता है। सुरक्षित हो तो बिजली बंद करें और केवल छोटी आग पर CO2/ABC उपयोग करें।',
          sat: 'ᱫᱟᱜ ᱛᱮ ᱵᱤᱡᱽᱞᱤ ᱥᱚᱠ ᱞᱟᱜᱟᱣ ᱫᱟᱲᱮᱭᱟᱜᱼᱟ᱾',
        },
      },
      {
        questionCode: 'FS_Q4_SCENARIO_SPREADING',
        competency: 'procedure_sequencing',
        questionType: 'scenario_decision',
        prompt: {
          en: 'A fire in a solvent storage rack is spreading rapidly and filling the bay with dark smoke. What is your primary action?',
          hi: 'सॉल्वेंट रैक में आग तेजी से फैल रही है और काला धुआं भर रहा है। आपकी पहली कार्रवाई क्या होगी?',
          sat: 'ᱥᱮᱸᱜᱮᱞ ᱞᱚᱜᱚᱱ ᱯᱟᱥᱱᱟᱣᱜ ᱠᱟᱱᱟ ᱟᱨ ᱫᱷᱩᱸᱣᱟᱹ ᱯᱮᱨᱮᱡ ᱟᱠᱟᱱᱟ᱾ ᱯᱩᱭᱞᱩ ᱪᱮᱫ ᱮᱢ ᱪᱤᱠᱟᱹᱭᱟ?',
        },
        options: [
          {
            id: 'act_evacuate',
            text: {
              en: 'Activate the fire alarm, alert coworkers, and evacuate immediately to the assembly point',
              hi: 'फायर अलार्म बजाएं, साथियों को सचेत करें और तुरंत असेंबली पॉइंट की ओर निकलें',
              sat: 'ᱟᱞᱟᱨᱢ ᱵᱟᱡᱟᱣ ᱠᱟᱛᱮ ᱞᱚᱜᱚᱱ ᱟᱥᱮᱢᱵᱞᱤ ᱯᱚᱭᱮᱱᱴ ᱛᱮ ᱚᱰᱚᱠᱚᱜ ᱢᱮ',
            },
          },
          {
            id: 'act_approach',
            text: {
              en: 'Walk closer into the smoke to try fighting it alone',
              hi: 'धुएं के पास जाकर अकेले आग बुझाने की कोशिश करें',
              sat: 'ᱫᱷᱩᱸᱣᱟᱹ ᱥᱩᱨ ᱥᱮᱱ ᱠᱟᱛᱮ ᱮᱠᱞᱟ ᱤᱬᱤᱡ ᱨᱮᱱᱟᱜ ᱠᱩᱨᱩᱢᱩᱴᱩ',
            },
          },
          {
            id: 'act_lift',
            text: {
              en: 'Take the cargo lift to the ground floor',
              hi: 'नीचे जाने के लिए लिफ्ट का उपयोग करें',
              sat: 'ᱞᱤᱯᱷᱴ ᱛᱮ ᱞᱟᱛᱟᱨ ᱥᱮᱱᱚᱜ ᱢᱮ',
            },
          },
        ],
        correctOptionId: 'act_evacuate',
        explanation: {
          en: 'Never approach spreading fires or use lifts during a fire. Sound the alarm and evacuate via clear stairs/exits.',
          hi: 'फैलती आग के पास न जाएं और लिफ्ट का उपयोग न करें। अलार्म बजाकर सुरक्षित मार्ग से बाहर निकलें।',
          sat: 'ᱯᱟᱥᱱᱟᱣᱜ ᱥᱮᱸᱜᱮᱞ ᱥᱩᱨ ᱟᱞᱚᱢ ᱥᱮᱱᱚᱜᱼᱟ ᱟᱨ ᱞᱤᱯᱷᱴ ᱟᱞᱚᱢ ᱵᱮᱵᱷᱟᱨᱟ᱾',
        },
      },
      {
        questionCode: 'FS_Q5_ORDER_EVAC',
        competency: 'procedure_sequencing',
        questionType: 'procedure_ordering',
        prompt: {
          en: 'Arrange the emergency fire response steps in the safest order (use Up / Down buttons):',
          hi: 'आपातकालीन अग्नि प्रतिक्रिया चरणों को सही क्रम में लगाएं (ऊपर / नीचे बटन का उपयोग करें):',
          sat: 'ᱥᱮᱸᱜᱮᱞ ᱟᱯᱟᱛᱠᱟᱞ ᱠᱟᱹᱢᱤ ᱦᱚᱨᱟ ᱥᱟᱹᱦᱤ ᱛᱷᱟᱨ ᱨᱮ ᱥᱟᱡᱟᱣ ᱢᱮ:',
        },
        options: [
          { id: 'step_exit', text: { en: 'Evacuate via nearest clear exit (no lifts)', hi: 'नज़दीकी खुले मार्ग से निकलें (लिफ्ट नहीं)', sat: 'ᱥᱟᱯᱷᱟ ᱚᱰᱚᱠ ᱰᱟᱦᱟᱨ ᱛᱮ ᱚᱰᱚᱠᱚᱜ ᱢᱮ' } },
          { id: 'step_alarm', text: { en: 'Activate manual call point alarm', hi: 'मैनुअल कॉल पॉइंट अलार्म दबाएं', sat: 'ᱟᱞᱟᱨᱢ ᱵᱟᱡᱟᱣ ᱢᱮ' } },
          { id: 'step_assembly', text: { en: 'Report to assembly point for headcount', hi: 'गिनती के लिए असेंबली पॉइंट पहुंचें', sat: 'ᱟᱥᱮᱢᱵᱞᱤ ᱯᱚᱭᱮᱱᱴ ᱨᱮ ᱥᱮᱴᱮᱨᱚᱜ ᱢᱮ' } },
          { id: 'step_report', text: { en: 'Notify supervisor / emergency team', hi: 'पर्यवेक्षक / आपात दल को सूचित करें', sat: 'ᱥᱩᱯᱟᱨᱵᱷᱟᱭᱡᱟᱨ ᱞᱟᱹᱭ ᱟᱭ ᱢᱮ' } },
        ],
        correctOrderedIds: ['step_alarm', 'step_report', 'step_exit', 'step_assembly'],
        explanation: {
          en: 'Raise the alarm first, notify emergency contacts, evacuate safely without lifts, and complete headcount at the assembly point.',
          hi: 'पहले अलार्म बजाएं, फिर सूचित करें, बिना लिफ्ट के बाहर निकलें और असेंबली पॉइंट पर गिनती कराएं।',
          sat: 'ᱯᱩᱭᱞᱩ ᱟᱞᱟᱨᱢ ᱵᱟᱡᱟᱣ ᱢᱮ, ᱚᱱᱟ ᱛᱟᱭᱚᱢ ᱥᱟᱯᱷᱟ ᱰᱟᱦᱟᱨ ᱛᱮ ᱟᱥᱮᱢᱵᱞᱤ ᱯᱚᱭᱮᱱᱴ ᱥᱮᱱᱚᱜ ᱢᱮ᱾',
        },
      },
      {
        questionCode: 'FS_Q6_TF_LIFT',
        competency: 'procedure_sequencing',
        questionType: 'true_false',
        prompt: {
          en: 'True or False: It is safe to use an elevator/lift during a fire alarm if no smoke is visible in the hallway.',
          hi: 'सही या गलत: यदि गलियारे में धुआं नहीं दिख रहा हो तो फायर अलार्म के दौरान लिफ्ट का उपयोग सुरक्षित है।',
          sat: 'ᱥᱟᱹᱨᱤ ᱥᱮ ᱮᱲᱮ: ᱫᱷᱩᱸᱣᱟᱹ ᱵᱟᱝ ᱧᱮᱞᱚᱜ ᱠᱷᱟᱱ ᱥᱮᱸᱜᱮᱞ ᱚᱠᱛᱚ ᱞᱤᱯᱷᱴ ᱵᱮᱵᱷᱟᱨ ᱜᱟᱱᱚᱜᱼᱟ᱾',
        },
        options: [
          { id: 'true', text: { en: 'True', hi: 'सही', sat: 'ᱥᱟᱹᱨᱤ' } },
          { id: 'false', text: { en: 'False', hi: 'गलत', sat: 'ᱮᱲᱮ' } },
        ],
        correctOptionId: 'false',
        explanation: {
          en: 'False. Power failures or smoke-filled shafts can trap occupants inside lifts during a fire.',
          hi: 'गलत। आग के दौरान बिजली कटने या धुआं भरने से लिफ्ट में फंसने का गंभीर खतरा रहता है।',
          sat: 'ᱮᱲᱮ᱾ ᱥᱮᱸᱜᱮᱞ ᱚᱠᱛᱚ ᱵᱤᱡᱽᱞᱤ ᱵᱚᱸᱫᱽ ᱞᱮᱱᱠᱷᱟᱱ ᱞᱤᱯᱷᱴ ᱨᱮ ᱯᱷᱟᱥᱟᱣ ᱨᱮᱱᱟᱜ ᱵᱤᱯᱚᱫᱽ ᱛᱟᱦᱮᱸᱱᱟ᱾',
        },
      },
    ],
  },
  GAS_CONFINED_02: {
    moduleCode: 'GAS_CONFINED_02',
    passingScorePct: 80,
    questions: [
      {
        questionCode: 'GC_Q1_HAZARD_ODORLESS',
        competency: 'hazard_recognition',
        questionType: 'true_false',
        prompt: {
          en: 'True or False: If you cannot smell any gas outside a confined space, the air inside is safe to breathe without testing.',
          hi: 'सही या गलत: यदि सीमित स्थान के बाहर कोई गंध नहीं आ रही है, तो बिना जांच के अंदर की हवा सुरक्षित है।',
          sat: 'ᱥᱟᱹᱨᱤ ᱥᱮ ᱮᱲᱮ: ᱡᱩᱫᱤ ᱡᱟᱦᱟᱱ ᱥᱚ ᱵᱟᱝ ᱵᱩᱡᱷᱟᱹᱣᱜ ᱠᱟᱱᱟ, ᱛᱚᱵᱮ ᱴᱮᱥᱴ ᱵᱮᱜᱚᱨ ᱵᱷᱤᱛᱨᱤ ᱦᱚᱭ ᱨᱩᱠᱷᱤᱭᱟᱹ ᱜᱮᱭᱟ᱾',
        },
        options: [
          { id: 'true', text: { en: 'True', hi: 'सही', sat: 'ᱥᱟᱹᱨᱤ' } },
          { id: 'false', text: { en: 'False', hi: 'गलत', sat: 'ᱮᱲᱮ' } },
        ],
        correctOptionId: 'false',
        explanation: {
          en: 'False. Oxygen deficiency and lethal gases such as Carbon Monoxide (CO) are completely odorless. Calibrated atmospheric testing is mandatory.',
          hi: 'गलत। ऑक्सीजन की कमी और कार्बन मोनोऑक्साइड (CO) जैसी घातक गैसें गंधहीन होती हैं। कैलिब्रेटेड गैस जांच अनिवार्य है।',
          sat: 'ᱮᱲᱮ᱾ ᱚᱠᱥᱤᱡᱮᱱ ᱠᱚᱢ ᱟᱨ CO ᱞᱮᱠᱟᱱ ᱜᱮᱥ ᱨᱮ ᱥᱚ ᱵᱟᱝ ᱛᱟᱦᱮᱸᱱᱟ᱾',
        },
      },
      {
        questionCode: 'GC_Q2_DETECTOR_READING',
        competency: 'hazard_recognition',
        questionType: 'image_hazard_identification',
        prompt: {
          en: 'A 4-gas detector reads O2: 18.1%, LEL: 14%, H2S: 0 ppm, CO: 5 ppm. What does this indicate?',
          hi: '4-गैस डिटेक्टर दिखाता है O2: 18.1%, LEL: 14%, H2S: 0 ppm, CO: 5 ppm। यह क्या दर्शाता है?',
          sat: '4-ᱜᱮᱥ ᱰᱤᱴᱮᱠᱴᱚᱨ ᱨᱮ O2: 18.1%, LEL: 14% ᱩᱫᱩᱜ ᱮᱫᱟᱭ᱾ ᱱᱚᱣᱟ ᱨᱮᱱᱟᱜ ᱢᱮᱱᱮᱛ ᱪᱮᱫ?',
        },
        options: [
          {
            id: 'gd_unsafe',
            text: {
              en: 'Unsafe atmosphere (oxygen deficient AND flammable gas alarm) — DO NOT ENTER',
              hi: 'असुरक्षित वातावरण (ऑक्सीजन की कमी और ज्वलनशील गैस अलार्म) — प्रवेश न करें',
              sat: 'ᱵᱟᱝ ᱨᱩᱠᱷᱤᱭᱟᱹ ᱦᱟᱞᱚᱛ (O2 ᱠᱚᱢ ᱟᱨ LEL ᱟᱞᱟᱨᱢ) — ᱟᱞᱚᱢ ᱵᱚᱞᱚᱱᱟ',
            },
          },
          {
            id: 'gd_safe',
            text: {
              en: 'Safe for brief entry under 5 minutes',
              hi: '5 मिनट से कम समय के लिए प्रवेश सुरक्षित है',
              sat: '5 ᱴᱤᱲᱤᱡ ᱞᱟᱹᱜᱤᱫ ᱵᱚᱞᱚᱱ ᱨᱩᱠᱷᱤᱭᱟᱹ ᱜᱮᱭᱟ',
            },
          },
        ],
        correctOptionId: 'gd_unsafe',
        explanation: {
          en: 'Safe oxygen is 19.5%–23.5% and LEL must remain below 10%. Both thresholds are violated, so entry is strictly prohibited.',
          hi: 'सुरक्षित ऑक्सीजन 19.5%–23.5% है और LEL 10% से कम होना चाहिए। दोनों सीमाएं पार हैं, इसलिए प्रवेश वर्जित है।',
          sat: 'O2 19.5% ᱠᱷᱚᱱ ᱠᱚᱢ ᱟᱨ LEL 10% ᱠᱷᱚᱱ ᱵᱟᱹᱲᱛᱤ ᱜᱮᱭᱟ, ᱚᱱᱟᱛᱮ ᱵᱚᱞᱚᱱ ᱢᱟᱱᱟ ᱜᱮᱭᱟ᱾',
        },
      },
      {
        questionCode: 'GC_Q3_PPE_SELECT',
        competency: 'ppe_selection',
        questionType: 'ppe_selection',
        prompt: {
          en: 'Select ALL required monitoring and protective equipment for confined-space operations:',
          hi: 'सीमित स्थान कार्य के लिए आवश्यक सभी निगरानी और सुरक्षा उपकरण चुनें:',
          sat: 'ᱥᱤᱢᱤᱛ ᱡᱟᱭᱜᱟ ᱠᱟᱹᱢᱤ ᱞᱟᱹᱜᱤᱫ ᱞᱟᱹᱠᱛᱤ ᱟᱱᱟᱜ PPE ᱟᱨ ᱡᱤᱱᱤᱥ ᱵᱟᱪᱷᱟᱣ ᱢᱮ:',
        },
        options: [
          { id: 'ppe_4gas', text: { en: 'Calibrated 4-Gas Monitor', hi: 'कैलिब्रेटेड 4-गैस मॉनिटर', sat: '4-ᱜᱮᱥ ᱢᱚᱱᱤᱴᱟᱨ' } },
          { id: 'ppe_scba', text: { en: 'SCBA / Supplied-Air Respirator', hi: 'SCBA / सप्लाइड-एयर श्वसन यंत्र', sat: 'SCBA ᱥᱟᱦᱮᱫ ᱡᱤᱱᱤᱥ' } },
          { id: 'ppe_harness', text: { en: 'Full-Body Harness & Retrieval Line', hi: 'फुल-बॉडी हार्नेस और रिट्रीवल लाइन', sat: 'ᱯᱷᱩᱞ-ᱵᱚᱰᱤ ᱦᱟᱨᱱᱮᱥ' } },
          { id: 'ppe_dust_mask', text: { en: 'Cloth / Dust Mask', hi: 'कपड़े / धूल का मास्क', sat: 'ᱫᱷᱩᱲᱤ ᱢᱟᱥᱠ' } },
        ],
        correctOptionIds: ['ppe_4gas', 'ppe_scba', 'ppe_harness'],
        explanation: {
          en: 'Cloth or dust masks offer zero protection against toxic gases or oxygen deficiency.',
          hi: 'कपड़े या धूल के मास्क जहरीली गैस या ऑक्सीजन की कमी से कोई सुरक्षा नहीं देते।',
          sat: 'ᱫᱷᱩᱲᱤ ᱢᱟᱥᱠ ᱫᱚ ᱜᱮᱥ ᱥᱮ ᱚᱠᱥᱤᱡᱮᱱ ᱠᱚᱢ ᱠᱷᱚᱱ ᱵᱟᱭ ᱵᱟᱧᱪᱟᱣᱟ᱾',
        },
      },
      {
        questionCode: 'GC_Q4_RESCUE_SCENARIO',
        competency: 'procedure_sequencing',
        questionType: 'scenario_decision',
        prompt: {
          en: 'A coworker collapses inside a storage tank with an active gas alarm. You do not have SCBA or rescue training. What must you do?',
          hi: 'गैस अलार्म के बीच एक सहकर्मी टैंक के अंदर गिर गया है। आपके पास SCBA या बचाव प्रशिक्षण नहीं है। आपको क्या करना चाहिए?',
          sat: 'ᱜᱮᱥ ᱟᱞᱟᱨᱢ ᱛᱟᱞᱟ ᱨᱮ ᱢᱤᱫ ᱥᱟᱶᱛᱮᱱᱤᱡ ᱴᱮᱸᱠ ᱵᱷᱤᱛᱨᱤ ᱨᱮ ᱧᱩᱨ ᱟᱠᱟᱱᱟ᱾ ᱟᱢ ᱴᱷᱮᱱ SCBA ᱵᱟᱹᱱᱩᱜᱼᱟ᱾ ᱪᱮᱫ ᱮᱢ ᱪᱤᱠᱟᱹᱭᱟ?',
        },
        options: [
          {
            id: 'res_call_trained',
            text: {
              en: 'Stay outside, raise the emergency alarm, cordon off the area, and call the trained rescue team',
              hi: 'बाहर रहें, आपातकालीन अलार्म बजाएं, क्षेत्र घेरें और प्रशिक्षित बचाव दल को बुलाएं',
              sat: 'ᱵᱟᱦᱨᱮ ᱛᱟᱦᱮᱸᱱ ᱢᱮ, ᱟᱞᱟᱨᱢ ᱵᱟᱡᱟᱣ ᱢᱮ ᱟᱨ ᱴᱨᱮᱱᱰ ᱨᱮᱥᱠᱭᱩ ᱫᱚᱞ ᱦᱚᱦᱚ ᱠᱚᱢᱮ',
            },
          },
          {
            id: 'res_hold_breath',
            text: {
              en: 'Hold your breath and climb inside quickly to pull them out',
              hi: 'सांस रोककर जल्दी से अंदर जाएं और उन्हें बाहर खींचें',
              sat: 'ᱥᱟᱦᱮᱫ ᱛᱷᱤᱨ ᱠᱟᱛᱮ ᱞᱚᱜᱚᱱ ᱵᱷᱤᱛᱨᱤ ᱛᱮ ᱵᱚᱞᱚᱱ ᱢᱮ',
            },
          },
        ],
        correctOptionId: 'res_call_trained',
        explanation: {
          en: 'Never enter an unsafe confined space for an untrained rescue; untrained rescuers frequently become additional fatalities.',
          hi: 'बिना प्रशिक्षण बचाव के लिए असुरक्षित सीमित स्थान में कभी न जाएं; इससे बचावकर्मी भी जान गंवा सकते हैं।',
          sat: 'ᱵᱟᱝ ᱥᱮᱪᱮᱫ ᱛᱮ ᱵᱟᱧᱪᱟᱣ ᱞᱟᱹᱜᱤᱫ ᱵᱷᱤᱛᱨᱤ ᱟᱞᱚᱢ ᱵᱚᱞᱚᱱᱟ᱾',
        },
      },
      {
        questionCode: 'GC_Q5_PERMIT_ORDER',
        competency: 'procedure_sequencing',
        questionType: 'procedure_ordering',
        prompt: {
          en: 'Order the mandatory steps BEFORE any authorized confined-space entry (use Up / Down buttons):',
          hi: 'किसी भी अधिकृत सीमित स्थान प्रवेश से पहले अनिवार्य चरणों को क्रम से लगाएं:',
          sat: 'ᱥᱤᱢᱤᱛ ᱡᱟᱭᱜᱟ ᱨᱮ ᱵᱚᱞᱚᱱ ᱞᱟᱦᱟ ᱱᱤᱭᱚᱢ ᱠᱚ ᱛᱷᱟᱨ ᱛᱮ ᱥᱟᱡᱟᱣ ᱢᱮ:',
        },
        options: [
          { id: 'gc_test', text: { en: 'Conduct calibrated atmospheric testing', hi: 'कैलिब्रेटेड गैस जांच करें', sat: 'ᱜᱮᱥ ᱴᱮᱥᱴ ᱠᱚᱨᱟᱣ ᱢᱮ' } },
          { id: 'gc_loto', text: { en: 'Isolate energy & lines (LOTO)', hi: 'ऊर्जा और पाइपलाइन आइसोलेट करें (LOTO)', sat: 'ᱞᱟᱭᱤᱱ ᱟᱨ ᱵᱤᱡᱽᱞᱤ ᱵᱚᱸᱫᱽ (LOTO)' } },
          { id: 'gc_permit', text: { en: 'Verify signed Permit-to-Work & standby attendant', hi: 'हस्ताक्षरित परमिट-टू-वर्क और अटेंडेंट सत्यापित करें', sat: 'ᱯᱟᱨᱢᱤᱴ ᱟᱨ ᱟᱴᱮᱱᱰᱮᱱᱴ ᱧᱮᱞ ᱢᱮ' } },
          { id: 'gc_vent', text: { en: 'Ventilate the confined space', hi: 'सीमित स्थान को वेंटिलेट करें', sat: 'ᱦᱚᱭ ᱥᱟᱯᱷᱟ ᱪᱟᱞᱟᱣ ᱢᱮ' } },
        ],
        correctOrderedIds: ['gc_loto', 'gc_vent', 'gc_test', 'gc_permit'],
        explanation: {
          en: 'Isolate hazards (LOTO), ventilate, test atmosphere with a calibrated monitor, and verify the signed permit and standby attendant before entry.',
          hi: 'खतरों को आइसोलेट करें, हवा चलाएं, गैस जांच करें और प्रवेश से पहले हस्ताक्षरित परमिट व अटेंडेंट सुनिश्चित करें।',
          sat: 'LOTO, ᱦᱚᱭ ᱥᱟᱯᱷᱟ, ᱜᱮᱥ ᱴᱮᱥᱴ ᱟᱨ ᱥᱟᱹᱦᱤ ᱯᱟᱨᱢᱤᱴ ᱛᱟᱭᱚᱢ ᱜᱮ ᱵᱚᱞᱚᱱ ᱜᱟᱱᱚᱜᱼᱟ᱾',
        },
      },
    ],
  },
};
