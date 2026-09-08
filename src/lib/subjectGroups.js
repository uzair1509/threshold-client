/**
 * Static syllabus-code -> category map for the subject picker.
 *
 * TODO: New syllabuses from future scrapes default to an 'Other' category
 * until manually added here — check this file after any scraper run that
 * adds syllabuses.
 *
 * Literature is deliberately folded into Languages: eight syllabuses on
 * their own read as a stub group, and a student sitting e.g. 9695 is
 * already in the Languages headspace. Same call for the O Level/IGCSE
 * "Literature in English/Spanish" and "World Literature" syllabuses below.
 *
 * 2026-09-08: added the O Level/IGCSE codes (this map originally only
 * covered A Level, so all 138 of them were falling into 'Other'). Also
 * added 9013 (A Level Islamic Studies) — an existing gap unrelated to the
 * O Level/IGCSE rollout, found the same way (uncategorized -> 'Other').
 */

export const CATEGORIES = [
  'Sciences & Maths',
  'Languages',
  'Humanities & Social Science',
  'Arts & Technology',
  'Other',
]

const GROUP = {
  // --- Sciences & Maths ---
  '0580': 'Sciences & Maths', // Mathematics (IGCSE)
  '4024': 'Sciences & Maths', // Mathematics D
  '5070': 'Sciences & Maths', // Chemistry (O Level)
  '8291': 'Sciences & Maths', // Environmental Management
  '9231': 'Sciences & Maths', // Further Mathematics
  '9693': 'Sciences & Maths', // Marine Science
  '9700': 'Sciences & Maths', // Biology
  '9701': 'Sciences & Maths', // Chemistry
  '9702': 'Sciences & Maths', // Physics
  '9709': 'Sciences & Maths', // Mathematics
  '9990': 'Sciences & Maths', // Psychology

  // Sciences & Maths (O Level / IGCSE)
  '0444': 'Sciences & Maths', // IGCSE Mathematics
  '0600': 'Sciences & Maths', // IGCSE Agriculture
  '0606': 'Sciences & Maths', // IGCSE Additional Mathematics
  '0607': 'Sciences & Maths', // IGCSE Cambridge International Mathematics
  '0610': 'Sciences & Maths', // IGCSE Biology
  '0620': 'Sciences & Maths', // IGCSE Chemistry
  '0625': 'Sciences & Maths', // IGCSE Physics
  '0652': 'Sciences & Maths', // IGCSE Physical Science
  '0653': 'Sciences & Maths', // IGCSE Combined Science
  '0654': 'Sciences & Maths', // IGCSE Co-Ordinated Sciences
  '0680': 'Sciences & Maths', // IGCSE Environmental Management
  '0697': 'Sciences & Maths', // IGCSE Marine Science
  '0970': 'Sciences & Maths', // IGCSE Biology
  '0971': 'Sciences & Maths', // IGCSE Chemistry
  '0972': 'Sciences & Maths', // IGCSE Physics
  '0973': 'Sciences & Maths', // IGCSE Co-Ordinated Sciences
  '0980': 'Sciences & Maths', // IGCSE Mathematics
  '4037': 'Sciences & Maths', // O Level Additional Mathematics
  '4040': 'Sciences & Maths', // O Level Statistics
  '5014': 'Sciences & Maths', // O Level Environmental Management
  '5038': 'Sciences & Maths', // O Level Agriculture
  '5054': 'Sciences & Maths', // O Level Physics
  '5090': 'Sciences & Maths', // O Level Biology
  '5129': 'Sciences & Maths', // O Level Combined Science
  '5180': 'Sciences & Maths', // O Level Marine Science

  // --- Languages (incl. literature) ---
  '8022': 'Languages', // Spanish Language
  '8027': 'Languages', // German Language
  '8028': 'Languages', // French Language
  '8238': 'Languages', // Chinese Language
  '8281': 'Languages', // Japanese Language
  '8665': 'Languages', // First Language Spanish
  '8673': 'Languages', // Spanish Literature
  '8675': 'Languages', // Hindi Literature
  '8680': 'Languages', // Arabic Language
  '8681': 'Languages', // Chinese Language
  '8682': 'Languages', // French Language
  '8683': 'Languages', // German Language
  '8684': 'Languages', // Portuguese Language
  '8685': 'Languages', // Spanish Language
  '8686': 'Languages', // Urdu Language
  '8687': 'Languages', // Hindi Language
  '8689': 'Languages', // Tamil Language
  '8695': 'Languages', // Language and Literature in English
  '9093': 'Languages', // English Language
  '9676': 'Languages', // Urdu
  '9680': 'Languages', // Arabic
  '9686': 'Languages', // Urdu
  '9687': 'Languages', // Hindi
  '9689': 'Languages', // Tamil
  '9695': 'Languages', // Literature in English
  '9715': 'Languages', // Chinese
  '9716': 'Languages', // French
  '9717': 'Languages', // German
  '9718': 'Languages', // Portuguese
  '9719': 'Languages', // Spanish
  '9844': 'Languages', // Spanish Language and Literature
  '9868': 'Languages', // Chinese Language and Literature
  '9897': 'Languages', // German Language & Literature
  '9898': 'Languages', // French Language and Literature

  // Languages (O Level / IGCSE, incl. literature)
  '0262': 'Languages', // IGCSE Swahili
  '0408': 'Languages', // IGCSE World Literature
  '0427': 'Languages', // IGCSE Literature
  '0472': 'Languages', // IGCSE English
  '0474': 'Languages', // IGCSE Literature in Spanish
  '0475': 'Languages', // IGCSE Literature in English
  '0480': 'Languages', // IGCSE Latin
  '0488': 'Languages', // IGCSE Literature
  '0499': 'Languages', // IGCSE Sanskrit
  '0500': 'Languages', // IGCSE First Language English
  '0501': 'Languages', // IGCSE First Language French
  '0502': 'Languages', // IGCSE First Language Spanish
  '0504': 'Languages', // IGCSE First Language Portuguese
  '0505': 'Languages', // IGCSE First Language German
  '0508': 'Languages', // IGCSE First Language Arabic
  '0509': 'Languages', // IGCSE First Language Chinese
  '0510': 'Languages', // IGCSE English as a Second Language
  '0511': 'Languages', // IGCSE English as a Second Language
  '0513': 'Languages', // IGCSE First Language Turkish
  '0518': 'Languages', // IGCSE First Language Thai
  '0520': 'Languages', // IGCSE French
  '0523': 'Languages', // IGCSE Chinese as a Second Language
  '0524': 'Languages', // IGCSE First Language English
  '0525': 'Languages', // IGCSE German
  '0530': 'Languages', // IGCSE Spanish
  '0531': 'Languages', // IGCSE IsiZulu as a Second Language
  '0535': 'Languages', // IGCSE Italian
  '0538': 'Languages', // IGCSE Bahasa Indonesia
  '0539': 'Languages', // IGCSE Urdu as a Second Language
  '0544': 'Languages', // IGCSE Arabic
  '0546': 'Languages', // IGCSE Malay
  '0547': 'Languages', // IGCSE Mandarin Chinese
  '0548': 'Languages', // IGCSE Afrikaans - Second Language
  '0549': 'Languages', // IGCSE Hindi as a Second Language
  '0695': 'Languages', // IGCSE Vietnamese - First Language
  '0696': 'Languages', // IGCSE First Language Malay
  '0698': 'Languages', // IGCSE First Language Setswana
  '0772': 'Languages', // IGCSE English
  '0990': 'Languages', // IGCSE First Language English
  '0991': 'Languages', // IGCSE English as a Second Language
  '0992': 'Languages', // IGCSE Literature in English
  '0993': 'Languages', // IGCSE English as a Second Language
  '1120': 'Languages', // O Level English Language
  '1123': 'Languages', // O Level English Language
  '2010': 'Languages', // O Level Literature in English
  '3015': 'Languages', // O Level French
  '3158': 'Languages', // O Level Setswana
  '3180': 'Languages', // O Level Arabic
  '3204': 'Languages', // O Level Bengali
  '3205': 'Languages', // O Level Sinhala
  '3226': 'Languages', // O Level Tamil
  '3247': 'Languages', // O Level Urdu as a Second Language
  '3248': 'Languages', // O Level Second Language Urdu
  '7156': 'Languages', // IGCSE French
  '7159': 'Languages', // IGCSE German
  '7160': 'Languages', // IGCSE Spanish
  '7164': 'Languages', // IGCSE Italian
  '7180': 'Languages', // IGCSE Arabic
  '7184': 'Languages', // IGCSE First Language Arabic

  // --- Humanities & Social Science ---
  '8021': 'Humanities & Social Science', // English General Paper
  '8041': 'Humanities & Social Science', // Divinity
  '9084': 'Humanities & Social Science', // Law
  '9239': 'Humanities & Social Science', // Global Perspectives & Research
  '9274': 'Humanities & Social Science', // Classical Studies
  '9484': 'Humanities & Social Science', // Biblical Studies
  '9487': 'Humanities & Social Science', // Hinduism
  '9488': 'Humanities & Social Science', // Islamic Studies
  '9489': 'Humanities & Social Science', // History
  '9609': 'Humanities & Social Science', // Business
  '9694': 'Humanities & Social Science', // Thinking Skills
  '9696': 'Humanities & Social Science', // Geography
  '9699': 'Humanities & Social Science', // Sociology
  '9706': 'Humanities & Social Science', // Accounting
  '9708': 'Humanities & Social Science', // Economics
  '9980': 'Humanities & Social Science', // Cambridge International Project

  // Humanities & Social Science (O Level / IGCSE)
  '0409': 'Humanities & Social Science', // IGCSE American History
  '0448': 'Humanities & Social Science', // IGCSE Pakistan Studies
  '0450': 'Humanities & Social Science', // IGCSE Business Studies
  '0452': 'Humanities & Social Science', // IGCSE Accounting
  '0454': 'Humanities & Social Science', // IGCSE Enterprise
  '0455': 'Humanities & Social Science', // IGCSE Economics
  '0457': 'Humanities & Social Science', // IGCSE Global Perspectives
  '0460': 'Humanities & Social Science', // IGCSE Geography
  '0470': 'Humanities & Social Science', // IGCSE History
  '0490': 'Humanities & Social Science', // IGCSE Religious Studies
  '0493': 'Humanities & Social Science', // IGCSE Islamiyat
  '0495': 'Humanities & Social Science', // IGCSE Sociology
  '0976': 'Humanities & Social Science', // IGCSE Geography
  '0977': 'Humanities & Social Science', // IGCSE History
  '0985': 'Humanities & Social Science', // IGCSE Accounting
  '0986': 'Humanities & Social Science', // IGCSE Business Studies
  '0987': 'Humanities & Social Science', // IGCSE Economics
  '2035': 'Humanities & Social Science', // O Level Biblical Studies
  '2047': 'Humanities & Social Science', // O Level Islamic Religious Knowledge
  '2048': 'Humanities & Social Science', // O Level Religious Studies
  '2055': 'Humanities & Social Science', // O Level Hinduism
  '2058': 'Humanities & Social Science', // O Level Islamiyat
  '2059': 'Humanities & Social Science', // O Level Pakistan Studies
  '2068': 'Humanities & Social Science', // O Level Islamic Studies
  '2069': 'Humanities & Social Science', // O Level Global Perspectives
  '2147': 'Humanities & Social Science', // O Level History
  '2217': 'Humanities & Social Science', // O Level Geography
  '2251': 'Humanities & Social Science', // O Level Sociology
  '2281': 'Humanities & Social Science', // O Level Economics
  '7094': 'Humanities & Social Science', // O Level Bangladesh Studies
  '7100': 'Humanities & Social Science', // O Level Commerce
  '7115': 'Humanities & Social Science', // O Level Business Studies
  '7707': 'Humanities & Social Science', // O Level Accounting

  // Pre-existing gap, unrelated to the O Level/IGCSE rollout: this A Level
  // code was also falling into 'Other' before this change.
  '9013': 'Humanities & Social Science', // A Level Islamic Studies

  // --- Arts & Technology ---
  '2210': 'Arts & Technology', // Computer Science (O Level)
  '8386': 'Arts & Technology', // Sport & Physical Education
  '9395': 'Arts & Technology', // Travel and Tourism
  '9396': 'Arts & Technology', // Physical Education
  '9479': 'Arts & Technology', // Art & Design
  '9481': 'Arts & Technology', // Digital Media & Design
  '9482': 'Arts & Technology', // Drama
  '9483': 'Arts & Technology', // Music
  '9607': 'Arts & Technology', // Media Studies
  '9618': 'Arts & Technology', // Computer Science
  '9626': 'Arts & Technology', // Information Technology
  '9631': 'Arts & Technology', // Design and Textiles
  '9705': 'Arts & Technology', // Design and Technology

  // Arts & Technology (O Level / IGCSE)
  '0400': 'Arts & Technology', // IGCSE Art and Design
  '0410': 'Arts & Technology', // IGCSE Music
  '0411': 'Arts & Technology', // IGCSE Drama
  '0413': 'Arts & Technology', // IGCSE Physical Education
  '0417': 'Arts & Technology', // IGCSE Information and Communication Technology
  '0445': 'Arts & Technology', // IGCSE Design and Technology
  '0471': 'Arts & Technology', // IGCSE Travel and Tourism
  '0478': 'Arts & Technology', // IGCSE Computer Science
  '0648': 'Arts & Technology', // IGCSE Food and Nutrition
  '0978': 'Arts & Technology', // IGCSE Music
  '0979': 'Arts & Technology', // IGCSE Design and Technology
  '0983': 'Arts & Technology', // IGCSE Information and Communication Technology
  '0984': 'Arts & Technology', // IGCSE Computer Science
  '0989': 'Arts & Technology', // IGCSE Art and Design
  '0994': 'Arts & Technology', // IGCSE Drama
  '0995': 'Arts & Technology', // IGCSE Physical Education
  '6043': 'Arts & Technology', // O Level Design and Technology
  '6065': 'Arts & Technology', // O Level Food and Nutrition
  '6090': 'Arts & Technology', // O Level Art and Design
  '6130': 'Arts & Technology', // O Level Fashion and Textiles
  '7096': 'Arts & Technology', // O Level Travel & Tourism
}

/** Category for a syllabus code; unknown codes land in 'Other'. */
export function categoryFor(code) {
  return GROUP[String(code)] ?? 'Other'
}
