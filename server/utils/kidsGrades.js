// Single source of truth for which classroom grade levels get the Novora Kids module.
export const KIDS_GRADES = ['KG', '1', '2'];

export const isKidsGrade = (gradeLevel) => KIDS_GRADES.includes(gradeLevel);
