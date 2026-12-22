import { Table, TableArea, TableType } from '../types/table.types';

/**
 * Resolves a table's venue area ('ac' or 'non_ac'), safely migrating legacy locationZone strings.
 */
export function getTableArea(table: Pick<Table, 'area' | 'locationZone' | 'type'>): TableArea {
  if (table.area === 'ac' || table.area === 'non_ac') {
    return table.area;
  }
  const zone = (table.locationZone || '').toLowerCase();
  if (zone.includes('non-ac') || zone.includes('non ac') || zone.includes('main hall')) {
    return 'non_ac';
  }
  if (zone.includes('ac') || zone.includes('vip') || zone.includes('snooker hall')) {
    return 'ac';
  }
  return table.type === 'snooker' ? 'ac' : 'non_ac';
}

export function getTableAreaLabel(area: TableArea): string {
  return area === 'ac' ? 'AC Area' : 'Non-AC Area';
}

export function getDefaultRateForTable(type: TableType, area: TableArea): number {
  if (type === 'snooker') return 250;
  return area === 'ac' ? 180 : 150;
}

export function normalizeTableArea(table: Table): Table {
  const area = getTableArea(table);
  return {
    ...table,
    area,
    locationZone: getTableAreaLabel(area),
  };
}

function extractTrailingNumber(value: string): number {
  const match = String(value || '').match(/(\d+)\s*$/);
  return match ? parseInt(match[1], 10) : Number.MAX_SAFE_INTEGER;
}

/**
 * Keeps all Pool tables grouped first in serial order (P1, P2, P3, P4...),
 * followed by all Snooker tables in serial order (S1, S2, S3, S4...).
 */
export function sortTablesSerially(tables: Table[]): Table[] {
  return [...tables].sort((a, b) => {
    if (a.type !== b.type) {
      return a.type === 'pool' ? -1 : 1;
    }
    const numA = extractTrailingNumber(a.shortCode) !== Number.MAX_SAFE_INTEGER
      ? extractTrailingNumber(a.shortCode)
      : extractTrailingNumber(a.name);
    const numB = extractTrailingNumber(b.shortCode) !== Number.MAX_SAFE_INTEGER
      ? extractTrailingNumber(b.shortCode)
      : extractTrailingNumber(b.name);

    if (numA !== numB) {
      return numA - numB;
    }
    return (a.shortCode || a.name).localeCompare(b.shortCode || b.name, undefined, { numeric: true });
  });
}
