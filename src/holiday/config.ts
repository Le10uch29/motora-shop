import type { HolidayId } from "./types";

// Какой праздник сейчас включён; null — обычный сайт без украшений.
// Строку ниже меняет команда: npm run holiday new-year / npm run holiday off
export const ACTIVE_HOLIDAY: HolidayId | null = "new-year";
