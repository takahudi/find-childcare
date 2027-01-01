import type { Facility, Ward } from '../schema.ts';

export const SITE_ROOT_PATH = '/';
export const ABOUT_PATH = '/about/';
export const AI_GUIDE_PATH = '/ai/';
export const OSAKA_PATH = '/osaka/';
export const GUIDE_PATH = '/osaka/guide/';

export const wardPath = (ward: Pick<Ward, 'id'>) => `${OSAKA_PATH}${ward.id}/`;

export const facilityPath = (facility: Pick<Facility, 'id'>) => `${OSAKA_PATH}facility/${encodeURIComponent(facility.id)}/`;

const mapQuery = (ward: Pick<Ward, 'id'>, facility?: Pick<Facility, 'id'>) =>
  `?ward=${encodeURIComponent(ward.id)}${facility ? `&facility=${encodeURIComponent(facility.id)}` : ''}`;

export const appUrl = (ward: Pick<Ward, 'id'>, facility?: Pick<Facility, 'id'>) => `${OSAKA_PATH}${mapQuery(ward, facility)}`;

export const mapLink = (ward: Pick<Ward, 'id'>, facility?: Pick<Facility, 'id'>) =>
  `${OSAKA_PATH}#map${mapQuery(ward, facility)}`;
