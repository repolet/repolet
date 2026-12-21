export interface CronField {
  values: ReadonlySet<number>;
  wildcard: boolean;
}

function parseField(source: string, min: number, max: number, label: string): CronField {
  if (!source) throw new TypeError(`Cron ${label} field is empty`);
  const values = new Set<number>();
  const wildcard = source === "*";
  for (const segment of source.split(",")) {
    if (!segment) throw new TypeError(`Invalid cron ${label} field`);
    const [base, stepText, ...extra] = segment.split("/");
    if (extra.length || (stepText !== undefined && !/^\d+$/.test(stepText)))
      throw new TypeError(`Invalid cron ${label} step`);
    const step = stepText === undefined ? 1 : Number(stepText);
    if (!Number.isSafeInteger(step) || step < 1 || step > max - min + 1)
      throw new TypeError(`Cron ${label} step is out of range`);
    let start: number;
    let end: number;
    if (base === "*") {
      start = min;
      end = max;
    } else if (base?.includes("-")) {
      const parts = base.split("-");
      if (parts.length !== 2 || !parts.every((part) => /^\d+$/.test(part)))
        throw new TypeError(`Invalid cron ${label} range`);
      start = Number(parts[0]);
      end = Number(parts[1]);
    } else {
      if (!/^\d+$/.test(base ?? "")) throw new TypeError(`Invalid cron ${label} value`);
      start = Number(base);
      end = stepText === undefined ? start : max;
    }
    if (start < min || end > max || start > end)
      throw new TypeError(`Cron ${label} values must be between ${min} and ${max}`);
    for (let value = start; value <= end; value += step) values.add(value);
  }
  return { values, wildcard };
}

export function parseCron(
  expression: string
): readonly [CronField, CronField, CronField, CronField, CronField] {
  const fields = expression.trim().split(/\s+/);
  if (fields.length !== 5)
    throw new TypeError(
      "Cron expression must contain exactly five fields (minute hour day-of-month month day-of-week)"
    );
  return [
    parseField(fields[0]!, 0, 59, "minute"),
    parseField(fields[1]!, 0, 23, "hour"),
    parseField(fields[2]!, 1, 31, "day-of-month"),
    parseField(fields[3]!, 1, 12, "month"),
    parseField(fields[4]!, 0, 6, "day-of-week")
  ];
}

function matchesFields(
  fields: readonly [CronField, CronField, CronField, CronField, CronField],
  date: Date
): boolean {
  const [minute, hour, day, month, weekday] = fields;
  const dayMatch = day.values.has(date.getUTCDate());
  const weekdayMatch = weekday.values.has(date.getUTCDay());
  const calendarMatch = day.wildcard
    ? weekdayMatch
    : weekday.wildcard
      ? dayMatch
      : dayMatch || weekdayMatch;
  return (
    minute.values.has(date.getUTCMinutes()) &&
    hour.values.has(date.getUTCHours()) &&
    month.values.has(date.getUTCMonth() + 1) &&
    calendarMatch
  );
}

export function matchesCron(expression: string, date: Date): boolean {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime()))
    throw new TypeError("date must be valid");
  return matchesFields(parseCron(expression), date);
}

export function nextCronTime(
  expression: string,
  after: Date,
  maxMinutes = 366 * 24 * 60 * 5
): Date {
  const fields = parseCron(expression);
  if (!(after instanceof Date) || !Number.isFinite(after.getTime()))
    throw new TypeError("after must be a valid Date");
  if (!Number.isSafeInteger(maxMinutes) || maxMinutes < 1 || maxMinutes > 10_000_000)
    throw new TypeError("maxMinutes must be between 1 and 10000000");
  const candidate = new Date(Math.floor(after.getTime() / 60_000) * 60_000 + 60_000);
  for (let i = 0; i < maxMinutes; i++, candidate.setUTCMinutes(candidate.getUTCMinutes() + 1)) {
    if (matchesFields(fields, candidate)) return new Date(candidate);
  }
  throw new Error(`No occurrence found within ${maxMinutes} minutes for cron: ${expression}`);
}
