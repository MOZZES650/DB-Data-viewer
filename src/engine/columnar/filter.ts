import type { FilterRule, PipelineStep } from '../../types/pipeline';
import type { ColumnarTable } from './types';

function buildRulePredicate(
  table: ColumnarTable,
  rule: FilterRule,
  compiledRegex?: RegExp
): (rowIdx: number) => boolean {
  const vec = table.vectors.get(rule.column);
  const target = rule.value;
  if (!vec) {
    return () =>
      rule.operator === 'is_empty' ||
      rule.operator === 'not_equals' ||
      rule.operator === 'not_contains';
  }

  if (vec.kind === 'number') {
    const { values, nulls } = vec;
    const targetTrim = target.trim();
    const targetLower = targetTrim.toLowerCase();
    const targetNum = targetTrim === '' ? Number.NaN : Number(target);
    const hasValidTargetNum = Number.isFinite(targetNum);

    switch (rule.operator) {
      case 'is_empty':
        return (i) => nulls[i] === 1;
      case 'not_empty':
        return (i) => nulls[i] === 0;
      case 'equals':
        return (i) =>
          nulls[i] === 1
            ? targetLower === 'null' || target === ''
            : hasValidTargetNum
              ? values[i] === targetNum
              : String(values[i]).toLowerCase() === target.toLowerCase();
      case 'not_equals':
        return (i) =>
          nulls[i] === 1
            ? targetLower !== 'null' && target !== ''
            : hasValidTargetNum
              ? values[i] !== targetNum
              : String(values[i]).toLowerCase() !== target.toLowerCase();
      case 'gt':
        return (i) => nulls[i] === 0 && hasValidTargetNum && values[i] > targetNum;
      case 'gte':
        return (i) => nulls[i] === 0 && hasValidTargetNum && values[i] >= targetNum;
      case 'lt':
        return (i) => nulls[i] === 0 && hasValidTargetNum && values[i] < targetNum;
      case 'lte':
        return (i) => nulls[i] === 0 && hasValidTargetNum && values[i] <= targetNum;
      case 'contains':
        return (i) =>
          nulls[i] === 0 && String(values[i]).toLowerCase().includes(target.toLowerCase());
      case 'not_contains':
        return (i) =>
          nulls[i] === 1 || !String(values[i]).toLowerCase().includes(target.toLowerCase());
      case 'regex':
        return (i) =>
          nulls[i] === 0 && (!compiledRegex || compiledRegex.test(String(values[i])));
      default:
        return () => true;
    }
  }

  if (vec.kind === 'boolean') {
    const { values } = vec;
    const targetLower = target.toLowerCase();
    switch (rule.operator) {
      case 'is_empty':
        return (i) => values[i] === 2;
      case 'not_empty':
        return (i) => values[i] !== 2;
      case 'equals':
        return (i) =>
          values[i] === 2
            ? target.trim().toLowerCase() === 'null' || target === ''
            : (values[i] === 1 ? 'true' : 'false') === targetLower;
      case 'not_equals':
        return (i) =>
          values[i] === 2
            ? target.trim().toLowerCase() !== 'null' && target !== ''
            : (values[i] === 1 ? 'true' : 'false') !== targetLower;
      case 'contains':
        return (i) =>
          values[i] !== 2 && (values[i] === 1 ? 'true' : 'false').includes(targetLower);
      case 'not_contains':
        return (i) =>
          values[i] === 2 || !(values[i] === 1 ? 'true' : 'false').includes(targetLower);
      case 'regex':
        return (i) =>
          values[i] !== 2 &&
          (!compiledRegex || compiledRegex.test(values[i] === 1 ? 'true' : 'false'));
      default:
        return () => true;
    }
  }

  // Dictionary-encoded string/date column: evaluate rule ONCE per unique dictionary entry
  const { dict, codes } = vec;
  const dictMatch = new Uint8Array(dict.length);
  let nullMatches = false;
  const targetLower = target.toLowerCase();

  switch (rule.operator) {
    case 'is_empty':
      nullMatches = true;
      for (let d = 0; d < dict.length; d++) dictMatch[d] = dict[d] === '' ? 1 : 0;
      break;
    case 'not_empty':
      nullMatches = false;
      for (let d = 0; d < dict.length; d++) dictMatch[d] = dict[d] !== '' ? 1 : 0;
      break;
    case 'equals':
      nullMatches = target.trim().toLowerCase() === 'null' || target === '';
      for (let d = 0; d < dict.length; d++) dictMatch[d] = dict[d].toLowerCase() === targetLower ? 1 : 0;
      break;
    case 'not_equals':
      nullMatches = target.trim().toLowerCase() !== 'null' && target !== '';
      for (let d = 0; d < dict.length; d++) dictMatch[d] = dict[d].toLowerCase() !== targetLower ? 1 : 0;
      break;
    case 'contains':
      nullMatches = false;
      for (let d = 0; d < dict.length; d++) {
        dictMatch[d] = dict[d].toLowerCase().includes(targetLower) ? 1 : 0;
      }
      break;
    case 'not_contains':
      nullMatches = true;
      for (let d = 0; d < dict.length; d++) {
        dictMatch[d] = !dict[d].toLowerCase().includes(targetLower) ? 1 : 0;
      }
      break;
    case 'gt':
      nullMatches = false;
      for (let d = 0; d < dict.length; d++) dictMatch[d] = dict[d] > target ? 1 : 0;
      break;
    case 'gte':
      nullMatches = false;
      for (let d = 0; d < dict.length; d++) dictMatch[d] = dict[d] >= target ? 1 : 0;
      break;
    case 'lt':
      nullMatches = false;
      for (let d = 0; d < dict.length; d++) dictMatch[d] = dict[d] < target ? 1 : 0;
      break;
    case 'lte':
      nullMatches = false;
      for (let d = 0; d < dict.length; d++) dictMatch[d] = dict[d] <= target ? 1 : 0;
      break;
    case 'regex':
      nullMatches = false;
      for (let d = 0; d < dict.length; d++) {
        dictMatch[d] = !compiledRegex || compiledRegex.test(dict[d]) ? 1 : 0;
      }
      break;
    default:
      nullMatches = true;
      dictMatch.fill(1);
      break;
  }

  return (i: number) => {
    const code = codes[i];
    return code === -1 ? nullMatches : dictMatch[code] === 1;
  };
}

/**
 * Filters a ColumnarTable using dictionary-compiled predicates and typed-array scans.
 * Returns the surviving 0-based row indices in an Int32Array.
 */
export function vectorFilterIndices(
  table: ColumnarTable,
  step: Extract<PipelineStep, { type: 'filter' }>
): Int32Array {
  const activeRules = step.config.rules.filter((r) => r.column);
  const n = table.rowCount;
  if (activeRules.length === 0) {
    const all = new Int32Array(n);
    for (let i = 0; i < n; i++) all[i] = i;
    return all;
  }

  const predicates = activeRules.map((rule) => {
    let re: RegExp | undefined;
    if (rule.operator === 'regex' && rule.value) {
      try {
        re = new RegExp(rule.value, 'i');
      } catch (err) {
        throw new Error(
          `Invalid regex "${rule.value}": ${err instanceof Error ? err.message : 'syntax error'}`
        );
      }
    }
    return buildRulePredicate(table, rule, re);
  });

  const matched = new Int32Array(n);
  let outCount = 0;
  const isOr = step.config.combinator === 'OR';

  if (predicates.length === 1) {
    const fn = predicates[0];
    for (let i = 0; i < n; i++) {
      if (fn(i)) matched[outCount++] = i;
    }
  } else if (isOr) {
    for (let i = 0; i < n; i++) {
      let ok = false;
      for (let p = 0; p < predicates.length; p++) {
        if (predicates[p](i)) {
          ok = true;
          break;
        }
      }
      if (ok) matched[outCount++] = i;
    }
  } else {
    for (let i = 0; i < n; i++) {
      let ok = true;
      for (let p = 0; p < predicates.length; p++) {
        if (!predicates[p](i)) {
          ok = false;
          break;
        }
      }
      if (ok) matched[outCount++] = i;
    }
  }

  return matched.subarray(0, outCount);
}
