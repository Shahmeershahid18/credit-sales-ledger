import type { StockItem } from './types';

export type StockKind = StockItem['kind'];

/**
 * The stock categories, in the order of the Stock Taking & Evaluation sheet. `label` is
 * printed on the sheet; `samples` are offered as a quick start while a category is empty.
 */
export const STOCK_CATEGORIES: {
  kind: StockKind;
  title: string;
  label: string;
  hint: string;
  unit: string;
  samples: string[];
}[] = [
  { kind: 'raw', title: 'Raw material', label: 'Raw Material', hint: 'At purchase rate', unit: 'kg', samples: ['Resin', 'Pigment', 'Solvent'] },
  { kind: 'wip', title: 'Semi-finished goods (WIP)', label: 'Semi-Finished Goods', hint: 'At the cost so far', unit: 'kg', samples: ['Base Ink', 'Ink Under Process'] },
  { kind: 'finished', title: 'Finished goods', label: 'Finished Goods', hint: 'At cost price, not sale price', unit: 'kg', samples: ['Black Ink', 'White Ink'] },
  { kind: 'packing', title: 'Packing material', label: 'Packing Material', hint: 'At purchase rate', unit: 'pcs', samples: ['Empty Drums', 'Empty Cans'] },
  { kind: 'rejected', title: 'Waste / rejected', label: 'Waste / Rejected', hint: 'At what it is still worth, 0 if nothing', unit: 'kg', samples: ['Rejected Ink'] },
];

const KINDS = STOCK_CATEGORIES.map((c) => c.kind);

/** A saved category; anything unknown counts as raw material */
export const toStockKind = (value: unknown): StockKind => KINDS.find((k) => k === value) ?? 'raw';

/** The value of one category's lines */
export const categoryValue = (items: StockItem[], kind: StockKind): number =>
  Math.round(items.reduce((sum, i) => sum + (i.kind === kind ? i.amount : 0), 0) * 100) / 100;

/** Lines in the order of the sheet: category by category, each in the order entered */
export const sheetLines = (items: StockItem[]): (StockItem & { label: string })[] =>
  STOCK_CATEGORIES.flatMap((c) => items.filter((i) => i.kind === c.kind).map((i) => ({ ...i, label: c.label })));
