import type { Facility } from '../schema.ts';

export const facilityPath = (facility: Pick<Facility, 'id'>) => `/facility/${encodeURIComponent(facility.id)}/`;
