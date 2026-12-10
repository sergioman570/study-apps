// Starter list for the school picker. Learners can always type their own.
export type Level = 'highschool' | 'college' | 'university' | 'other';
export type School = { name: string; level: Level; place: string };

const U = (name: string, place: string): School => ({ name, level: 'university', place });
const C = (name: string, place: string): School => ({ name, level: 'college', place });

export const SCHOOLS: School[] = [
  // Ontario colleges
  C('Algonquin College', 'Ottawa, ON'), C('La Cité collégiale', 'Ottawa, ON'), C('Humber Polytechnic', 'Toronto, ON'), C('Seneca Polytechnic', 'Toronto, ON'),
  C('George Brown College', 'Toronto, ON'), C('Centennial College', 'Toronto, ON'), C('Sheridan College', 'Oakville, ON'), C('Conestoga College', 'Kitchener, ON'),
  C('Fanshawe College', 'London, ON'), C('Mohawk College', 'Hamilton, ON'), C('Niagara College', 'Welland, ON'), C('Durham College', 'Oshawa, ON'),
  C('Georgian College', 'Barrie, ON'), C('St. Lawrence College', 'Kingston, ON'), C('Loyalist College', 'Belleville, ON'), C('Fleming College', 'Peterborough, ON'),
  C('Cambrian College', 'Sudbury, ON'), C('Canadore College', 'North Bay, ON'), C('Confederation College', 'Thunder Bay, ON'), C('Sault College', 'Sault Ste. Marie, ON'),
  C('Northern College', 'Timmins, ON'), C('St. Clair College', 'Windsor, ON'), C('Lambton College', 'Sarnia, ON'), C('Collège Boréal', 'Sudbury, ON'),
  // Other Canadian colleges
  C('British Columbia Institute of Technology (BCIT)', 'Burnaby, BC'), C('Douglas College', 'New Westminster, BC'), C('Langara College', 'Vancouver, BC'), C('Camosun College', 'Victoria, BC'),
  C('SAIT', 'Calgary, AB'), C('NAIT', 'Edmonton, AB'), C('Bow Valley College', 'Calgary, AB'), C('NorQuest College', 'Edmonton, AB'),
  C('Saskatchewan Polytechnic', 'Saskatoon, SK'), C('Red River College Polytechnic', 'Winnipeg, MB'), C('Dawson College', 'Montréal, QC'), C('Vanier College', 'Montréal, QC'),
  C('John Abbott College', 'Sainte-Anne-de-Bellevue, QC'), C('Champlain College', 'Saint-Lambert, QC'), C('Heritage College', 'Gatineau, QC'), C('Cégep de l’Outaouais', 'Gatineau, QC'),
  C('Nova Scotia Community College (NSCC)', 'Halifax, NS'), C('New Brunswick Community College (NBCC)', 'Fredericton, NB'), C('Holland College', 'Charlottetown, PE'), C('College of the North Atlantic', 'Stephenville, NL'),
  // Canadian universities
  U('University of Ottawa', 'Ottawa, ON'), U('Carleton University', 'Ottawa, ON'), U('University of Toronto', 'Toronto, ON'), U('Toronto Metropolitan University', 'Toronto, ON'),
  U('York University', 'Toronto, ON'), U('OCAD University', 'Toronto, ON'), U('University of Waterloo', 'Waterloo, ON'), U('Wilfrid Laurier University', 'Waterloo, ON'),
  U('McMaster University', 'Hamilton, ON'), U('Western University', 'London, ON'), U('Queen’s University', 'Kingston, ON'), U('University of Guelph', 'Guelph, ON'),
  U('Brock University', 'St. Catharines, ON'), U('Ontario Tech University', 'Oshawa, ON'), U('Trent University', 'Peterborough, ON'), U('Laurentian University', 'Sudbury, ON'),
  U('Lakehead University', 'Thunder Bay, ON'), U('Nipissing University', 'North Bay, ON'), U('University of Windsor', 'Windsor, ON'), U('Algoma University', 'Sault Ste. Marie, ON'),
  U('McGill University', 'Montréal, QC'), U('Concordia University', 'Montréal, QC'), U('Université de Montréal', 'Montréal, QC'), U('Université du Québec en Outaouais', 'Gatineau, QC'),
  U('Université Laval', 'Québec, QC'), U('Bishop’s University', 'Sherbrooke, QC'), U('University of British Columbia', 'Vancouver, BC'), U('Simon Fraser University', 'Burnaby, BC'),
  U('University of Victoria', 'Victoria, BC'), U('University of Alberta', 'Edmonton, AB'), U('University of Calgary', 'Calgary, AB'), U('Mount Royal University', 'Calgary, AB'),
  U('University of Saskatchewan', 'Saskatoon, SK'), U('University of Regina', 'Regina, SK'), U('University of Manitoba', 'Winnipeg, MB'), U('University of Winnipeg', 'Winnipeg, MB'),
  U('Dalhousie University', 'Halifax, NS'), U('Saint Mary’s University', 'Halifax, NS'), U('Acadia University', 'Wolfville, NS'), U('St. Francis Xavier University', 'Antigonish, NS'),
  U('University of New Brunswick', 'Fredericton, NB'), U('Mount Allison University', 'Sackville, NB'), U('University of Prince Edward Island', 'Charlottetown, PE'), U('Memorial University of Newfoundland', 'St. John’s, NL'),
  U('Athabasca University', 'Online'),
];

export function searchSchools(q: string, level?: Level | ''): School[] {
  const k = q.trim().toLowerCase();
  const pool = level && level !== 'other' && level !== 'highschool' ? SCHOOLS.filter((s) => s.level === level) : SCHOOLS;
  if (!k) return pool.slice(0, 12);
  return pool.filter((s) => s.name.toLowerCase().includes(k) || s.place.toLowerCase().includes(k)).slice(0, 20);
}
