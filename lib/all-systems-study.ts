export const allSystemsFocus = 'All aircraft systems';
export const allRegulationsFocus = 'All regulations topics';

export const activeRegulationsStudy = {
  aircraft_id: null,
  mode: 'study',
  finished_at: null,
  question_ids: { isEmpty: false },
  OR: [{ subjects: { is: { aircraft_id: null } } }, { subject_id: null, study_focus: allRegulationsFocus }],
};

export function activeAllSystems(aircraftId: bigint) {
  return {
    aircraft_id: aircraftId,
    subject_id: null,
    mode: 'study',
    study_focus: allSystemsFocus,
    finished_at: null,
    question_ids: { isEmpty: false },
  } as const;
}
