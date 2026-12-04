/**
 * The icons and colors a project can have. Icons are 20×20 line drawings: each `d` is drawn with a
 * 1.5 stroke in the project's color. The id is what the API stores, so never rename one.
 */
export interface ProjectIconOption {
  id: string;
  label: string;
  /** Extra words the icon search matches, besides the label. */
  keywords: string;
  d: string;
}

export interface ProjectColorOption {
  value: string;
  label: string;
}

/** Picked by default for a new project. */
export const DEFAULT_PROJECT_ICON = 'folder';

/** Shown for a project saved before icons existed (icon is null). */
export const FALLBACK_PROJECT_ICON = 'folder';

export const PROJECT_ICONS: readonly ProjectIconOption[] = [
  {
    id: 'pen',
    label: 'Pen',
    keywords: 'pencil edit write draft',
    d: 'M13.5 3.5a1.4 1.4 0 0 1 2 0l1 1a1.4 1.4 0 0 1 0 2L7 16l-3.5 1 1-3.5 9-10ZM12 5l3 3',
  },
  {
    id: 'hash',
    label: 'Hash',
    keywords: 'number tag channel',
    d: 'M8 3 6 17M14 3l-2 14M3.5 7.5h14M2.5 12.5h14',
  },
  {
    id: 'plane',
    label: 'Plane',
    keywords: 'travel trip flight',
    d: 'M10 2.5c.8 0 1.3.8 1.3 1.7v4.1l5.2 3v1.6l-5.2-1.5v3.3l1.7 1.3v1.3L10 16.6l-3 .7V16l1.7-1.3v-3.3l-5.2 1.5v-1.6l5.2-3V4.2c0-.9.5-1.7 1.3-1.7Z',
  },
  {
    id: 'apple',
    label: 'Apple',
    keywords: 'food fruit health school',
    d: 'M10 6.5c-1.5-1-5-1-5.5 2.5-.4 3.2 1.8 7.5 3.8 7.5.8 0 1.1-.4 1.7-.4s.9.4 1.7.4c2 0 4.2-4.3 3.8-7.5C15 5.5 11.5 5.5 10 6.5Zm0 0c0-1.5.5-3 2-3.5',
  },
  {
    id: 'ball',
    label: 'Ball',
    keywords: 'sport basketball game',
    d: 'M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15ZM2.5 10h15M10 2.5v15M4.7 4.7c2.6 2.6 2.6 8 0 10.6M15.3 4.7c-2.6 2.6-2.6 8 0 10.6',
  },
  {
    id: 'umbrella',
    label: 'Umbrella',
    keywords: 'weather rain beach',
    d: 'M2.5 10a7.5 7.5 0 0 1 15 0h-15ZM10 10v5.5a1.5 1.5 0 0 1-3 0M10 2.5V1.5',
  },
  {
    id: 'cake',
    label: 'Cake',
    keywords: 'birthday party celebrate',
    d: 'M3.5 17.5h13v-6A1.5 1.5 0 0 0 15 10H5a1.5 1.5 0 0 0-1.5 1.5v6ZM3.5 13.5c1.1 0 1.1 1 2.2 1s1.1-1 2.2-1 1.1 1 2.1 1 1.1-1 2.2-1 1.1 1 2.2 1 1.1-1 2.1-1M7 10V7.5M10 10V7.5M13 10V7.5M7 5.5V5M10 5.5V5M13 5.5V5',
  },
  {
    id: 'book',
    label: 'Book',
    keywords: 'read study school notes',
    d: 'M10 5.5C8.5 4 6 3.5 2.5 4v11.5c3.5-.5 6 0 7.5 1.5 1.5-1.5 4-2 7.5-1.5V4C14 3.5 11.5 4 10 5.5Zm0 0V17',
  },
  {
    id: 'briefcase',
    label: 'Briefcase',
    keywords: 'work job office business',
    d: 'M3 7h14a.5.5 0 0 1 .5.5v8A1.5 1.5 0 0 1 16 17H4a1.5 1.5 0 0 1-1.5-1.5v-8A.5.5 0 0 1 3 7ZM7 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 13 5v2M2.5 11h15',
  },
  {
    id: 'broom',
    label: 'Broom',
    keywords: 'clean chores house',
    d: 'M16 2.5 10.5 8M7.5 8.5l4 4-1 1c-1.5 1.5-4 2.5-7 3 .5-3 1.5-5.5 3-7l1-1ZM6 12.5l-1 1.5',
  },
  {
    id: 'target',
    label: 'Target',
    keywords: 'goal aim focus',
    d: 'M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15Zm0 3a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Zm0 3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z',
  },
  {
    id: 'window',
    label: 'Window',
    keywords: 'app screen website',
    d: 'M5 3h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 6.5h14',
  },
  {
    id: 'chart',
    label: 'Chart',
    keywords: 'growth stats finance trend',
    d: 'M5 3h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm1.5 10 3-3 2 2 3-4M11 7h3.5v3.5',
  },
  {
    id: 'checklist',
    label: 'Checklist',
    keywords: 'tasks todo list',
    d: 'm2.5 10 2 2 3.5-4M10.5 7h7M10.5 10h5M10.5 13h3',
  },
  {
    id: 'clock',
    label: 'Clock',
    keywords: 'time schedule deadline',
    d: 'M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15ZM10 6v4l2.5 2.5',
  },
  {
    id: 'terminal',
    label: 'Terminal',
    keywords: 'code programming developer',
    d: 'M4.5 3.5h11a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Zm2 4L9 10l-2.5 2.5M11 13h3',
  },
  {
    id: 'coffee',
    label: 'Coffee',
    keywords: 'cup drink break cafe',
    d: 'M3.5 7.5h10v5a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4v-5ZM13.5 9h1a2 2 0 0 1 0 4h-1.2M6.5 2.5V5M9.5 2.5V5',
  },
  {
    id: 'pie',
    label: 'Pie chart',
    keywords: 'stats budget report',
    d: 'M10 2.5V10h7.5A7.5 7.5 0 0 0 10 2.5ZM8 4.8A6 6 0 1 0 15.2 12H8V4.8Z',
  },
  {
    id: 'file',
    label: 'File',
    keywords: 'document paper page',
    d: 'M5.5 2.5H11l4 4V16a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 4 16V4a1.5 1.5 0 0 1 1.5-1.5ZM11 2.5v4h4',
  },
  {
    id: 'dog',
    label: 'Dog',
    keywords: 'pet animal',
    d: 'M5.5 5c-2 0-3 2-3 4 0 1 .5 1.5 1.5 1.5M14.5 5c2 0 3 2 3 4 0 1-.5 1.5-1.5 1.5M5.5 5c1-1 2.7-1.5 4.5-1.5S13.5 4 14.5 5c1 1.5 1.5 3.5 1.5 6 0 3.5-2.7 5.5-6 5.5s-6-2-6-5.5c0-2.5.5-4.5 1.5-6ZM8 9.5v.5M12 9.5v.5M9 13h2l-1 1-1-1Z',
  },
  {
    id: 'dollar',
    label: 'Dollar',
    keywords: 'money finance budget pay',
    d: 'M13.5 5.5c-.5-1-1.8-1.8-3.5-1.8-2 0-3.5 1-3.5 2.6 0 3.7 7 2 7 5.7 0 1.6-1.5 2.6-3.5 2.6-1.8 0-3-.8-3.5-1.8M10 2v16',
  },
  {
    id: 'smile',
    label: 'Smile',
    keywords: 'happy face fun',
    d: 'M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15ZM7 11.5c.7 1 1.8 1.5 3 1.5s2.3-.5 3-1.5M7.5 8v.5M12.5 8v.5',
  },
  {
    id: 'flag',
    label: 'Flag',
    keywords: 'milestone goal mark',
    d: 'M4.5 17.5V3M4.5 3.5h10l-2 3.25 2 3.25h-10',
  },
  {
    id: 'folder',
    label: 'Folder',
    keywords: 'files directory',
    d: 'M2.5 6a2 2 0 0 1 2-2h4l2 2h5a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V6Z',
  },
  {
    id: 'gift',
    label: 'Gift',
    keywords: 'present birthday holiday',
    d: 'M3 7.5h14v3H3v-3ZM4 10.5h12V17H4v-6.5ZM10 7.5V17M10 7.5C9 5 6 3.5 5.5 5.5 5.2 7 8 7.5 10 7.5Zm0 0c1-2.5 4-4 4.5-2 .3 1.5-2.5 2-4.5 2Z',
  },
  {
    id: 'headset',
    label: 'Headset',
    keywords: 'support music call audio',
    d: 'M3.5 12v-2a6.5 6.5 0 0 1 13 0v2M3.5 12h2v4h-1a1 1 0 0 1-1-1v-3ZM16.5 12h-2v4h1a1 1 0 0 0 1-1v-3Z',
  },
  {
    id: 'heart',
    label: 'Heart',
    keywords: 'love health favorite',
    d: 'M10 16.5S3 12.5 3 7.5A3.5 3.5 0 0 1 10 6a3.5 3.5 0 0 1 7 1.5c0 5-7 9-7 9Z',
  },
  {
    id: 'home',
    label: 'Home',
    keywords: 'house family personal',
    d: 'm2.5 9 7.5-6 7.5 6v8.5h-5v-5h-5v5h-5V9Z',
  },
  {
    id: 'flask',
    label: 'Flask',
    keywords: 'science lab chemistry experiment',
    d: 'M8 2.5v5L3.5 15a1.6 1.6 0 0 0 1.4 2.5h10.2a1.6 1.6 0 0 0 1.4-2.5L12 7.5v-5M7 2.5h6M5.5 12h9',
  },
  {
    id: 'laptop',
    label: 'Laptop',
    keywords: 'computer work tech',
    d: 'M4.5 4.5h11a1 1 0 0 1 1 1V13h-13V5.5a1 1 0 0 1 1-1ZM2 13h16v1a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 2 14v-1Z',
  },
  {
    id: 'phone',
    label: 'Phone',
    keywords: 'mobile call app',
    d: 'M7 2.5h6A1.5 1.5 0 0 1 14.5 4v12a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 16V4A1.5 1.5 0 0 1 7 2.5ZM9 15h2',
  },
  {
    id: 'bulb',
    label: 'Light bulb',
    keywords: 'idea think brainstorm',
    d: 'M7.5 14.5h5M8 17h4M10 2.5a5 5 0 0 0-3 9c.5.5.5 1.5.5 3h5c0-1.5 0-2.5.5-3a5 5 0 0 0-3-9Z',
  },
  {
    id: 'mic',
    label: 'Microphone',
    keywords: 'podcast record voice speech',
    d: 'M10 2.5A2.5 2.5 0 0 1 12.5 5v4.5a2.5 2.5 0 0 1-5 0V5A2.5 2.5 0 0 1 10 2.5ZM4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5',
  },
  {
    id: 'moon',
    label: 'Moon',
    keywords: 'night sleep evening',
    d: 'M16.5 12.5a7 7 0 0 1-9-9 7 7 0 1 0 9 9Z',
  },
  {
    id: 'brush',
    label: 'Brush',
    keywords: 'paint art design',
    d: 'M16.5 3.5 9 11m0 0L7.5 9.5C5 9.5 4 11 4 13c0 1.5-1 2.5-1.5 3 2.5.5 6 0 6.5-3.5L9 11Z',
  },
  {
    id: 'palette',
    label: 'Palette',
    keywords: 'art color design creative',
    d: 'M10 2.5a7.5 7.5 0 0 0 0 15c1 0 1.5-.7 1.5-1.5 0-1.5-1-1.5-1-2.5S11.2 12 12 12h2.5a3 3 0 0 0 3-3c0-3.6-3.4-6.5-7.5-6.5ZM6.5 9v.5M8.5 6v.5M12 6v.5',
  },
  {
    id: 'person',
    label: 'Person',
    keywords: 'user personal me profile',
    d: 'M10 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM4 17c0-3 2.7-5 6-5s6 2 6 5',
  },
  {
    id: 'people',
    label: 'People',
    keywords: 'team group family friends',
    d: 'M7.5 4a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM2.5 16c0-2.5 2.2-4.5 5-4.5s5 2 5 4.5M13 4.2a2.5 2.5 0 0 1 0 4.6M14.5 11.7c1.8.5 3 2.1 3 4.3',
  },
  {
    id: 'pill',
    label: 'Pill',
    keywords: 'health medicine doctor',
    d: 'M8 3.6a3.9 3.9 0 0 1 5.5 5.5l-5 5A3.9 3.9 0 0 1 3 8.6l5-5ZM5.5 6.1l5.4 5.4',
  },
  {
    id: 'pin',
    label: 'Pin',
    keywords: 'pinned important location',
    d: 'M7.5 2.5h5M8.5 2.5v5L6 10.5h8l-2.5-3v-5M10 10.5v7',
  },
  {
    id: 'pizza',
    label: 'Pizza',
    keywords: 'food meal dinner',
    d: 'M3 4.5c4.5-2 9.5-2 14 0l-7 13-7-13ZM4.5 7.5c3.5-1.3 7.5-1.3 11 0M8.5 9.5v.5M11 12v.5',
  },
  {
    id: 'puzzle',
    label: 'Puzzle',
    keywords: 'game piece plugin',
    d: 'M4 6h3a2 2 0 1 1 4 0h3v3a2 2 0 1 1 0 4v3h-3a2 2 0 1 0-4 0H4v-3a2 2 0 1 0 0-4V6Z',
  },
  {
    id: 'graduation',
    label: 'Graduation cap',
    keywords: 'school university study class',
    d: 'M10 4 1.5 8l8.5 4 8.5-4L10 4ZM5 10v4c1.5 1.5 3.3 2 5 2s3.5-.5 5-2v-4M18.5 8v4.5',
  },
  {
    id: 'sofa',
    label: 'Sofa',
    keywords: 'home furniture relax',
    d: 'M4.5 9V6.5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2V9M3.5 9A1.5 1.5 0 0 1 5 10.5V12h10v-1.5a1.5 1.5 0 0 1 3 .5v4H2v-4a1.5 1.5 0 0 1 1.5-2ZM4 15v1.5M16 15v1.5',
  },
  {
    id: 'sparkles',
    label: 'Sparkles',
    keywords: 'magic new special',
    d: 'M8 3c.5 3 1.5 4.5 5 5-3.5.5-4.5 2-5 5-.5-3-1.5-4.5-5-5 3.5-.5 4.5-2 5-5ZM15 12c.3 1.5.8 2.2 2.5 2.5-1.7.3-2.2 1-2.5 2.5-.3-1.5-.8-2.2-2.5-2.5 1.7-.3 2.2-1 2.5-2.5Z',
  },
  {
    id: 'star',
    label: 'Star',
    keywords: 'favorite important rating',
    d: 'm10 2.5 2.3 4.8 5.2.6-3.8 3.6 1 5.2-4.7-2.5-4.7 2.5 1-5.2-3.8-3.6 5.2-.6L10 2.5Z',
  },
  {
    id: 'stethoscope',
    label: 'Stethoscope',
    keywords: 'health doctor medical',
    d: 'M5 2.5H4v5a4 4 0 0 0 8 0v-5h-1M8 11.5v1a4.5 4.5 0 0 0 9 0V11M16.5 8a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z',
  },
  {
    id: 'sun',
    label: 'Sun',
    keywords: 'day morning summer weather',
    d: 'M10 6.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7ZM10 2v1.5M10 16.5V18M2 10h1.5M16.5 10H18M4.3 4.3l1.1 1.1M14.6 14.6l1.1 1.1M4.3 15.7l1.1-1.1M14.6 5.4l1.1-1.1',
  },
  {
    id: 'telescope',
    label: 'Telescope',
    keywords: 'space astronomy explore',
    d: 'm3 11.5 11-5 1.5 3.5-11 5L3 11.5ZM14 6.5l2.5-1L18 9l-2.5 1M9 12.5l-2 5M10 12l2.5 5.5',
  },
  {
    id: 'video',
    label: 'Video',
    keywords: 'camera film record meeting',
    d: 'M3.5 5.5h8A1.5 1.5 0 0 1 13 7v6a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 2 13V7a1.5 1.5 0 0 1 1.5-1.5ZM13 9l4.5-2.5v7L13 11',
  },
];

/** The 20 project colors, in the order the picker shows them (three rows of seven). */
export const PROJECT_COLORS: readonly ProjectColorOption[] = [
  { value: '#B8255F', label: 'Berry' },
  { value: '#DB4035', label: 'Red' },
  { value: '#FF9933', label: 'Orange' },
  { value: '#FAD000', label: 'Yellow' },
  { value: '#AFB83B', label: 'Olive' },
  { value: '#7ECC49', label: 'Lime' },
  { value: '#299438', label: 'Green' },
  { value: '#6ACCBC', label: 'Mint' },
  { value: '#158FAD', label: 'Teal' },
  { value: '#14AAF5', label: 'Sky blue' },
  { value: '#96C3EB', label: 'Light blue' },
  { value: '#4073FF', label: 'Blue' },
  { value: '#884DFF', label: 'Grape' },
  { value: '#AF38EB', label: 'Violet' },
  { value: '#EB96EB', label: 'Lavender' },
  { value: '#E05194', label: 'Magenta' },
  { value: '#FF8D85', label: 'Salmon' },
  { value: '#C7C7C7', label: 'Light gray' },
  { value: '#808080', label: 'Gray' },
  { value: '#CCAC93', label: 'Taupe' },
];

/** The default color: what the picker shows as chosen when a project has no color. */
export const DEFAULT_PROJECT_COLOR = '#C7C7C7';

const ICONS_BY_ID = new Map(PROJECT_ICONS.map((icon) => [icon.id, icon]));

/** The icon to draw for a project: its own, or the fallback for projects without one. */
export function projectIconFor(id: string | null | undefined): ProjectIconOption {
  return ICONS_BY_ID.get(id ?? '') ?? ICONS_BY_ID.get(FALLBACK_PROJECT_ICON)!;
}

/** Icons whose label or keywords contain every word typed, in list order. */
export function searchProjectIcons(query: string): readonly ProjectIconOption[] {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return PROJECT_ICONS;
  return PROJECT_ICONS.filter((icon) => {
    const haystack = `${icon.label} ${icon.keywords}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}
