import mascotImg from '../assets/kids/mascot.png';

// Mirrors server/utils/kidsGrades.js — classroom.gradeLevel values eligible for Novora Kids.
export const KIDS_GRADES = ['KG', '1', '2'];

export const isKidsGrade = (gradeLevel) => KIDS_GRADES.includes(gradeLevel);

// Mirrors KIDS_AVATAR_IDS in server/routes/kids.js. 'default' is the official
// mascot (purple + gold crown, from the design package). The animal friends
// are round mascot-style characters rendered in brand identity colors —
// bg = bubble fill, face = the emoji character on top.
export const KIDS_AVATARS = [
    { id: 'default', img: mascotImg, label: { en: 'Novo', ar: 'نوفو' } },
    { id: 'robot', face: '🤖', bg: '#7F77DD', label: { en: 'Robot', ar: 'روبوت' } },
    { id: 'fox', face: '🦊', bg: '#FAC775', label: { en: 'Fox', ar: 'ثعلب' } },
    { id: 'cat', face: '🐱', bg: '#3a1d6e', label: { en: 'Cat', ar: 'قطة' } },
    { id: 'bear', face: '🐻', bg: '#E3A44C', label: { en: 'Bear', ar: 'دب' } },
    { id: 'owl', face: '🦉', bg: '#2a1450', label: { en: 'Owl', ar: 'بومة' } },
    { id: 'panda', face: '🐼', bg: '#EEEDFE', label: { en: 'Panda', ar: 'باندا' } },
];

export const KIDS_AVATAR_IDS = KIDS_AVATARS.map(a => a.id);

export const kidsAvatarById = (id) => KIDS_AVATARS.find(a => a.id === id) || KIDS_AVATARS[0];
