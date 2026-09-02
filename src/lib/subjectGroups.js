/**
 * Static syllabus-code -> category map for the subject picker.
 *
 * TODO: New syllabuses from future scrapes default to an 'Other' category
 * until manually added here — check this file after any scraper run that
 * adds syllabuses.
 *
 * Literature is deliberately folded into Languages: eight syllabuses on
 * their own read as a stub group, and a student sitting e.g. 9695 is
 * already in the Languages headspace.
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
}

/** Category for a syllabus code; unknown codes land in 'Other'. */
export function categoryFor(code) {
  return GROUP[String(code)] ?? 'Other'
}
