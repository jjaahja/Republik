export const spieldatum = (start: string, stunde: number) => new Date(Date.parse(`${start}T00:00Z`) + stunde * 3_600_000);
